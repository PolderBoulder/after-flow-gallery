import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { Badge, EmptyState, LinkButton, PageHeader } from "@/components/ui/primitives";

export const metadata = { title: "Albums" };

export default async function AlbumsAdmin() {
  await requireRole("admin");
  const db = await createUserClient();
  const { data: albums } = await db.from("albums")
    .select("id, title, slug, is_published, photo_count, published_photo_count, position, events!inner(id, title, slug, deleted_at)")
    .is("deleted_at", null).is("events.deleted_at", null).order("created_at", { ascending: false }).limit(500);
  return (
    <div>
      <PageHeader eyebrow="Content" title="Albums">Albums are created inside an event. A photo can be in several albums without duplicating files.</PageHeader>
      {!albums?.length ? (
        <EmptyState title="No albums yet" body="Open an event and add albums such as Main Stage, Backstage or Visitors." action={<LinkButton href="/admin/events">Go to events</LinkButton>} />
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="px-4 py-3">Album</th><th className="px-4 py-3">Event</th><th className="px-4 py-3">Visibility</th><th className="px-4 py-3 text-right">Photos</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {albums.map((a) => {
                const ev = a.events as unknown as { id: string; title: string; slug: string };
                return (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-medium">{a.title}<span className="block text-xs text-muted">/events/{ev.slug}/{a.slug}</span></td>
                    <td className="px-4 py-3"><Link className="hover:text-accent" href={`/admin/events/${ev.id}`}>{ev.title}</Link></td>
                    <td className="px-4 py-3">{a.is_published ? <Badge tone="green">visible</Badge> : <Badge>hidden</Badge>}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{a.published_photo_count}<span className="text-muted"> / {a.photo_count}</span></td>
                    <td className="px-4 py-3 text-right"><Link className="text-accent hover:underline" href={`/admin/photos?event=${ev.id}&album=${a.id}`}>Photos →</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
