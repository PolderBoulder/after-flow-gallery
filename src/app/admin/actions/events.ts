"use server";
import { redirect } from "next/navigation";
import { assertRole, HttpError } from "@/lib/auth";
import { createUserClient, getAdminClient } from "@/lib/supabase/clients";
import { invalidate, TAGS } from "@/lib/cache";
import { audit } from "@/lib/audit";
import { attempt, bool, date, str, triBool, uuid, uuids } from "@/lib/form";
import { hashPassword } from "@/lib/security/password";
import { slugify } from "@/lib/utils";
import type { ActionResult } from "@/components/ui/action-form";

async function uniqueSlug(table: "events", base: string, excludeId?: string) {
  const db = getAdminClient();
  let slug = base;
  for (let i = 2; i < 200; i++) {
    let q = db.from(table).select("id").eq("slug", slug).is("deleted_at", null);
    if (excludeId) q = q.neq("id", excludeId);
    const { data } = await q.maybeSingle();
    if (!data) return slug;
    slug = `${base}-${i}`;
  }
  throw new Error("Could not find a free URL slug");
}

async function syncTaxonomies(eventId: string, fd: FormData) {
  const db = await createUserClient();
  const categories = uuids(fd, "categories");
  const photographers = uuids(fd, "photographers");
  const tagNames = str(fd, "tags", 1000).split(",").map((t) => t.trim()).filter(Boolean).slice(0, 30);

  await db.from("event_categories").delete().eq("event_id", eventId);
  if (categories.length) await db.from("event_categories").insert(categories.map((category_id) => ({ event_id: eventId, category_id })));

  await db.from("event_photographers").delete().eq("event_id", eventId);
  if (photographers.length) await db.from("event_photographers").insert(photographers.map((photographer_id) => ({ event_id: eventId, photographer_id })));

  await db.from("event_tags").delete().eq("event_id", eventId);
  if (tagNames.length) {
    const rows = tagNames.map((name) => ({ name: name.slice(0, 60), slug: slugify(name, 60) }));
    const { data: tags, error } = await db.from("tags").upsert(rows, { onConflict: "slug", ignoreDuplicates: false }).select("id");
    if (error) throw error;
    await db.from("event_tags").insert((tags ?? []).map((t) => ({ event_id: eventId, tag_id: t.id })));
  }
}

function eventFields(fd: FormData) {
  const title = str(fd, "title", 160);
  if (!title) throw new HttpError(400, "Title is required");
  const start = date(fd, "event_date");
  const end = date(fd, "end_date");
  if (start && end && end < start) throw new HttpError(400, "End date must be after the start date");
  const layout = str(fd, "gallery_layout");
  const mode = str(fd, "publishing_mode");
  return {
    title,
    event_date: start,
    end_date: end,
    location: str(fd, "location", 200),
    description: str(fd, "description", 8000),
    credits: str(fd, "credits", 500),
    is_featured: bool(fd, "is_featured"),
    gallery_layout: (["masonry", "justified", "grid", "editorial", "slideshow"].includes(layout) ? layout : null) as "masonry" | "justified" | "grid" | "editorial" | "slideshow" | null,
    publishing_mode: (["auto", "manual"].includes(mode) ? mode : "inherit") as "inherit" | "auto" | "manual",
    seo_title: str(fd, "seo_title", 160),
    seo_description: str(fd, "seo_description", 320),
  };
}

export async function createEvent(_: ActionResult, fd: FormData): Promise<ActionResult> {
  let id = "";
  const res = await attempt(async () => {
    const user = await assertRole("admin");
    const fields = eventFields(fd);
    const slug = await uniqueSlug("events", slugify(str(fd, "slug") || fields.title));
    const db = await createUserClient();
    const { data, error } = await db.from("events").insert({ ...fields, slug, created_by: user.id }).select("id").single();
    if (error) throw error;
    id = data.id;
    await syncTaxonomies(id, fd);
    await audit(user, "event.created", "event", id, { title: fields.title });
    invalidate(TAGS.gallery);
  });
  if (res?.ok && id) redirect(`/admin/events/${id}?created=1`);
  return res;
}

