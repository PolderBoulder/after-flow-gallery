import Link from "next/link";
import { requireRole, isStaff } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { signPaths } from "@/lib/media";
import { PageHeader } from "@/components/ui/primitives";
import { PhotoLibrary, type LibraryPhoto } from "@/components/admin/photo-library";
import { clampInt, isUuid } from "@/lib/utils";

export const metadata = { title: "Photo Library" };
const PAGE = 96;

type SP = { event?: string; album?: string; photographer?: string; status?: string; q?: string; from?: string; to?: string; page?: string; reorder?: string };

export default async function PhotosPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireRole("photographer");
  const sp = await searchParams;
  const db = await createUserClient();
  const page = clampInt(sp.page, 1, 10000, 1);
  const eventId = isUuid(sp.event) ? sp.event : null;
  const albumId = isUuid(sp.album) ? sp.album : null;
  const reorder = sp.reorder === "1" && !!eventId && isStaff(user);
  const status = sp.status ?? "";

  const select = "id, event_id, original_filename, status, is_published, is_featured, width, height, taken_at, created_at, deleted_at, position, photographer_id, caption, events!photos_event_id_fkey(title), photo_variants(kind, format, storage_path), processing_jobs(last_error)";
  let q = albumId
    ? db.from("photos").select(`${select}, album_photos!inner(album_id, position)`, { count: "exact" }).eq("album_photos.album_id", albumId)
    : db.from("photos").select(select, { count: "exact" });
  if (eventId) q = q.eq("event_id", eventId);
  if (isUuid(sp.photographer)) q = q.eq("photographer_id", sp.photographer);
  if (status === "trash") q = q.not("deleted_at", "is", null);
  else {
    q = q.is("deleted_at", null);
    if (status === "published") q = q.eq("status", "ready").eq("is_published", true);
    else if (status === "unpublished") q = q.eq("status", "ready").eq("is_published", false);
    else if (status === "featured") q = q.eq("is_featured", true);
    else if (["failed", "processing", "uploading"].includes(status)) q = q.eq("status", status as "failed");
  }
  if (sp.q) q = q.or(`original_filename.ilike.%${sp.q.replace(/[%_,()]/g, "")}%,caption.ilike.%${sp.q.replace(/[%_,()]/g, "")}%`);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("created_at", sp.from);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("created_at", `${sp.to}T23:59:59`);

  if (reorder) {
    q = albumId
      ? q.order("position", { referencedTable: "album_photos" })
      : q.order("position").order("taken_at", { nullsFirst: false }).order("created_at").order("id");
    q = q.limit(2000);
  } else {
    q = eventId ? q.order("position").order("taken_at", { nullsFirst: false }).order("created_at").order("id") : q.order("created_at", { ascending: false }).order("id");
    q = q.range((page - 1) * PAGE, page * PAGE - 1);
  }

  const [{ data: rows, count }, { data: events }, { data: photographers }, { data: albums }] = await Promise.all([
    q,
    db.from("events").select("id, title").is("deleted_at", null).order("event_date", { ascending: false, nullsFirst: true }).limit(500),
    db.from("photographers").select("id, name").order("name"),
    eventId ? db.from("albums").select("id, title").eq("event_id", eventId).is("deleted_at", null).order("position") : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);

  let sortedRows = rows ?? [];
  if (reorder && albumId) {
    sortedRows = [...sortedRows].sort((a, b) => ((a as unknown as { album_photos: { position: number }[] }).album_photos[0]?.position ?? 0) - ((b as unknown as { album_photos: { position: number }[] }).album_photos[0]?.position ?? 0));
  }
  const thumbs = sortedRows.map((r) => r.photo_variants.find((v) => v.kind === "thumb" && v.format === "webp")?.storage_path).filter((x): x is string => !!x);
  const signed = await signPaths(thumbs, 3600);
  const photos: LibraryPhoto[] = sortedRows.map((r) => {
    const t = r.photo_variants.find((v) => v.kind === "thumb" && v.format === "webp")?.storage_path;
    const job = Array.isArray(r.processing_jobs) ? r.processing_jobs[0] : r.processing_jobs;
    return {
      id: r.id, eventId: r.event_id, eventTitle: (r.events as unknown as { title: string } | null)?.title ?? "",
      filename: r.original_filename, status: r.status, published: r.is_published, featured: r.is_featured,
      deleted: !!r.deleted_at, thumb: t ? signed.get(t) ?? "" : "", width: r.width, height: r.height,
      takenAt: r.taken_at, createdAt: r.created_at, error: job?.last_error ?? null,
    };
  });

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) p.set(k, String(v));
    return `/admin/photos?${p}`;
  };

  return (
    <div>
      <PageHeader eyebrow="Content" title="Photo Library">{total.toLocaleString("en-GB")} photo(s) match.</PageHeader>
      <form className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8" data-testid="library-filters">
        <input name="q" defaultValue={sp.q} placeholder="Filename or caption…" className="h-10 border border-line bg-bg px-3 text-sm xl:col-span-2" />
        <select name="event" defaultValue={sp.event ?? ""} className="h-10 border border-line bg-bg px-2 text-sm">
          <option value="">All events</option>
          {(events ?? []).map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
        {eventId ? (
          <select name="album" defaultValue={sp.album ?? ""} className="h-10 border border-line bg-bg px-2 text-sm">
            <option value="">All albums</option>
            {(albums ?? []).map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          </select>
        ) : <span className="hidden xl:block" />}
        <select name="photographer" defaultValue={sp.photographer ?? ""} className="h-10 border border-line bg-bg px-2 text-sm">
          <option value="">All photographers</option>
          {(photographers ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select name="status" defaultValue={status} className="h-10 border border-line bg-bg px-2 text-sm">
          <option value="">Any status</option><option value="published">Published</option><option value="unpublished">Awaiting approval / unpublished</option>
          <option value="featured">Featured</option><option value="failed">Failed</option><option value="processing">Processing</option>
          <option value="uploading">Uploading (incomplete)</option><option value="trash">Trash</option>
        </select>
        <input type="date" name="from" defaultValue={sp.from} aria-label="Uploaded from" className="h-10 border border-line bg-bg px-2 text-sm" />
        <div className="flex gap-2">
          <input type="date" name="to" defaultValue={sp.to} aria-label="Uploaded until" className="h-10 min-w-0 flex-1 border border-line bg-bg px-2 text-sm" />
          <button className="h-10 border border-line px-4 text-sm hover:border-fg/40">Filter</button>
        </div>
      </form>

      <PhotoLibrary
        photos={photos}
        isStaff={isStaff(user)}
        trash={status === "trash"}
        eventId={eventId}
        albumId={albumId}
        reorder={reorder}
        events={events ?? []}
        albums={albums ?? []}
        photographers={photographers ?? []}
        reorderHref={eventId ? (reorder ? qs({ reorder: undefined }) : qs({ reorder: "1", page: undefined })) : null}
      />

      {!reorder && pages > 1 && (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pagination">
          {page > 1 ? <Link className="text-accent hover:underline" href={qs({ page: String(page - 1) })}>← Previous</Link> : <span />}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages ? <Link className="text-accent hover:underline" href={qs({ page: String(page + 1) })}>Next →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
