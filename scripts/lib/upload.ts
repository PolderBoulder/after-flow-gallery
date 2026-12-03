import { createHash } from "node:crypto";
import type { signIn } from "./supabase";

type Session = Awaited<ReturnType<typeof signIn>>;
export type UploadFile = { name: string; data: Buffer };
export type UploadOutcome = { name: string; status: "done" | "duplicate" | "rejected" | "failed"; photoId?: string; error?: string; ms: number };

/**
 * Same protocol the admin Upload Manager uses: open batch → prepare (hash + dedupe) → upload original straight
 * to Storage with the user's JWT → /complete (server processing). Storage upload here uses the standard endpoint
 * instead of TUS because CLI files are small; storage RLS policies are identical.
 */
export async function uploadFiles(s: Session, eventId: string, files: UploadFile[], opts: { albumId?: string | null; concurrency?: number; onProgress?: (done: number) => void } = {}) {
  const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
  const { status, data } = await s.api<{ batchId: string; error?: string }>("/api/uploads/batch", { eventId, albumId: opts.albumId ?? null, total: files.length });
  if (status !== 200) throw new Error(`batch failed: ${status} ${JSON.stringify(data)}`);
  const batchId = data.batchId;
  const results: UploadOutcome[] = [];
  let next = 0;
  let completed = 0;

  async function worker() {
    while (next < files.length) {
      const f = files[next++];
      const t0 = performance.now();
      const out: UploadOutcome = { name: f.name, status: "failed", ms: 0 };
      try {
        const prep = await s.api<{ items: { status: string; photoId: string; path: string; contentType: string; reason?: string }[]; error?: string }>(
          "/api/uploads/prepare",
          { eventId, albumId: opts.albumId ?? null, batchId, files: [{ clientId: "0", name: f.name, size: f.data.length, type: "image/jpeg", hash: sha(f.data) }] },
        );
        if (prep.status !== 200) throw new Error(`prepare ${prep.status} ${JSON.stringify(prep.data)}`);
        const item = prep.data.items[0];
        out.photoId = item.photoId;
        if (item.status === "duplicate") out.status = "duplicate";
        else if (item.status === "rejected") { out.status = "rejected"; out.error = item.reason; }
        else {
          const up = await s.supabase.storage.from("originals").upload(item.path, f.data, { contentType: item.contentType, upsert: true });
          if (up.error) throw new Error(`storage: ${up.error.message}`);
          const done = await s.api<{ ok: boolean; error?: string }>("/api/uploads/complete", { photoId: item.photoId });
          if (done.status !== 200) throw new Error(`complete ${done.status} ${JSON.stringify(done.data)}`);
          out.status = "done";
        }
      } catch (e) {
        out.error = e instanceof Error ? e.message : String(e);
      }
      out.ms = performance.now() - t0;
      results.push(out);
      opts.onProgress?.(++completed);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, opts.concurrency ?? 3) }, worker));
  return { batchId, results };
}
