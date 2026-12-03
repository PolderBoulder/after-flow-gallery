import { Zip, ZipPassThrough } from "fflate";
import { getAdminClient } from "@/lib/supabase/clients";
import { canSeePhotos, loadGalleryContext } from "@/lib/data/gallery-context";
import { getSettings } from "@/lib/settings";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { track } from "@/lib/analytics";
import { handle, json } from "@/lib/http";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB hard ceiling per archive

/**
 * Streaming ZIP of an event or album (store-only: JPEG/WebP are already compressed).
 * Files are fetched one at a time and piped straight into the response, so memory stays
 * at ~one photo regardless of album size. Policy + access are enforced before streaming.
 */
export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  const ctx = await loadGalleryContext(url.searchParams.get("event") ?? "", url.searchParams.get("album"));
  if (!ctx || !canSeePhotos(ctx.access)) return json({ error: "Not found" }, 404);
  const p = ctx.event.download;
  const staff = ctx.access === "staff";
  const allowed = staff || (p.allowDownloads && (ctx.album ? p.allowAlbumZip : p.allowEventZip));
  if (!allowed) return json({ error: "ZIP downloads are disabled for this gallery" }, 403);
  const original = url.searchParams.get("size") === "original";
  if (original && !staff && !p.allowOriginal) return json({ error: "Original downloads are disabled" }, 403);

  const rl = rateLimit(`zip:${clientKey(req.headers)}`, 3, 10 * 60_000);
  if (!rl.ok) return json({ error: "Too many archive downloads, try again later" }, 429);

  const settings = await getSettings();
  const db = getAdminClient();
  const limit = settings.downloads.zipMaxPhotos;
  let photoIds: string[];
  if (ctx.album) {
    const { data } = await db.from("album_photos").select("photo_id, photos!inner(status, is_published, deleted_at)")
      .eq("album_id", ctx.album.id).eq("photos.status", "ready").eq("photos.is_published", true).is("photos.deleted_at", null)
      .order("position").limit(limit);
    photoIds = (data ?? []).map((d) => d.photo_id);
  } else {
    const { data } = await db.from("photos").select("id").eq("event_id", ctx.event.id).eq("status", "ready")
      .eq("is_published", true).is("deleted_at", null).order("position").order("taken_at").limit(limit);
    photoIds = (data ?? []).map((d) => d.id);
  }
  if (!photoIds.length) return json({ error: "Nothing to download" }, 404);

  const { data: rows } = await db.from("photos").select("id, original_path, original_filename, photo_variants(kind, format, storage_path)").in("id", photoIds);
  const files = photoIds.map((id) => rows?.find((r) => r.id === id)).filter(Boolean).map((r) => {
    const v = r!.photo_variants.find((x) => x.kind === "lg" && x.format === "webp") ?? r!.photo_variants.find((x) => x.kind === "og");
    return original
      ? { bucket: "originals" as const, path: r!.original_path, name: r!.original_filename || r!.original_path.split("/").pop()! }
      : { bucket: "media" as const, path: v?.storage_path ?? "", name: `${(r!.original_filename || r!.id).replace(/\.[^.]+$/, "")}.${v?.storage_path.split(".").pop()}` };
  }).filter((f) => f.path);

  await track("zip_download", { eventId: ctx.event.id, albumId: ctx.album?.id, ua: req.headers.get("user-agent") });
  const archiveName = slugify(`${ctx.event.slug}${ctx.album ? `-${ctx.album.slug}` : ""}`) + ".zip";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const zip = new Zip((err, chunk, final) => {
        if (err) { controller.error(err); return; }
        controller.enqueue(chunk);
        if (final) controller.close();
      });
      const used = new Set<string>();
      let total = 0;
      try {
        for (const f of files) {
          if (req.signal.aborted) break;
          const { data } = await db.storage.from(f.bucket).createSignedUrl(f.path, 120);
          if (!data?.signedUrl) continue;
          const res = await fetch(data.signedUrl);
          if (!res.ok || !res.body) continue;
          let name = f.name.replace(/[\\/:*?"<>|]/g, "_");
          for (let i = 2; used.has(name); i++) name = name.replace(/(\.[^.]+)?$/, `-${i}$1`);
          used.add(name);
          const entry = new ZipPassThrough(name);
          zip.add(entry);
          const reader = res.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.length;
            if (total > MAX_BYTES) throw new Error("Archive too large");
            entry.push(value);
          }
          entry.push(new Uint8Array(0), true);
        }
        zip.end();
      } catch (e) {
        controller.error(e);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${archiveName}"`,
      "Cache-Control": "no-store",
    },
  });
});
