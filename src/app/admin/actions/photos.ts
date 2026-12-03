"use server";
import { z } from "zod";
import { assertRole, canContribute, HttpError, isStaff } from "@/lib/auth";
import { createUserClient, getAdminClient } from "@/lib/supabase/clients";
import { invalidate, TAGS } from "@/lib/cache";
import { audit } from "@/lib/audit";
import { hardDeletePhotos, processPhoto } from "@/lib/images/pipeline";
import { cleanText } from "@/lib/utils";

const BulkInput = z.object({
  ids: z.array(z.uuid()).min(1).max(1000),
  action: z.enum([
    "publish", "unpublish", "feature", "unfeature", "trash", "restore", "purge",
    "move", "add_to_album", "remove_from_album", "set_cover", "set_album_cover", "set_photographer", "retry",
  ]),
  eventId: z.uuid().optional(),
  albumId: z.uuid().optional(),
  photographerId: z.union([z.uuid(), z.literal("")]).optional(),
});

export type BulkResult = { ok: boolean; message: string };

export async function bulkPhotoAction(input: z.input<typeof BulkInput>): Promise<BulkResult> {
  try {
    const user = await assertRole("photographer");
    const { ids, action, eventId, albumId, photographerId } = BulkInput.parse(input);
    const admin = getAdminClient();
    const { data: photos } = await admin.from("photos").select("id, event_id").in("id", ids);
    if (!photos?.length) throw new HttpError(404, "No photos found");
    const events = [...new Set(photos.map((p) => p.event_id))];
    const staff = isStaff(user);
    if (!staff) {
      // Photographers may only publish/feature/retry photos of events they are assigned to.
      if (!["publish", "unpublish", "retry", "set_photographer"].includes(action)) throw new HttpError(403, "Only administrators can do that");
      for (const ev of events) if (!(await canContribute(user, ev))) throw new HttpError(403, "Not allowed for one of the selected events");
    }
    const db = await createUserClient();
    const now = new Date().toISOString();
    let message = "";

    switch (action) {
      case "publish":
        await db.from("photos").update({ is_published: true, published_at: now }).in("id", ids).eq("status", "ready");
        message = `${ids.length} photo(s) published`;
        break;
      case "unpublish":
        await db.from("photos").update({ is_published: false }).in("id", ids);
        message = `${ids.length} photo(s) unpublished`;
        break;
      case "feature":
      case "unfeature":
        await db.from("photos").update({ is_featured: action === "feature" }).in("id", ids);
        message = action === "feature" ? "Marked as featured" : "Removed from featured";
        break;
      case "trash":
        await db.from("photos").update({ deleted_at: now, is_featured: false }).in("id", ids);
        await db.from("events").update({ cover_photo_id: null }).in("cover_photo_id", ids);
        await db.from("albums").update({ cover_photo_id: null }).in("cover_photo_id", ids);
        message = `${ids.length} photo(s) moved to the trash`;
        break;
      case "restore": {
        // A restored photo must not collide with a live duplicate (unique hash index).
        const { error } = await db.from("photos").update({ deleted_at: null }).in("id", ids);
        if (error) throw new HttpError(409, "One of the photos already exists in the library again (duplicate) and cannot be restored.");
        message = `${ids.length} photo(s) restored`;
        break;
      }
      case "purge": {
        if (user.role !== "owner" && user.role !== "admin") throw new HttpError(403, "Not allowed");
        const { data: trashed } = await admin.from("photos").select("id").in("id", ids).not("deleted_at", "is", null);
        const n = await hardDeletePhotos((trashed ?? []).map((p) => p.id));
        message = `${n} photo(s) permanently deleted`;
        break;
      }
      case "move": {
        if (!eventId) throw new HttpError(400, "Choose a destination event");
        // Album memberships belong to the old event, so they are removed on move.
        await db.from("album_photos").delete().in("photo_id", ids);
        await db.from("photos").update({ event_id: eventId }).in("id", ids);
        await db.from("events").update({ cover_photo_id: null }).in("cover_photo_id", ids).neq("id", eventId);
        events.push(eventId);
        message = `${ids.length} photo(s) moved`;
        break;
      }
      case "add_to_album": {
        if (!albumId) throw new HttpError(400, "Choose an album");
        const { data: album } = await db.from("albums").select("event_id").eq("id", albumId).single();
        const eligible = photos.filter((p) => p.event_id === album?.event_id).map((p) => p.id);
        if (!eligible.length) throw new HttpError(400, "Photos can only be added to albums of their own event");
        const { count } = await db.from("album_photos").select("photo_id", { count: "exact", head: true }).eq("album_id", albumId);
        await db.from("album_photos").upsert(
          eligible.map((photo_id, i) => ({ album_id: albumId, photo_id, position: (count ?? 0) + i + 1 })),
          { onConflict: "album_id,photo_id", ignoreDuplicates: true },
        );
        message = `${eligible.length} photo(s) added to the album (no files duplicated)` + (eligible.length < ids.length ? `; ${ids.length - eligible.length} skipped (other event)` : "");
        break;
      }
      case "remove_from_album":
        if (!albumId) throw new HttpError(400, "Choose an album");
        await db.from("album_photos").delete().eq("album_id", albumId).in("photo_id", ids);
        message = "Removed from album";
        break;
      case "set_cover": {
        const p = photos[0];
        await db.from("events").update({ cover_photo_id: p.id }).eq("id", p.event_id);
        message = "Event cover updated";
        break;
      }
      case "set_album_cover":
        if (!albumId) throw new HttpError(400, "Choose an album");
        await db.from("albums").update({ cover_photo_id: ids[0] }).eq("id", albumId);
        message = "Album cover updated";
        break;
      case "set_photographer":
        await db.from("photos").update({ photographer_id: photographerId || null }).in("id", ids);
        message = "Photographer credit updated";
        break;
      case "retry": {
        const { data: failed } = await admin.from("photos").select("id").in("id", ids).eq("status", "failed");
        let ok = 0;
        for (const p of failed ?? []) if ((await processPhoto(p.id)).ok) ok++;
        message = `${ok} of ${(failed ?? []).length} failed photo(s) processed successfully`;
        break;
      }
    }
    await audit(user, `photos.${action}`, "photo", ids.length === 1 ? ids[0] : "", { count: ids.length, eventId, albumId });
    invalidate(TAGS.gallery, ...events.map(TAGS.event));
    return { ok: true, message };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Action failed" };
  }
}

