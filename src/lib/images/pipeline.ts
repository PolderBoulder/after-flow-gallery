import "server-only";
import { getAdminClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { invalidate, TAGS } from "@/lib/cache";
import { processImage, variantPath } from "./process";

export type ProcessResult = { ok: true; photoId: string; published: boolean } | { ok: false; photoId: string; error: string };

/**
 * Process one uploaded original end-to-end. Idempotent: safe to call again after a failure
 * (variants are upserted, counters are recomputed by triggers).
 */
export async function processPhoto(photoId: string): Promise<ProcessResult> {
  const db = getAdminClient();
  const { data: photo, error } = await db
    .from("photos")
    .select("id, event_id, original_path, status, upload_batch_id, deleted_at")
    .eq("id", photoId)
    .maybeSingle();
  if (error || !photo) return { ok: false, photoId, error: "Photo not found" };
  if (photo.deleted_at) return { ok: false, photoId, error: "Photo was deleted" };
  if (photo.status === "ready") return { ok: true, photoId, published: false };

  const { data: job } = await db.from("processing_jobs").select("attempts").eq("photo_id", photoId).maybeSingle();
  await db.from("processing_jobs").upsert(
    { photo_id: photoId, status: "running", attempts: (job?.attempts ?? 0) + 1, started_at: new Date().toISOString(), last_error: null },
    { onConflict: "photo_id" },
  );
  await db.from("photos").update({ status: "processing" }).eq("id", photoId);

  try {
    const settings = await getSettings();
    const { data: blob, error: dlErr } = await db.storage.from("originals").download(photo.original_path);
    if (dlErr || !blob) throw new Error("Original file not found in storage — upload it again");
    const original = Buffer.from(await blob.arrayBuffer());

    const result = await processImage(original, settings.images);

    const rows = [];
    for (const v of result.variants) {
      const path = variantPath(photo.event_id, photoId, v.kind, v.format);
      const { error: upErr } = await db.storage.from("media").upload(path, v.data, {
        contentType: v.format === "jpeg" ? "image/jpeg" : `image/${v.format}`,
        upsert: true,
        cacheControl: "31536000",
      });
      if (upErr) throw new Error(`Storing ${v.kind} variant failed: ${upErr.message}`);
      rows.push({ photo_id: photoId, kind: v.kind, format: v.format, width: v.width, height: v.height, bytes: v.data.length, storage_path: path });
    }
    const { error: varErr } = await db.from("photo_variants").upsert(rows, { onConflict: "photo_id,kind,format" });
    if (varErr) throw new Error(`Saving variants failed: ${varErr.message}`);

    const { data: event } = await db.from("events").select("id, publishing_mode, cover_photo_id").eq("id", photo.event_id).single();
    const mode = event?.publishing_mode === "inherit" || !event ? settings.publishing.mode : event.publishing_mode;
    const publish = mode === "auto";
    const now = new Date().toISOString();

    const { error: updErr } = await db.from("photos").update({
      status: "ready",
      width: result.width,
      height: result.height,
      blur_data_url: result.blurDataUrl,
      dominant_color: result.dominantColor,
      taken_at: result.takenAt,
      exif: result.exif,
      is_published: publish,
      published_at: publish ? now : null,
    }).eq("id", photoId);
    if (updErr) throw new Error(updErr.message);

    if (event && !event.cover_photo_id && publish) {
      await db.from("events").update({ cover_photo_id: photoId }).eq("id", event.id).is("cover_photo_id", null);
    }
    await db.from("processing_jobs").update({ status: "succeeded", finished_at: now, last_error: null }).eq("photo_id", photoId);
    if (photo.upload_batch_id) await db.rpc("refresh_batch_counts", { p_batch: photo.upload_batch_id });
    invalidate(TAGS.gallery, TAGS.event(photo.event_id));
    return { ok: true, photoId, published: publish };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db.from("photos").update({ status: "failed" }).eq("id", photoId);
    await db.from("processing_jobs").update({ status: "failed", last_error: message.slice(0, 1000), finished_at: new Date().toISOString() }).eq("photo_id", photoId);
    if (photo.upload_batch_id) await db.rpc("refresh_batch_counts", { p_batch: photo.upload_batch_id });
    return { ok: false, photoId, error: message };
  }
}

/** Remove storage objects + rows for photos (used by trash purge, cancel and cleanup). */
export async function hardDeletePhotos(photoIds: string[]) {
  if (!photoIds.length) return 0;
  const db = getAdminClient();
  let removed = 0;
  for (let i = 0; i < photoIds.length; i += 100) {
    const ids = photoIds.slice(i, i + 100);
    const { data: photos } = await db.from("photos").select("id, event_id, original_path").in("id", ids);
    const { data: variants } = await db.from("photo_variants").select("storage_path").in("photo_id", ids);
    const originals = (photos ?? []).map((p) => p.original_path);
    if (originals.length) await db.storage.from("originals").remove(originals);
    const vpaths = (variants ?? []).map((v) => v.storage_path);
    if (vpaths.length) await db.storage.from("media").remove(vpaths);
    // Clear cover references first (FK is ON DELETE SET NULL, but be explicit for albums too).
    const { error } = await db.from("photos").delete().in("id", ids);
    if (!error) removed += ids.length;
    for (const ev of new Set((photos ?? []).map((p) => p.event_id))) invalidate(TAGS.event(ev));
  }
  invalidate(TAGS.gallery);
  return removed;
}
