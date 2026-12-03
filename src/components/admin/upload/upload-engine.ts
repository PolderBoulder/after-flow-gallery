"use client";
import * as tus from "tus-js-client";
import { getBrowserClient } from "@/lib/supabase/browser";
import { publicEnv } from "@/lib/env";
import { resolveMime } from "@/lib/images/formats";

export type ItemStatus =
  | "queued" | "hashing" | "preparing" | "uploading" | "processing"
  | "done" | "duplicate" | "rejected" | "failed" | "cancelled";

export type UploadItem = {
  id: string;
  file: File;
  name: string;
  size: number;
  status: ItemStatus;
  progress: number; // 0..1 of upload bytes
  error?: string;
  failedStage?: "prepare" | "upload" | "process";
  photoId?: string;
  path?: string;
  contentType?: string;
  hash?: string;
  note?: string;
  attempts: number;
};

export type EngineConfig = {
  eventId: string;
  albumId: string | null;
  photographerId: string | null;
  concurrency: number;
  maxFileBytes: number;
};

type Listener = () => void;

const CHUNK = 6 * 1024 * 1024; // Supabase resumable uploads require 6 MB chunks

async function sha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function postJson<T>(url: string, body: unknown, tries = 3): Promise<{ status: number; data: T }> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as T;
      if (res.status >= 500 && i < tries - 1) throw new Error(`Server error ${res.status}`);
      return { status: res.status, data };
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 800 * 2 ** i));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Network error");
}

/**
 * Upload queue: hash → prepare (server reserves a slot, detects duplicates) → resumable TUS
 * upload straight to Supabase Storage → complete (server processes) — with N workers.
 * Items live outside React state; the UI subscribes and re-renders at most once per frame.
 */
export class UploadEngine {
  items = new Map<string, UploadItem>();
  order: string[] = [];
  batchId: string | null = null;
  running = false;
  private config: EngineConfig;
  private listeners = new Set<Listener>();
  private active = new Map<string, { upload: tus.Upload; reject: (e: Error) => void }>();
  private scheduled = false;
  private workers = 0;

  constructor(config: EngineConfig) {
    this.config = config;
  }

