"use server";
import { assertRole, HttpError } from "@/lib/auth";
import { createUserClient, getAdminClient } from "@/lib/supabase/clients";
import { audit } from "@/lib/audit";
import { attempt, str, uuid } from "@/lib/form";
import { runCleanup } from "@/lib/cleanup";
import { hardDeletePhotos } from "@/lib/images/pipeline";
import { invalidate, TAGS } from "@/lib/cache";
import type { ActionResult } from "@/components/ui/action-form";

export async function updateRemovalRequest(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    const status = str(fd, "status");
    if (!id || !["new", "in_progress", "resolved", "rejected"].includes(status)) throw new HttpError(400, "Invalid input");
    const db = await createUserClient();
    await db.from("removal_requests").update({
      status: status as "new", handled_by: user.id,
      resolved_at: status === "resolved" || status === "rejected" ? new Date().toISOString() : null,
    }).eq("id", id);
    await audit(user, "privacy.removal_request_updated", "removal_request", id, { status });
  }, "Request updated");
}

export async function deleteRemovalRequest(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    if (!id) throw new HttpError(400, "Invalid input");
    await (await createUserClient()).from("removal_requests").delete().eq("id", id);
    await audit(user, "privacy.removal_request_deleted", "removal_request", id);
  }, "Request deleted");
}

export async function markMessage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const id = uuid(fd, "id");
    if (!id) throw new HttpError(400, "Invalid input");
    const db = await createUserClient();
    if (fd.get("delete") === "1") {
      await db.from("contact_messages").delete().eq("id", id);
      await audit(user, "privacy.message_deleted", "contact_message", id);
      return { ok: true, message: "Message deleted" };
    }
    await db.from("contact_messages").update({ read_at: new Date().toISOString() }).eq("id", id);
  }, "Marked as read");
}

export async function runMaintenance(_prev: ActionResult): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const r = await runCleanup();
    await audit(user, "maintenance.run", "system", "", r);
    return { ok: true, message: `Removed ${r.abandonedRemoved} abandoned upload(s), marked ${r.stuckMarkedFailed} stuck job(s) failed, purged ${r.trashPurged} trashed photo(s) past retention and ${r.analyticsPurged} old analytics row(s).` };
  });
}

export async function emptyTrash(_prev: ActionResult): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const { data } = await getAdminClient().from("photos").select("id").not("deleted_at", "is", null).limit(5000);
    const n = await hardDeletePhotos((data ?? []).map((p) => p.id));
    await audit(user, "storage.trash_emptied", "photo", "", { count: n });
    return { ok: true, message: `${n} photo(s) permanently deleted` };
  });
}

export async function deleteAnalytics(_prev: ActionResult): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("owner");
    const { count } = await getAdminClient().from("analytics_events").delete({ count: "exact" }).gte("id", 0);
    await audit(user, "privacy.analytics_deleted", "analytics", "", { count });
    return { ok: true, message: `${count ?? 0} analytics records deleted` };
  });
}

/** Removes everything flagged as sample content (events + their photos + files). */
export async function removeSampleContent(_prev: ActionResult): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const db = getAdminClient();
    const { data: events } = await db.from("events").select("id").eq("is_sample", true);
    const ids = (events ?? []).map((e) => e.id);
    if (!ids.length) return { ok: true, message: "No sample content found" };
    const { data: photos } = await db.from("photos").select("id").in("event_id", ids);
    await hardDeletePhotos((photos ?? []).map((p) => p.id));
    await db.from("events").delete().in("id", ids);
    await audit(user, "sample.removed", "event", "", { events: ids.length });
    invalidate(TAGS.gallery, TAGS.settings);
    return { ok: true, message: `Removed ${ids.length} sample event(s) and their photos` };
  });
}
