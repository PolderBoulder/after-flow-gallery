import { admin } from "./helpers";

/** Remove events created by previous e2e runs (slug e2e-*), including storage objects. */
export async function cleanupE2E() {
  const db = admin();
  const { data: events } = await db.from("events").select("id").like("slug", "e2e-%");
  for (const e of events ?? []) {
    const { data: ph } = await db.from("photos").select("id, original_path").eq("event_id", e.id);
    const ids = (ph ?? []).map((p) => p.id);
    if (ids.length) {
      const { data: v } = await db.from("photo_variants").select("storage_path").in("photo_id", ids);
      await db.storage.from("originals").remove((ph ?? []).map((p) => p.original_path));
      if (v?.length) await db.storage.from("media").remove(v.map((x) => x.storage_path));
      await db.from("photos").delete().in("id", ids);
    }
    await db.from("events").delete().eq("id", e.id);
  }
}
