/**
 * Seed clearly-labelled SAMPLE content (abstract generated images, no real people) through the real upload API.
 * Requires the app to be running (npm run dev / npm start) and E2E_OWNER_EMAIL / E2E_OWNER_PASSWORD.
 *   npm run seed:sample -- [--photos 24]
 * Remove with: Admin → Privacy → "Remove sample content", or npm run remove:sample.
 */
import { arg } from "./lib/env";
import { adminClient, signIn, staffCredentials } from "./lib/supabase";
import { makeSampleJpeg } from "./lib/images";
import { uploadFiles } from "./lib/upload";

const perEvent = Number(arg("photos", "24"));
const db = adminClient();
const s = await signIn(staffCredentials().email, staffCredentials().password);

const SAMPLES = [
  { title: "Sample — Warehouse Session", slug: "sample-warehouse-session", date: "2026-10-18", location: "Sample City", albums: ["Main Floor", "Backstage"] },
  { title: "Sample — Rooftop Sunset", slug: "sample-rooftop-sunset", date: "2026-08-02", location: "Sample City", albums: [] },
  { title: "Sample — Winter Gala", slug: "sample-winter-gala", date: "2025-12-14", location: "Example Hall", albums: ["Arrivals"] },
];

let seed = 1;
for (const ev of SAMPLES) {
  const { data: prior } = await db.from("events").select("id").eq("slug", ev.slug).is("deleted_at", null).maybeSingle();
  if (prior) { console.log(`skip ${ev.slug} (exists)`); continue; }
  const { data: e, error } = await db.from("events").insert({
    title: ev.title, slug: ev.slug, event_date: ev.date, location: ev.location, is_sample: true,
    description: "SAMPLE CONTENT for development and demos. Generated abstract images — remove before going live.",
    status: "draft", visibility: "public",
  }).select("id").single();
  if (error) throw error;
  const albumIds: (string | null)[] = [null];
  for (const [i, title] of ev.albums.entries()) {
    const { data: a } = await db.from("albums").insert({ event_id: e.id, title, slug: title.toLowerCase().replace(/\s+/g, "-"), position: i }).select("id").single();
    if (a) albumIds.push(a.id);
  }
  const files = await Promise.all(Array.from({ length: perEvent }, () => seed++).map(async (n) => ({ name: `sample-${n}.jpg`, data: await makeSampleJpeg(n) })));
  // Distribute photos over the albums (first group = event only).
  const groups = albumIds.map((albumId, gi) => ({ albumId, files: files.filter((_, i) => i % albumIds.length === gi) }));
  let ok = 0;
  for (const g of groups) {
    const { results } = await uploadFiles(s, e.id, g.files, { albumId: g.albumId, concurrency: 3 });
    ok += results.filter((r) => r.status === "done").length;
    for (const r of results.filter((x) => x.status === "failed")) console.warn(`  ${r.name}: ${r.error}`);
  }
  await db.from("photos").update({ is_sample: true, is_published: true }).eq("event_id", e.id);
  const { data: first } = await db.from("photos").select("id").eq("event_id", e.id).eq("status", "ready").order("created_at").limit(1).maybeSingle();
  await db.from("events").update({ status: "published", published_at: new Date().toISOString(), cover_photo_id: first?.id ?? null, is_featured: ev === SAMPLES[0] }).eq("id", e.id);
  console.log(`seeded ${ev.slug}: ${ok}/${perEvent} photos`);
}
await s.api("/api/admin/revalidate", {});
console.log("Done. Sample events are marked is_sample=true and titled 'Sample — …'.");