export async function updateEvent(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    if (!id) throw new HttpError(400, "Missing event");
    const fields = eventFields(fd);
    const slug = await uniqueSlug("events", slugify(str(fd, "slug") || fields.title), id);
    const db = await createUserClient();
    const { error } = await db.from("events").update({ ...fields, slug }).eq("id", id);
    if (error) throw error;
    await syncTaxonomies(id, fd);
    await audit(user, "event.updated", "event", id, { title: fields.title });
    invalidate(TAGS.gallery, TAGS.event(id));
  }, "Event saved");
}

export async function setEventPublication(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    const status = str(fd, "status");
    const visibility = str(fd, "visibility");
    if (!id || !["draft", "published", "archived"].includes(status) || !["public", "unlisted", "private"].includes(visibility)) {
      throw new HttpError(400, "Invalid publication settings");
    }
    const db = await createUserClient();
    const { data: current } = await db.from("events").select("status, published_at").eq("id", id).single();
    const { error } = await db.from("events").update({
      status: status as "draft" | "published" | "archived",
      visibility: visibility as "public" | "unlisted" | "private",
      published_at: status === "published" ? current?.published_at ?? new Date().toISOString() : current?.published_at ?? null,
    }).eq("id", id);
    if (error) throw error;
    // Publishing an event in auto mode also publishes its processed photos that are still pending.
    if (status === "published" && bool(fd, "publish_photos")) {
      await db.from("photos").update({ is_published: true, published_at: new Date().toISOString() })
        .eq("event_id", id).eq("status", "ready").eq("is_published", false).is("deleted_at", null);
    }
    await audit(user, `event.${status}`, "event", id, { visibility });
    invalidate(TAGS.gallery, TAGS.event(id));
  }, "Publication settings saved");
}

export async function setEventPassword(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    if (!id) throw new HttpError(400, "Missing event");
    const db = await createUserClient();
    if (bool(fd, "remove")) {
      await db.from("events").update({ is_password_protected: false }).eq("id", id);
      await db.from("event_secrets").upsert({ event_id: id, password_hash: null }, { onConflict: "event_id" });
      await audit(user, "event.password_removed", "event", id);
      invalidate(TAGS.gallery, TAGS.event(id));
      return { ok: true, message: "Password protection removed" };
    }
    const password = String(fd.get("password") ?? "");
    if (password.length < 4) throw new HttpError(400, "Use at least 4 characters");
    const { data: existing } = await db.from("event_secrets").select("password_version").eq("event_id", id).maybeSingle();
    const { error } = await db.from("event_secrets").upsert({
      event_id: id, password_hash: await hashPassword(password), password_version: (existing?.password_version ?? 0) + 1,
    }, { onConflict: "event_id" });
    if (error) throw error;
    await db.from("events").update({ is_password_protected: true }).eq("id", id);
    await audit(user, "event.password_set", "event", id);
    invalidate(TAGS.gallery, TAGS.event(id));
    return { ok: true, message: "Password saved. Previously unlocked visitors must enter the new password." };
  });
}

export async function updateDownloadPolicy(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    if (!id) throw new HttpError(400, "Missing event");
    const db = await createUserClient();
    const { error } = await db.from("download_policies").upsert({
      event_id: id,
      allow_downloads: triBool(fd, "allow_downloads"),
      allow_web: triBool(fd, "allow_web"),
      allow_original: triBool(fd, "allow_original"),
      allow_album_zip: triBool(fd, "allow_album_zip"),
      allow_event_zip: triBool(fd, "allow_event_zip"),
    }, { onConflict: "event_id" });
    if (error) throw error;
    await audit(user, "event.downloads_updated", "event", id);
    invalidate(TAGS.gallery, TAGS.event(id));
  }, "Download settings saved");
}

export async function deleteEvent(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const res = await attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    if (!id) throw new HttpError(400, "Missing event");
    if (str(fd, "confirm") !== "DELETE") throw new HttpError(400, 'Type DELETE to confirm');
    const db = await createUserClient();
    const now = new Date().toISOString();
    // Soft delete: photos move to the trash (restorable until the retention period ends).
    await db.from("photos").update({ deleted_at: now }).eq("event_id", id).is("deleted_at", null);
    await db.from("albums").update({ deleted_at: now }).eq("event_id", id).is("deleted_at", null);
    const { error } = await db.from("events").update({ deleted_at: now, status: "archived", is_featured: false }).eq("id", id);
    if (error) throw error;
    await audit(user, "event.deleted", "event", id);
    invalidate(TAGS.gallery, TAGS.event(id));
  });
  if (res?.ok) redirect("/admin/events?deleted=1");
  return res;
}

