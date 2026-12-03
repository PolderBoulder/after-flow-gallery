"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, CircleAlert, CopyCheck, FolderUp, ImagePlus, Loader2, RotateCcw, X, Ban } from "lucide-react";
import { UploadEngine, type UploadItem, type ItemStatus } from "./upload-engine";
import { ACCEPT_ATTR } from "@/lib/images/formats";
import { Button, Field, Select } from "@/components/ui/primitives";
import { cn, formatBytes } from "@/lib/utils";

type EventOption = { id: string; title: string; albums: { id: string; title: string }[] };
type Props = {
  events: EventOption[];
  photographers: { id: string; name: string }[];
  concurrency: number;
  maxFileMb: number;
  defaultEventId?: string;
  defaultAlbumId?: string;
};

const STATUS_LABEL: Record<ItemStatus, string> = {
  queued: "Queued", hashing: "Checking", preparing: "Preparing", uploading: "Uploading", processing: "Processing",
  done: "Done", duplicate: "Duplicate", rejected: "Rejected", failed: "Failed", cancelled: "Cancelled",
};

async function filesFromEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return new Promise((res) => (entry as FileSystemFileEntry).file((f) => res([f]), () => res([])));
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const all: File[] = [];
    // readEntries returns results in pages
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res) => reader.readEntries(res, () => res([])));
      if (!batch.length) break;
      for (const e of batch) all.push(...(await filesFromEntry(e)));
    }
    return all;
  }
  return [];
}

export function UploadManager({ events, photographers, concurrency, maxFileMb, defaultEventId, defaultAlbumId }: Props) {
  const router = useRouter();
  const [eventId, setEventId] = useState(defaultEventId ?? events[0]?.id ?? "");
  const [albumId, setAlbumId] = useState(defaultAlbumId ?? "");
  const [photographerId, setPhotographerId] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "failed" | "done">("all");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  const engine = useMemo(
    () => new UploadEngine({ eventId, albumId: albumId || null, photographerId: photographerId || null, concurrency, maxFileBytes: maxFileMb * 1048576 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => engine.setConfig({ eventId, albumId: albumId || null, photographerId: photographerId || null }), [engine, eventId, albumId, photographerId]);

  // Re-render on engine changes (throttled to animation frames inside the engine).
  const version = useSyncExternalStore(
    (cb) => engine.subscribe(cb),
    () => engineVersion(engine),
    () => 0,
  );
  const stats = engine.stats();
  const locked = engine.running || stats.active > 0 || (engine.batchId !== null && engine.order.length > 0);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (engine.running) { e.preventDefault(); }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [engine]);

  // Refresh server data (history, counts) once a run completes.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !engine.running) router.refresh();
    wasRunning.current = engine.running;
  }, [version, engine.running, router]);

  const event = events.find((e) => e.id === eventId);

  function addFiles(files: File[]) {
    if (!files.length) return;
    engine.add(files.filter((f) => !f.name.startsWith(".")));
    void engine.start();
  }

  async function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (!eventId) return;
    const items = [...e.dataTransfer.items];
    const entries = items.map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
    if (entries.length) {
      const nested = await Promise.all(entries.map(filesFromEntry));
      addFiles(nested.flat());
    } else {
      addFiles([...e.dataTransfer.files]);
    }
  }

  const visible = engine.order
    .map((id) => engine.items.get(id)!)
    .filter((it) => {
      if (filter === "active") return ["queued", "hashing", "preparing", "uploading", "processing"].includes(it.status);
      if (filter === "failed") return it.status === "failed" || it.status === "rejected";
      if (filter === "done") return it.status === "done" || it.status === "duplicate";
      return true;
    });
  const shown = visible.slice(0, 300);
  const pct = stats.bytesTotal ? Math.round((stats.bytesDone / stats.bytesTotal) * 100) : 0;

  if (!events.length) {
    return (
      <div className="border border-dashed border-line p-10 text-center">
        <p className="font-display text-xl font-bold">Create an event first</p>
        <p className="mt-2 text-sm text-muted">Photos are always uploaded into an event (and optionally an album).</p>
        <Link href="/admin/events/new" className="mt-5 inline-block text-accent underline-offset-4 hover:underline">New event →</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Event">
          <Select value={eventId} disabled={locked} onChange={(e) => { setEventId(e.target.value); setAlbumId(""); }} data-testid="upload-event">
            {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </Select>
        </Field>
        <Field label="Album (optional)">
          <Select value={albumId} disabled={locked} onChange={(e) => setAlbumId(e.target.value)} data-testid="upload-album">
            <option value="">— Event gallery only —</option>
            {event?.albums.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          </Select>
        </Field>
        <Field label="Photographer credit (optional)">
          <Select value={photographerId} disabled={locked} onChange={(e) => setPhotographerId(e.target.value)}>
            <option value="">— None —</option>
            {photographers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "relative flex flex-col items-center justify-center gap-4 border-2 border-dashed px-6 py-14 text-center transition-colors",
          dragging ? "border-accent bg-accent/5" : "border-line",
        )}
      >
        <ImagePlus className="size-10 text-accent" aria-hidden />
        <div>
          <p className="font-display text-xl font-bold">Drop photos or folders here</p>
          <p className="mt-1 text-sm text-muted">JPEG, PNG, WebP, AVIF, HEIC · up to {maxFileMb} MB each · batches of 1,000+ supported</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="primary" onClick={() => fileInput.current?.click()}><ImagePlus className="size-4" />Choose photos</Button>
          <Button onClick={() => folderInput.current?.click()}><FolderUp className="size-4" />Choose folder</Button>
        </div>
        <input ref={fileInput} type="file" multiple accept={ACCEPT_ATTR} className="sr-only" data-testid="upload-input"
          onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <input ref={folderInput} type="file" multiple className="sr-only"
          // @ts-expect-error non-standard but widely supported folder picker
          webkitdirectory="" directory=""
          onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </div>

      {stats.total > 0 && (
        <div className="border border-line bg-surface/60" data-testid="upload-panel">
          <div className="space-y-3 border-b border-line p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="font-display text-lg font-bold" aria-live="polite" data-testid="upload-summary">
                {stats.done} uploaded · {stats.dup} duplicate · {stats.failed} failed{stats.rejected ? ` · ${stats.rejected} rejected` : ""} · {stats.total} total
              </p>
              <p className="text-sm tabular-nums text-muted">{formatBytes(stats.bytesDone)} / {formatBytes(stats.bytesTotal)} · {pct}%</p>
            </div>
            <div className="h-1.5 w-full bg-fg/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Overall upload progress">
              <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(["all", "active", "failed", "done"] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={cn("px-3 py-1 text-xs font-semibold uppercase tracking-wider border", filter === f ? "border-accent text-accent" : "border-line text-muted hover:text-fg")}>{f}</button>
              ))}
              <span className="flex-1" />
              {stats.failed > 0 && <Button onClick={() => engine.retry()} data-testid="retry-all"><RotateCcw className="size-4" />Retry failed ({stats.failed})</Button>}
              {(stats.active > 0 || stats.queued > 0) && <Button variant="danger" onClick={() => void engine.cancel()}><Ban className="size-4" />Cancel all</Button>}
              {!engine.running && stats.active === 0 && <Button variant="ghost" onClick={() => engine.clearFinished()}>Clear finished</Button>}
              {!engine.running && stats.done > 0 && event && <Link className="text-sm text-accent underline-offset-4 hover:underline" href={`/admin/photos?event=${event.id}`}>Review photos →</Link>}
            </div>
          </div>
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto" aria-label="Upload queue">
            {shown.map((it) => <Row key={it.id} it={it} engine={engine} />)}
          </ul>
          {visible.length > shown.length && <p className="border-t border-line px-5 py-3 text-xs text-muted">+ {visible.length - shown.length} more files in the queue</p>}
        </div>
      )}
    </div>
  );
}

