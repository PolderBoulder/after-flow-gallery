import { z } from "zod";
import { assertRole, canContribute, HttpError } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { extensionFor, resolveMime } from "@/lib/images/formats";
import { assertSameOrigin, handle, json } from "@/lib/http";
import { audit } from "@/lib/audit";
import { hardDeletePhotos } from "@/lib/images/pipeline";

export const runtime = "nodejs";

const Body = z.object({
  eventId: z.uuid(),
  albumId: z.uuid().nullable().optional(),
  photographerId: z.uuid().nullable().optional(),
  batchId: z.uuid().nullable().optional(),
  batchTotal: z.number().int().min(1).max(20000).optional(),
  files: z.array(z.object({
    clientId: z.string().min(1).max(100),
    name: z.string().min(1).max(255),
    size: z.number().int().positive(),
    type: z.string().max(100),
    hash: z.string().regex(/^[a-f0-9]{64}$/),
  })).min(1).max(50),
});

type Item =
  | { clientId: string; status: "upload"; photoId: string; path: string; contentType: string }
  | { clientId: string; status: "duplicate"; photoId: string; linked: boolean; eventId: string }
  | { clientId: string; status: "rejected"; reason: string };

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const user = await assertRole("photographer");
  const body = Body.parse(await req.json());
  if (!(await canContribute(user, body.eventId))) throw new HttpError(403, "You cannot upload to this event");

  const db = getAdminClient();
  const settings = await getSettings();
  const { data: event } = await db.from("events").select("id, deleted_at").eq("id", body.eventId).maybeSingle();
  if (!event || event.deleted_at) throw new HttpError(404, "Event not found");
  if (body.albumId) {
    const { data: album } = await db.from("albums").select("id, event_id").eq("id", body.albumId).maybeSingle();
    if (!album || album.event_id !== body.eventId) throw new HttpError(400, "Album does not belong to this event");
  }

  // Upload batch (= upload job / history entry)
  let batchId = body.batchId ?? null;
  if (batchId) {
    const { data: b } = await db.from("upload_batches").select("id, event_id, created_by").eq("id", batchId).maybeSingle();
    if (!b || b.event_id !== body.eventId || b.created_by !== user.id) throw new HttpError(400, "Invalid batch");
  } else {
    const { data: b, error } = await db.from("upload_batches").insert({
      event_id: body.eventId, album_id: body.albumId ?? null, created_by: user.id, total_files: body.batchTotal ?? body.files.length,
    }).select("id").single();
    if (error) throw new HttpError(500, error.message);
    batchId = b.id;
    await audit(user, "upload.batch_started", "event", body.eventId, { batchId, total: body.batchTotal ?? body.files.length });
  }

  // Duplicate detection by SHA-256 across the whole live library.
  const hashes = [...new Set(body.files.map((f) => f.hash))];
  const { data: existing } = await db.from("photos").select("id, event_id, content_hash, status, original_path, mime_type, upload_batch_id")
    .in("content_hash", hashes).is("deleted_at", null);
  const byHash = new Map((existing ?? []).map((p) => [p.content_hash, p]));

  const maxBytes = settings.uploads.maxFileMb * 1024 * 1024;
  const items: Item[] = [];
  let duplicates = 0;
  const seenInRequest = new Set<string>();

  for (const f of body.files) {
    const mime = resolveMime(f.name, f.type);
    if (!mime) { items.push({ clientId: f.clientId, status: "rejected", reason: "Unsupported file type" }); continue; }
    if (f.size > maxBytes) { items.push({ clientId: f.clientId, status: "rejected", reason: `File is larger than ${settings.uploads.maxFileMb} MB` }); continue; }

    const dup = byHash.get(f.hash);
    if (dup && dup.status === "uploading" && dup.event_id === body.eventId && !seenInRequest.has(f.hash)) {
      // Same file from an interrupted session: hand back the reserved slot so TUS can resume it.
      seenInRequest.add(f.hash);
      if (dup.upload_batch_id !== batchId) await db.from("photos").update({ upload_batch_id: batchId }).eq("id", dup.id);
      if (body.albumId) await db.from("album_photos").upsert({ album_id: body.albumId, photo_id: dup.id }, { onConflict: "album_id,photo_id", ignoreDuplicates: true });
      items.push({ clientId: f.clientId, status: "upload", photoId: dup.id, path: dup.original_path, contentType: dup.mime_type });
      continue;
    }
    if ((dup && dup.status !== "failed") || seenInRequest.has(f.hash)) {
      duplicates++;
      let linked = false;
      if (dup && body.albumId && dup.event_id === body.eventId) {
        const { error } = await db.from("album_photos").upsert({ album_id: body.albumId, photo_id: dup.id }, { onConflict: "album_id,photo_id", ignoreDuplicates: true });
        linked = !error;
      }
      items.push({ clientId: f.clientId, status: "duplicate", photoId: dup?.id ?? "", linked, eventId: dup?.event_id ?? body.eventId });
      continue;
    }
    if (dup && dup.status === "failed") {
      // A previous attempt failed for this exact file: clear it so the new upload can take its place.
      await hardDeletePhotos([dup.id]);
    }
    seenInRequest.add(f.hash);

    const photoId = crypto.randomUUID();
    const path = `${body.eventId}/${photoId}.${extensionFor(mime)}`;
    const { error } = await db.from("photos").insert({
      id: photoId,
      event_id: body.eventId,
      photographer_id: body.photographerId ?? null,
      uploaded_by: user.id,
      upload_batch_id: batchId,
      original_path: path,
      original_filename: f.name.slice(0, 255),
      mime_type: mime,
      file_size: f.size,
      content_hash: f.hash,
      status: "uploading",
    });
    if (error) {
      if (error.code === "23505") { // raced with a parallel request uploading the same file
        duplicates++;
        items.push({ clientId: f.clientId, status: "duplicate", photoId: "", linked: false, eventId: body.eventId });
      } else {
        items.push({ clientId: f.clientId, status: "rejected", reason: "Could not register file" });
      }
      continue;
    }
    await db.from("processing_jobs").insert({ photo_id: photoId, status: "queued" });
    if (body.albumId) await db.from("album_photos").insert({ album_id: body.albumId, photo_id: photoId });
    items.push({ clientId: f.clientId, status: "upload", photoId, path, contentType: mime });
  }

  if (duplicates) {
    const { data: b } = await db.from("upload_batches").select("duplicates").eq("id", batchId!).single();
    await db.from("upload_batches").update({ duplicates: (b?.duplicates ?? 0) + duplicates }).eq("id", batchId!);
  }
  return json({ batchId, items });
});
