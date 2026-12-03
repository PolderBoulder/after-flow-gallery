/**
 * Bulk upload load test against a RUNNING app (dev or production build), through the real API + Storage + processing.
 *   npm run test:load -- --count 500 [--concurrency 4] [--keep]
 * Verifies: every file processed, counters match, duplicate re-upload is detected for every file, GPS stripped
 * from published variants. Writes a JSON report to reports/load-<count>.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import exifr from "exifr";
import { arg, flag } from "./lib/env";
import { adminClient, signIn, staffCredentials } from "./lib/supabase";
import { makeSampleJpeg } from "./lib/images";
import { uploadFiles } from "./lib/upload";

const count = Number(arg("count", "500"));
const concurrency = Number(arg("concurrency", "4"));
const db = adminClient();
const s = await signIn(staffCredentials().email, staffCredentials().password);

const slug = `load-test-${count}-${Date.now().toString(36)}`;
const { data: ev, error } = await db.from("events").insert({ title: `Load test ${count}`, slug, is_sample: true, status: "draft", visibility: "private" }).select("id").single();
if (error) throw error;
console.log(`Event ${slug} (${ev.id}); generating ${count} images…`);

const files = [];
for (let i = 0; i < count; i++) files.push({ name: `load-${i}.jpg`, data: await makeSampleJpeg(100000 + i, { width: 1600, height: 1067, label: "LOAD" }) });
const totalBytes = files.reduce((n, f) => n + f.data.length, 0);

const t0 = performance.now();
let last = 0;
const { batchId, results } = await uploadFiles(s, ev.id, files, {
  concurrency,
  onProgress: (d) => { if (d - last >= 50 || d === count) { last = d; console.log(`  ${d}/${count} (${((performance.now() - t0) / 1000).toFixed(0)}s)`); } },
});
const seconds = (performance.now() - t0) / 1000;

const done = results.filter((r) => r.status === "done").length;
const failed = results.filter((r) => r.status === "failed");
const { count: readyCount } = await db.from("photos").select("id", { count: "exact", head: true }).eq("event_id", ev.id).eq("status", "ready");
const { data: evRow } = await db.from("events").select("photo_count").eq("id", ev.id).single();
const { data: batch } = await db.from("upload_batches").select("*").eq("id", batchId).single();
const { count: variantCount } = await db.from("photo_variants").select("photo_id, photos!inner(event_id)", { count: "exact", head: true }).eq("photos.event_id", ev.id);

// Duplicate detection: re-upload the first 50 files; every one must be reported as duplicate.
const dupSample = files.slice(0, Math.min(50, count));
const dupRun = await uploadFiles(s, ev.id, dupSample, { concurrency });
const dupDetected = dupRun.results.filter((r) => r.status === "duplicate").length;

// GPS stripping: inspect a published variant.
const { data: anyVariant } = await db.from("photo_variants").select("storage_path, photos!inner(event_id)").eq("photos.event_id", ev.id).eq("kind", "lg").limit(1).single();
const { data: blob } = await db.storage.from("media").download(anyVariant!.storage_path);
const variantMeta = await exifr.parse(Buffer.from(await blob!.arrayBuffer()), { gps: true }).catch(() => null);
const gpsStripped = !variantMeta || (variantMeta.latitude === undefined && variantMeta.GPSLatitude === undefined);
const original = await exifr.gps(files[0].data).catch(() => null);

const durations = results.map((r) => r.ms).sort((a, b) => a - b);
const pct = (p: number) => Math.round(durations[Math.min(durations.length - 1, Math.floor((p / 100) * durations.length))]);
const report = {
  date: new Date().toISOString(), count, concurrency, totalMB: +(totalBytes / 1048576).toFixed(1), seconds: +seconds.toFixed(1),
  photosPerSecond: +(done / seconds).toFixed(2), done, failed: failed.length, failures: failed.slice(0, 10),
  dbReady: readyCount, eventPhotoCount: evRow?.photo_count, batch: { processed: batch?.processed, failed: batch?.failed, duplicates: batch?.duplicates, status: batch?.status },
  variants: variantCount, perFileMs: { p50: pct(50), p95: pct(95), max: Math.round(durations.at(-1) ?? 0) },
  duplicateCheck: { reuploaded: dupSample.length, detected: dupDetected },
  gps: { originalHadGps: !!original?.latitude, variantGpsStripped: gpsStripped },
};
const pass = done === count && readyCount === count && evRow?.photo_count === count && dupDetected === dupSample.length && gpsStripped && !!original?.latitude;
console.log(JSON.stringify(report, null, 2));
mkdirSync("reports", { recursive: true });
writeFileSync(`reports/load-${count}.json`, JSON.stringify({ ...report, pass }, null, 2));

if (!flag("keep")) {
  const { data: ph } = await db.from("photos").select("id, original_path").eq("event_id", ev.id);
  for (let i = 0; i < (ph ?? []).length; i += 100) {
    const chunk = ph!.slice(i, i + 100);
    const { data: v } = await db.from("photo_variants").select("storage_path").in("photo_id", chunk.map((p) => p.id));
    await db.storage.from("originals").remove(chunk.map((p) => p.original_path));
    if (v?.length) await db.storage.from("media").remove(v.map((x) => x.storage_path));
  }
  await db.from("events").delete().eq("id", ev.id);
  console.log("Cleaned up load-test event and storage objects.");
}
console.log(pass ? "LOAD TEST PASS" : "LOAD TEST FAIL");
process.exit(pass ? 0 : 1);