const MetaInput = z.object({
  id: z.uuid(),
  title: z.string().max(200),
  caption: z.string().max(2000),
  alt_text: z.string().max(500),
  photographer_id: z.union([z.uuid(), z.literal("")]),
  is_published: z.boolean(),
  is_featured: z.boolean(),
  tags: z.string().max(1000),
});

export async function updatePhotoMeta(input: z.input<typeof MetaInput>): Promise<BulkResult> {
  try {
    const user = await assertRole("photographer");
    const d = MetaInput.parse(input);
    const { data: photo } = await getAdminClient().from("photos").select("event_id, status").eq("id", d.id).single();
    if (!photo || !(await canContribute(user, photo.event_id))) throw new HttpError(403, "Not allowed");
    const db = await createUserClient();
    const { error } = await db.from("photos").update({
      title: cleanText(d.title, 200), caption: cleanText(d.caption, 2000), alt_text: cleanText(d.alt_text, 500),
      photographer_id: d.photographer_id || null,
      is_published: d.is_published && photo.status === "ready",
      is_featured: isStaff(user) ? d.is_featured : undefined,
    }).eq("id", d.id);
    if (error) throw error;
    if (isStaff(user)) {
      const names = d.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 30);
      await db.from("photo_tags").delete().eq("photo_id", d.id);
      if (names.length) {
        const { slugify } = await import("@/lib/utils");
        const { data: tags } = await db.from("tags").upsert(names.map((n) => ({ name: n.slice(0, 60), slug: slugify(n, 60) })), { onConflict: "slug" }).select("id");
        if (tags?.length) await db.from("photo_tags").insert(tags.map((t) => ({ photo_id: d.id, tag_id: t.id })));
      }
    }
    await audit(user, "photo.updated", "photo", d.id);
    invalidate(TAGS.gallery, TAGS.event(photo.event_id));
    return { ok: true, message: "Photo saved" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Save failed" };
  }
}

const OrderInput = z.object({ eventId: z.uuid(), albumId: z.uuid().nullable(), ids: z.array(z.uuid()).min(1).max(5000) });

/** Persist a manual order (event gallery or album). */
export async function saveOrder(input: z.input<typeof OrderInput>): Promise<BulkResult> {
  try {
    const user = await assertRole("admin");
    const { eventId, albumId, ids } = OrderInput.parse(input);
    const db = await createUserClient();
    // Small batches of parallel updates keep this fast for large galleries.
    for (let i = 0; i < ids.length; i += 50) {
      await Promise.all(ids.slice(i, i + 50).map((id, j) =>
        albumId
          ? db.from("album_photos").update({ position: i + j + 1 }).eq("album_id", albumId).eq("photo_id", id)
          : db.from("photos").update({ position: i + j + 1 }).eq("id", id).eq("event_id", eventId),
      ));
    }
    await audit(user, "photos.reordered", albumId ? "album" : "event", albumId ?? eventId, { count: ids.length });
    invalidate(TAGS.gallery, TAGS.event(eventId));
    return { ok: true, message: "Order saved" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not save order" };
  }
}
