import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole, isStaff } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { signPaths } from "@/lib/media";
import { Badge, PageHeader, Section, statusTone } from "@/components/ui/primitives";
import { PhotoEditor } from "@/components/admin/photo-editor";
import { formatBytes, isUuid } from "@/lib/utils";

export const metadata = { title: "Photo" };

export default async function PhotoDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("photographer");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const db = await createUserClient();
  const [{ data: p }, { data: photographers }] = await Promise.all([
    db.from("photos").select(`*, events!photos_event_id_fkey(id, title, slug), photo_variants(kind, format, width, height, bytes, storage_path),
      processing_jobs(status, attempts, last_error, finished_at), album_photos(albums(id, title)), photo_tags(tags(name))`).eq("id", id).maybeSingle(),
    db.from("photographers").select("id, name").order("name"),
  ]);
  if (!p) notFound();
  const md = p.photo_variants.find((v) => v.kind === "md" && v.format === "webp") ?? p.photo_variants[0];
  const signed = md ? await signPaths([md.storage_path], 3600) : new Map<string, string>();
  const ev = p.events as unknown as { id: string; title: string; slug: string };
  const job = Array.isArray(p.processing_jobs) ? p.processing_jobs[0] : p.processing_jobs;
  const exif = (p.exif ?? {}) as Record<string, string | number>;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={ev.title} title={p.title || p.original_filename || "Photo"}>
        <span className="inline-flex flex-wrap gap-2">
          <Badge tone={statusTone(p.status)}>{p.status}</Badge>
          {p.status === "ready" && <Badge tone={p.is_published ? "green" : "amber"}>{p.is_published ? "published" : "unpublished"}</Badge>}
          {p.deleted_at && <Badge tone="red">in trash</Badge>}
          <Link href={`/admin/photos?event=${ev.id}`} className="text-accent hover:underline">Back to event photos</Link>
        </span>
      </PageHeader>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="grid min-h-64 place-items-center border border-line bg-surface">
            {md && signed.get(md.storage_path) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={signed.get(md.storage_path)} alt={p.alt_text} className="max-h-[70vh] w-auto" />
            ) : <p className="p-10 text-sm text-muted">No preview — {p.status === "failed" ? "processing failed" : "not processed yet"}.</p>}
          </div>
          {p.status === "ready" && p.is_published && !p.deleted_at && (
            <p className="text-sm"><Link className="text-accent hover:underline" target="_blank" href={`/events/${ev.slug}/photos/${p.id}`}>Open public photo page →</Link></p>
          )}
        </div>
        <div className="space-y-6">
          <Section title="Details">
            <PhotoEditor
              canFeature={isStaff(user)}
              photographers={photographers ?? []}
              initial={{
                id: p.id, title: p.title, caption: p.caption, alt_text: p.alt_text, photographer_id: p.photographer_id ?? "",
                is_published: p.is_published, is_featured: p.is_featured, status: p.status,
                tags: (p.photo_tags ?? []).map((t) => (t.tags as unknown as { name: string } | null)?.name).filter(Boolean).join(", "),
              }}
            />
          </Section>
          <Section title="File & processing">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted">Original</dt><dd className="break-all">{p.original_filename} · {formatBytes(p.file_size)} · {p.mime_type}</dd>
              <dt className="text-muted">Dimensions</dt><dd>{p.width && p.height ? `${p.width} × ${p.height}` : "—"}</dd>
              <dt className="text-muted">Taken</dt><dd>{p.taken_at ? new Date(p.taken_at).toLocaleString("en-GB") : "—"}</dd>
              <dt className="text-muted">Uploaded</dt><dd>{new Date(p.created_at).toLocaleString("en-GB")}</dd>
              <dt className="text-muted">SHA-256</dt><dd className="break-all font-mono text-[11px]">{p.content_hash}</dd>
              {Object.entries(exif).map(([k, v]) => (<Fragment key={k}><dt className="text-muted capitalize">{k}</dt><dd>{String(v)}</dd></Fragment>))}
              <dt className="text-muted">Albums</dt><dd>{(p.album_photos ?? []).map((a) => (a.albums as unknown as { title: string } | null)?.title).filter(Boolean).join(", ") || "—"}</dd>
              <dt className="text-muted">Processing</dt><dd>{job ? `${job.status} · ${job.attempts} attempt(s)` : "—"}{job?.last_error && <span className="block text-red-300">{job.last_error}</span>}</dd>
            </dl>
            <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-muted">Generated variants (metadata stripped)</h3>
            <ul className="space-y-1 text-xs text-muted">
              {p.photo_variants.map((v) => <li key={v.storage_path}>{v.kind} · {v.format} · {v.width}×{v.height} · {formatBytes(v.bytes)}</li>)}
              {!p.photo_variants.length && <li>None yet</li>}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
