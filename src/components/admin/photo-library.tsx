"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, GripVertical, Square, Star, AlertTriangle, Loader2, ArrowUpDown } from "lucide-react";
import { bulkPhotoAction, saveOrder } from "@/app/admin/actions/photos";
import { Button, LinkButton, Select } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export type LibraryPhoto = {
  id: string; eventId: string; eventTitle: string; filename: string; status: string; published: boolean; featured: boolean;
  deleted: boolean; thumb: string; width: number | null; height: number | null; takenAt: string | null; createdAt: string; error: string | null;
};

type Props = {
  photos: LibraryPhoto[]; isStaff: boolean; trash: boolean; eventId: string | null; albumId: string | null; reorder: boolean;
  events: { id: string; title: string }[]; albums: { id: string; title: string }[]; photographers: { id: string; name: string }[];
  reorderHref: string | null;
};

export function PhotoLibrary({ photos, isStaff, trash, eventId, albumId, reorder, events, albums, photographers, reorderHref }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [order, setOrder] = useState<string[]>(() => photos.map((p) => p.id));
  const [dragId, setDragId] = useState<string | null>(null);
  const [target, setTarget] = useState({ event: "", album: "", photographer: "" });
  const byId = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const [lastClicked, setLastClicked] = useState<number | null>(null);

  const ids = [...selected];
  const toggle = (id: string, index: number, shift: boolean) => {
    const next = new Set(selected);
    if (shift && lastClicked !== null) {
      const [a, b] = [Math.min(lastClicked, index), Math.max(lastClicked, index)];
      for (let i = a; i <= b; i++) next.add(photos[i].id);
    } else if (next.has(id)) next.delete(id);
    else next.add(id);
    setLastClicked(index);
    setSelected(next);
  };

  function run(action: Parameters<typeof bulkPhotoAction>[0]["action"], extra: Record<string, string> = {}, confirmText?: string) {
    if (!ids.length) return;
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      const r = await bulkPhotoAction({ ids, action, ...extra });
      setMessage({ ok: r.ok, text: r.message });
      if (r.ok) { setSelected(new Set()); router.refresh(); }
    });
  }

  function onDrop(overId: string) {
    if (!dragId || dragId === overId) return;
    const next = order.filter((x) => x !== dragId);
    next.splice(next.indexOf(overId), 0, dragId);
    setOrder(next);
    setDragId(null);
  }

  if (!photos.length) {
    return <div className="border border-dashed border-line px-6 py-16 text-center text-muted">No photos here yet.{" "}
      {eventId && <Link className="text-accent hover:underline" href={`/admin/upload?event=${eventId}${albumId ? `&album=${albumId}` : ""}`}>Upload photos →</Link>}</div>;
  }

  const list = reorder ? order.map((id) => byId.get(id)!).filter(Boolean) : photos;

  return (
    <div>
      <div className="sticky top-14 z-20 mb-4 flex flex-wrap items-center gap-2 border border-line bg-bg/95 p-3 backdrop-blur lg:top-0" data-testid="bulk-bar">
        {!reorder && (
          <>
            <Button variant="ghost" onClick={() => setSelected(selected.size === photos.length ? new Set() : new Set(photos.map((p) => p.id)))}>
              {selected.size === photos.length ? <CheckSquare className="size-4" /> : <Square className="size-4" />}
              {selected.size ? `${selected.size} selected` : "Select all"}
            </Button>
            {selected.size > 0 && !trash && (
              <>
                <Button onClick={() => run("publish")} disabled={pending} data-testid="bulk-publish">Publish</Button>
                <Button onClick={() => run("unpublish")} disabled={pending}>Unpublish</Button>
                {photos.some((p) => selected.has(p.id) && p.status === "failed") && <Button onClick={() => run("retry")} disabled={pending}>Retry processing</Button>}
                {isStaff && (
                  <>
                    <Button onClick={() => run("feature")} disabled={pending}><Star className="size-4" />Feature</Button>
                    <Button onClick={() => run("unfeature")} disabled={pending}>Unfeature</Button>
                    {selected.size === 1 && <Button onClick={() => run("set_cover")} disabled={pending}>Set as event cover</Button>}
                    {albumId && selected.size === 1 && <Button onClick={() => run("set_album_cover", { albumId })} disabled={pending}>Set as album cover</Button>}
                    {albumId && <Button onClick={() => run("remove_from_album", { albumId })} disabled={pending}>Remove from album</Button>}
                    <Button variant="danger" onClick={() => run("trash", {}, `Move ${selected.size} photo(s) to the trash? They disappear from the website immediately and can be restored until the retention period ends.`)} disabled={pending} data-testid="bulk-trash">Delete</Button>
                  </>
                )}
              </>
            )}
            {selected.size > 0 && trash && isStaff && (
              <>
                <Button onClick={() => run("restore")} disabled={pending}>Restore</Button>
                <Button variant="danger" onClick={() => run("purge", {}, `Permanently delete ${selected.size} photo(s) and their files? This cannot be undone.`)} disabled={pending}>Delete permanently</Button>
              </>
            )}
          </>
        )}
        <span className="flex-1" />
        {pending && <Loader2 className="size-4 animate-spin text-accent" aria-label="Working" />}
        {message && <span role="status" className={cn("text-sm", message.ok ? "text-emerald-300" : "text-red-300")}>{message.text}</span>}
        {reorderHref && !trash && isStaff && (
          reorder ? (
            <>
              <Button variant="primary" disabled={pending} onClick={() => start(async () => {
                const r = await saveOrder({ eventId: eventId!, albumId, ids: order });
                setMessage({ ok: r.ok, text: r.message });
                if (r.ok) router.push(reorderHref);
              })}>Save order</Button>
              <LinkButton href={reorderHref} variant="ghost">Cancel</LinkButton>
            </>
          ) : <LinkButton href={reorderHref} variant="ghost"><ArrowUpDown className="size-4" />Reorder</LinkButton>
        )}
      </div>

      {selected.size > 0 && isStaff && !trash && !reorder && (
        <div className="mb-4 grid gap-2 border border-line p-3 sm:grid-cols-3">
          <div className="flex gap-2">
            <Select aria-label="Move to event" value={target.event} onChange={(e) => setTarget({ ...target, event: e.target.value })}>
              <option value="">Move to event…</option>
              {events.filter((e) => e.id !== eventId).map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
            </Select>
            <Button disabled={!target.event || pending} onClick={() => run("move", { eventId: target.event }, "Move the selected photos? They are removed from their current albums.")}>Move</Button>
          </div>
          {albums.length > 0 && (
            <div className="flex gap-2">
              <Select aria-label="Add to album" value={target.album} onChange={(e) => setTarget({ ...target, album: e.target.value })}>
                <option value="">Add to album…</option>
                {albums.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
              </Select>
              <Button disabled={!target.album || pending} onClick={() => run("add_to_album", { albumId: target.album })}>Add</Button>
            </div>
          )}
          <div className="flex gap-2">
            <Select aria-label="Photographer credit" value={target.photographer} onChange={(e) => setTarget({ ...target, photographer: e.target.value })}>
              <option value="">Set photographer…</option>
              <option value="none">— No credit —</option>
              {photographers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            <Button disabled={!target.photographer || pending} onClick={() => run("set_photographer", { photographerId: target.photographer === "none" ? "" : target.photographer })}>Apply</Button>
          </div>
        </div>
      )}

      {reorder && <p className="mb-3 text-sm text-muted">Drag photos to change their order in the {albumId ? "album" : "event gallery"}, then Save order.</p>}

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8" data-testid="library-grid">
        {list.map((p, index) => {
          const isSel = selected.has(p.id);
          return (
            <li
              key={p.id}
              draggable={reorder}
              onDragStart={() => setDragId(p.id)}
              onDragOver={(e) => reorder && e.preventDefault()}
              onDrop={() => onDrop(p.id)}
              className={cn("group relative border bg-surface", isSel ? "border-accent" : "border-line", dragId === p.id && "opacity-40")}
              data-photo-id={p.id}
            >
              <button
                type="button"
                onClick={(e) => !reorder && toggle(p.id, index, e.shiftKey)}
                className="block aspect-square w-full overflow-hidden"
                aria-pressed={isSel}
                aria-label={`${isSel ? "Deselect" : "Select"} ${p.filename}`}
              >
                {p.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.thumb} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center text-xs text-muted">
                    {p.status === "failed" ? <AlertTriangle className="size-6 text-red-400" /> : <Loader2 className="size-5 animate-spin" />}
                  </span>
                )}
              </button>
              {reorder && <GripVertical className="absolute left-1 top-1 size-5 text-fg drop-shadow" aria-hidden />}
              {!reorder && (
                <span className={cn("absolute left-1.5 top-1.5 grid size-5 place-items-center border text-[10px]", isSel ? "border-accent bg-accent text-[#101010]" : "border-fg/60 bg-bg/60 opacity-0 group-hover:opacity-100")}>{isSel ? "✓" : ""}</span>
              )}
              <div className="absolute right-1.5 top-1.5 flex gap-1">
                {p.featured && <Star className="size-4 fill-accent text-accent" aria-label="Featured" />}
              </div>
              <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px]">
                <Link href={`/admin/photos/${p.id}`} className="min-w-0 truncate text-muted hover:text-fg" title={p.error ?? p.filename}>{p.filename || p.id.slice(0, 8)}</Link>
                <span className={cn("shrink-0 font-semibold uppercase",
                  p.deleted ? "text-red-300" : p.status !== "ready" ? (p.status === "failed" ? "text-red-300" : "text-amber-300") : p.published ? "text-emerald-300" : "text-amber-300")}>
                  {p.deleted ? "trash" : p.status !== "ready" ? p.status : p.published ? "live" : "draft"}
                </span>
              </div>
              {!eventId && <p className="truncate px-2 pb-1.5 text-[10px] text-muted">{p.eventTitle}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