export async function grantGalleryAccess(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    const email = str(fd, "email", 254).toLowerCase();
    const level = str(fd, "access_level") === "photographer" ? "photographer" : "viewer";
    if (!id || !email) throw new HttpError(400, "Email is required");
    const { data: profile } = await getAdminClient().from("profiles").select("id, role").ilike("email", email).maybeSingle();
    if (!profile) throw new HttpError(404, "No user with that email. Invite them first under User Management.");
    if (level === "photographer" && !["photographer", "admin", "owner"].includes(profile.role)) {
      throw new HttpError(400, "That user does not have the Photographer role.");
    }
    const db = await createUserClient();
    const { error } = await db.from("gallery_access").upsert({ event_id: id, user_id: profile.id, access_level: level, granted_by: user.id }, { onConflict: "event_id,user_id" });
    if (error) throw error;
    await audit(user, "event.access_granted", "event", id, { email, level });
    return { ok: true, message: `Access granted to ${email}` };
  });
}

export async function revokeGalleryAccess(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    const userId = uuid(fd, "user_id");
    if (!id || !userId) throw new HttpError(400, "Missing data");
    const db = await createUserClient();
    await db.from("gallery_access").delete().eq("event_id", id).eq("user_id", userId);
    await audit(user, "event.access_revoked", "event", id, { userId });
  }, "Access removed");
}

// ---------------------------------------------------------------------------
// Albums
// ---------------------------------------------------------------------------
async function uniqueAlbumSlug(eventId: string, base: string, excludeId?: string) {
  const db = getAdminClient();
  let slug = base;
  for (let i = 2; i < 200; i++) {
    let q = db.from("albums").select("id").eq("event_id", eventId).eq("slug", slug).is("deleted_at", null);
    if (excludeId) q = q.neq("id", excludeId);
    const { data } = await q.maybeSingle();
    if (!data) return slug;
    slug = `${base}-${i}`;
  }
  throw new Error("Could not find a free album slug");
}

export async function createAlbum(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const eventId = uuid(fd, "event_id");
    const title = str(fd, "title", 120);
    if (!eventId || !title) throw new HttpError(400, "Album title is required");
    const db = await createUserClient();
    const { count } = await db.from("albums").select("id", { count: "exact", head: true }).eq("event_id", eventId).is("deleted_at", null);
    const slug = await uniqueAlbumSlug(eventId, slugify(title));
    const { data, error } = await db.from("albums").insert({
      event_id: eventId, title, slug, description: str(fd, "description", 2000), position: (count ?? 0) + 1,
    }).select("id").single();
    if (error) throw error;
    await audit(user, "album.created", "album", data.id, { title, eventId });
    invalidate(TAGS.gallery, TAGS.event(eventId));
    return { ok: true, message: `Album “${title}” created` };
  });
}

export async function updateAlbum(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    const title = str(fd, "title", 120);
    if (!id || !title) throw new HttpError(400, "Album title is required");
    const db = await createUserClient();
    const { data: album } = await db.from("albums").select("event_id").eq("id", id).single();
    if (!album) throw new HttpError(404, "Album not found");
    const slug = await uniqueAlbumSlug(album.event_id, slugify(str(fd, "slug") || title), id);
    const { error } = await db.from("albums").update({
      title, slug, description: str(fd, "description", 2000), is_published: bool(fd, "is_published"),
      position: Number.parseInt(String(fd.get("position") ?? "0"), 10) || 0,
    }).eq("id", id);
    if (error) throw error;
    await audit(user, "album.updated", "album", id, { title });
    invalidate(TAGS.gallery, TAGS.event(album.event_id));
  }, "Album saved");
}

export async function deleteAlbum(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    if (!id) throw new HttpError(400, "Missing album");
    const db = await createUserClient();
    const { data: album } = await db.from("albums").select("event_id, title").eq("id", id).single();
    // Photos stay in the event; only the grouping is removed.
    await db.from("album_photos").delete().eq("album_id", id);
    const { error } = await db.from("albums").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
    await audit(user, "album.deleted", "album", id, { title: album?.title });
    invalidate(TAGS.gallery, album ? TAGS.event(album.event_id) : TAGS.gallery);
  }, "Album removed (photos remain in the event)");
}
