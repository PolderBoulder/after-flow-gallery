/** Delete every event flagged is_sample (and all its photos + storage objects). Same as Admin → Privacy → Remove sample content. */
import { adminClient, signIn, staffCredentials } from "./lib/supabase";

const db = adminClient();
const { data: events } = await db.from("events").select("id, slug").eq("is_sample", true);
const ids = (events ?? []).map((e) => e.id);
if (!ids.length) { console.log("No sample content."); process.exit(0); }
const { data: photos } = await db.from("photos").select("id, original_path").in("event_id", ids);
const photoIds = (photos ?? []).map((p) => p.id);
for (let i = 0; i < photoIds.length; i += 100) {
  const chunk = photoIds.slice(i, i + 100);
  const { data: variants } = await db.from("photo_variants").select("storage_path").in("photo_id", chunk);
  const originals = (photos ?? []).filter((p) => chunk.includes(p.id)).map((p) => p.original_path);
  if (originals.length) await db.storage.from("originals").remove(originals);
  if (variants?.length) await db.storage.from("media").remove(variants.map((v) => v.storage_path));
  await db.from("photos").delete().in("id", chunk);
}
await db.from("events").delete().in("id", ids);
console.log(`Removed ${ids.length} sample event(s): ${(events ?? []).map((e) => e.slug).join(", ")}`);
try {
  const s = await signIn(staffCredentials().email, staffCredentials().password);
  await s.api("/api/admin/revalidate", {});
} catch {
  console.log("(App not reachable for cache flush — public pages refresh within an hour or on restart.)");
}
