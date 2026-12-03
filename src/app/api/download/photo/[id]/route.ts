import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/clients";
import { getEventBySlug } from "@/lib/data/public";
import { canSeePhotos, resolveEventAccess } from "@/lib/data/access";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { track } from "@/lib/analytics";
import { handle, json } from "@/lib/http";
import { isUuid, slugify } from "@/lib/utils";

export const runtime = "nodejs";

/**
 * Download one photo. Enforced server-side:
 *  1. visitor may see the event's photos (access)
 *  2. the event's download policy allows downloads of the requested size
 * Then redirects to a 60-second signed URL with a download filename.
 */
export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "Not found" }, 404);
  const size = new URL(req.url).searchParams.get("size") === "original" ? "original" : "web";
  const rl = rateLimit(`dl:${clientKey(req.headers)}`, 120, 60_000);
  if (!rl.ok) return json({ error: "Too many downloads, slow down" }, 429);

  const db = getAdminClient();
  const { data: photo } = await db.from("photos")
    .select("id, event_id, original_path, original_filename, status, is_published, deleted_at, events!photos_event_id_fkey(slug)")
    .eq("id", id).maybeSingle();
  if (!photo || photo.deleted_at || photo.status !== "ready" || !photo.is_published) return json({ error: "Not found" }, 404);
  const slug = (photo.events as unknown as { slug: string } | null)?.slug;
  const event = slug ? await getEventBySlug(slug) : null;
  const access = await resolveEventAccess(event);
  if (!event || !canSeePhotos(access)) return json({ error: "Not found" }, 404);

  const p = event.download;
  const allowed = access === "staff" || (p.allowDownloads && (size === "original" ? p.allowOriginal : p.allowWeb));
  if (!allowed) return json({ error: "Downloads are disabled for this gallery" }, 403);

  const base = slugify(`${event.slug}-${photo.original_filename.replace(/\.[^.]+$/, "") || photo.id.slice(0, 8)}`);
  let signed: string | undefined;
  if (size === "original") {
    const ext = photo.original_path.split(".").pop();
    const r = await db.storage.from("originals").createSignedUrl(photo.original_path, 60, { download: `${base}.${ext}` });
    signed = r.data?.signedUrl;
  } else {
    const { data: v } = await db.from("photo_variants").select("storage_path").eq("photo_id", id).eq("kind", "lg").eq("format", "webp").maybeSingle();
    const { data: og } = v ? { data: null } : await db.from("photo_variants").select("storage_path").eq("photo_id", id).eq("kind", "og").maybeSingle();
    const path = v?.storage_path ?? og?.storage_path;
    if (path) {
      const r = await db.storage.from("media").createSignedUrl(path, 60, { download: `${base}.${path.split(".").pop()}` });
      signed = r.data?.signedUrl;
    }
  }
  if (!signed) return json({ error: "File unavailable" }, 404);
  await track("download", { eventId: event.id, photoId: id, ua: req.headers.get("user-agent") });
  return NextResponse.redirect(signed, { status: 302, headers: { "Cache-Control": "no-store" } });
});