  setConfig(c: Partial<EngineConfig>) {
    this.config = { ...this.config, ...c };
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.listeners.forEach((l) => l());
    });
  }

  private update(id: string, patch: Partial<UploadItem>) {
    const it = this.items.get(id);
    if (!it) return;
    Object.assign(it, patch);
    this.emit();
  }

  add(files: File[]) {
    for (const file of files) {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const mime = resolveMime(file.name, file.type);
      const item: UploadItem = { id, file, name: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name, size: file.size, status: "queued", progress: 0, attempts: 0 };
      if (!mime) Object.assign(item, { status: "rejected", error: "Unsupported file type" });
      else if (file.size > this.config.maxFileBytes) Object.assign(item, { status: "rejected", error: `Larger than ${Math.round(this.config.maxFileBytes / 1048576)} MB` });
      else if (file.size === 0) Object.assign(item, { status: "rejected", error: "Empty file" });
      this.items.set(id, item);
      this.order.push(id);
    }
    this.emit();
  }

  stats() {
    let total = 0, done = 0, dup = 0, failed = 0, rejected = 0, active = 0, queued = 0, cancelled = 0;
    let bytesTotal = 0, bytesDone = 0;
    for (const it of this.items.values()) {
      total++;
      if (it.status === "rejected") { rejected++; continue; }
      if (it.status === "cancelled") { cancelled++; continue; }
      bytesTotal += it.size;
      if (it.status === "done") { done++; bytesDone += it.size; }
      else if (it.status === "duplicate") { dup++; bytesDone += it.size; }
      else if (it.status === "failed") failed++;
      else if (it.status === "queued") queued++;
      else { active++; bytesDone += it.size * (it.status === "processing" ? 1 : it.progress); }
    }
    return { total, done, dup, failed, rejected, active, queued, cancelled, bytesTotal, bytesDone };
  }

  async start() {
    if (this.running) return;
    const pending = this.order.filter((id) => this.items.get(id)?.status === "queued");
    if (!pending.length) return;
    this.running = true;
    this.emit();
    try {
      if (!this.batchId) {
        const { status, data } = await postJson<{ batchId?: string; error?: string }>("/api/uploads/batch", {
          eventId: this.config.eventId, albumId: this.config.albumId, total: pending.length,
        });
        if (status !== 200 || !data.batchId) throw new Error(data.error ?? "Could not start upload batch");
        this.batchId = data.batchId;
      }
    } catch (e) {
      this.running = false;
      for (const id of pending) this.update(id, { status: "failed", failedStage: "prepare", error: e instanceof Error ? e.message : "Could not start" });
      return;
    }
    const n = Math.max(1, Math.min(8, this.config.concurrency));
    const runners = Array.from({ length: n }, () => this.worker());
    await Promise.all(runners);
    this.running = false;
    this.emit();
  }

  private next(): UploadItem | undefined {
    for (const id of this.order) {
      const it = this.items.get(id);
      if (it?.status === "queued") return it;
    }
  }

  private async worker() {
    this.workers++;
    try {
      for (let it = this.next(); it; it = this.next()) {
        await this.run(it);
      }
    } finally {
      this.workers--;
    }
  }

  private async run(it: UploadItem) {
    it.attempts++;
    try {
      // 1. hash (skipped on retry)
      if (!it.hash) {
        this.update(it.id, { status: "hashing", error: undefined });
        it.hash = await sha256Hex(it.file);
      }
      if ((it.status as ItemStatus) === "cancelled") return;

      // 2. prepare (skipped if we already hold a reserved slot)
      if (!it.photoId || !it.path) {
        this.update(it.id, { status: "preparing" });
        const { status, data } = await postJson<{ items?: Array<{ clientId: string; status: string; photoId?: string; path?: string; contentType?: string; reason?: string; linked?: boolean }>; error?: string }>(
          "/api/uploads/prepare",
          { eventId: this.config.eventId, albumId: this.config.albumId, photographerId: this.config.photographerId, batchId: this.batchId,
            files: [{ clientId: it.id, name: it.file.name, size: it.size, type: it.file.type, hash: it.hash }] },
        );
        if (status !== 200 || !data.items?.[0]) throw Object.assign(new Error(data.error ?? `Prepare failed (${status})`), { stage: "prepare" });
        const r = data.items[0];
        if (r.status === "duplicate") { this.update(it.id, { status: "duplicate", note: r.linked ? "Already in library — linked to album" : "Already in library", progress: 1 }); return; }
        if (r.status === "rejected") { this.update(it.id, { status: "rejected", error: r.reason }); return; }
        Object.assign(it, { photoId: r.photoId, path: r.path, contentType: r.contentType });
      }
      if ((it.status as ItemStatus) === "cancelled") return;

      // 3. resumable upload, unless an earlier attempt already uploaded the bytes
      if (it.failedStage !== "process") {
        this.update(it.id, { status: "uploading", progress: 0 });
        await this.tusUpload(it);
      }
      if ((it.status as ItemStatus) === "cancelled") return;

      // 4. server-side processing
      this.update(it.id, { status: "processing", progress: 1 });
      const { status, data } = await postJson<{ ok?: boolean; error?: string }>("/api/uploads/complete", { photoId: it.photoId }, 2);
      if (status === 200 && data.ok) { this.update(it.id, { status: "done", failedStage: undefined, error: undefined }); return; }
      throw Object.assign(new Error(data.error ?? `Processing failed (${status})`), { stage: "process" });
    } catch (e) {
      if ((it.status as ItemStatus) === "cancelled") return;
      const stage = (e as { stage?: UploadItem["failedStage"] }).stage ?? (it.status === "uploading" ? "upload" : it.status === "processing" ? "process" : "prepare");
      this.update(it.id, { status: "failed", failedStage: stage, error: e instanceof Error ? e.message : String(e) });
    }
  }

  private async tusUpload(it: UploadItem) {
    const { data } = await getBrowserClient().auth.getSession(); // refreshes the JWT if needed
    const token = data.session?.access_token;
    if (!token) throw Object.assign(new Error("Your session expired — sign in again"), { stage: "upload" });
    await new Promise<void>((resolve, reject) => {
      const upload = new tus.Upload(it.file, {
        endpoint: `${publicEnv.supabaseUrl}/storage/v1/upload/resumable`,
        retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
        headers: { authorization: `Bearer ${token}`, apikey: publicEnv.supabaseKey, "x-upsert": "false" },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        chunkSize: CHUNK,
        metadata: { bucketName: "originals", objectName: it.path!, contentType: it.contentType ?? "application/octet-stream", cacheControl: "3600" },
        onProgress: (sent, total) => this.update(it.id, { progress: total ? sent / total : 0 }),
        onSuccess: () => { this.active.delete(it.id); resolve(); },
        onError: (err) => {
          this.active.delete(it.id);
          const status = (err as tus.DetailedError).originalResponse?.getStatus?.();
          const body = (err as tus.DetailedError).originalResponse?.getBody?.() ?? "";
          // The object already exists: a previous attempt finished uploading — continue to processing.
          if (status === 409 || /already exists|Duplicate/i.test(body)) { resolve(); return; }
          reject(Object.assign(new Error(status === 403 ? "Upload not permitted (403)" : `Upload failed${status ? ` (${status})` : ""}`), { stage: "upload" }));
        },
      });
      this.active.set(it.id, { upload, reject });
      upload.findPreviousUploads().then((prev) => {
        if (prev.length) upload.resumeFromPreviousUpload(prev[0]);
        upload.start();
      }).catch(() => upload.start());
    });
  }

  retry(id?: string) {
    const ids = id ? [id] : this.order.filter((x) => this.items.get(x)?.status === "failed");
    for (const x of ids) {
      const it = this.items.get(x);
      if (it && (it.status === "failed" || it.status === "cancelled")) this.update(x, { status: "queued", error: undefined, progress: it.failedStage === "process" ? 1 : 0 });
    }
    void this.start();
  }

  async cancel(id?: string) {
    const ids = id ? [id] : this.order;
    const reserved: string[] = [];
    for (const x of ids) {
      const it = this.items.get(x);
      if (!it || ["done", "duplicate", "rejected", "cancelled"].includes(it.status)) continue;
      if (it.status === "processing") continue; // let the server finish; it is already safe
      const entry = this.active.get(x);
      this.update(x, { status: "cancelled" });
      if (entry) {
        this.active.delete(x);
        await entry.upload.abort(true).catch(() => undefined);
        entry.reject(new Error("Cancelled")); // release the worker waiting on this upload
      }
      if (it.photoId) reserved.push(it.photoId);
      this.update(x, { status: "cancelled", photoId: undefined, path: undefined, failedStage: undefined });
    }
    if (reserved.length) {
      await fetch("/api/uploads/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ photoIds: reserved }) }).catch(() => undefined);
    }
  }

  clearFinished() {
    this.order = this.order.filter((id) => {
      const s = this.items.get(id)?.status;
      const keep = s && !["done", "duplicate", "rejected", "cancelled"].includes(s);
      if (!keep) this.items.delete(id);
      return keep;
    });
    if (!this.order.length) this.batchId = null;
    this.emit();
  }
}
