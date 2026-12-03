import "server-only";
import { getAdminClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { hardDeletePhotos } from "@/lib/images/pipeline";

export async function runCleanup() {
  const db = getAdminClient();
  const settings = await getSettings();
  const now = Date.now();
  const iso = (ms: number) => new Date(now - ms).toISOString();

  const { data: abandoned } = await db.from("photos").select("id").eq("status", "uploading").lt("created_at", iso(24 * 3600e3)).limit(1000);
  const abandonedRemoved = await hardDeletePhotos((abandoned ?? []).map((p) => p.id));

  const { data: stuck } = await db.from("photos").update({ status: "failed" }).eq("status", "processing").lt("updated_at", iso(15 * 60e3)).select("id");
  if (stuck?.length) await db.from("processing_jobs").update({ status: "failed", last_error: "Processing timed out" }).in("photo_id", stuck.map((s) => s.id));

  const { data: trashed } = await db.from("photos").select("id").not("deleted_at", "is", null)
    .lt("deleted_at", iso(settings.privacy.trashRetentionDays * 86400e3)).limit(1000);
  const trashPurged = await hardDeletePhotos((trashed ?? []).map((p) => p.id));

  const { count: analyticsPurged } = await db.from("analytics_events").delete({ count: "exact" })
    .lt("created_at", iso(settings.privacy.analyticsRetentionDays * 86400e3));

  return { abandonedRemoved, stuckMarkedFailed: stuck?.length ?? 0, trashPurged, analyticsPurged: analyticsPurged ?? 0 };
}