function Row({ it, engine }: { it: UploadItem; engine: UploadEngine }) {
  const active = ["hashing", "preparing", "uploading", "processing"].includes(it.status);
  return (
    <li className="flex items-center gap-3 px-5 py-2.5 text-sm" data-status={it.status}>
      <span className="w-5 shrink-0">
        {it.status === "done" && <CheckCircle2 className="size-4 text-emerald-400" aria-hidden />}
        {it.status === "duplicate" && <CopyCheck className="size-4 text-sky-300" aria-hidden />}
        {(it.status === "failed" || it.status === "rejected") && <CircleAlert className="size-4 text-red-400" aria-hidden />}
        {active && <Loader2 className="size-4 animate-spin text-accent" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{it.name}</span>
        {(it.error || it.note) && <span className={cn("block truncate text-xs", it.error ? "text-red-300" : "text-muted")}>{it.error ?? it.note}</span>}
        {it.status === "uploading" && (
          <span className="mt-1 block h-1 w-full bg-fg/10"><span className="block h-full bg-accent" style={{ width: `${Math.round(it.progress * 100)}%` }} /></span>
        )}
      </span>
      <span className="hidden w-20 shrink-0 text-right text-xs tabular-nums text-muted sm:block">{formatBytes(it.size)}</span>
      <span className="w-24 shrink-0 text-right text-xs font-semibold uppercase tracking-wider text-muted">
        {STATUS_LABEL[it.status]}{it.status === "uploading" ? ` ${Math.round(it.progress * 100)}%` : ""}
      </span>
      <span className="flex w-16 shrink-0 justify-end gap-1">
        {it.status === "failed" && <button aria-label={`Retry ${it.name}`} onClick={() => engine.retry(it.id)} className="p-1 text-muted hover:text-fg"><RotateCcw className="size-4" /></button>}
        {(it.status === "queued" || it.status === "uploading" || it.status === "hashing" || it.status === "failed") && (
          <button aria-label={`Cancel ${it.name}`} onClick={() => void engine.cancel(it.id)} className="p-1 text-muted hover:text-fg"><X className="size-4" /></button>
        )}
      </span>
    </li>
  );
}

// A cheap snapshot value that changes whenever any item changes.
const versions = new WeakMap<UploadEngine, number>();
function engineVersion(engine: UploadEngine) {
  if (!versions.has(engine)) {
    versions.set(engine, 0);
    engine.subscribe(() => versions.set(engine, (versions.get(engine) ?? 0) + 1));
  }
  return versions.get(engine)!;
}
