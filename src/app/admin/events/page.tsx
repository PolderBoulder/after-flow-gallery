import Link from "next/link";
import { Plus, Lock, Star } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { Badge, EmptyState, LinkButton, PageHeader, statusTone } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Events" };

export default async function EventsAdmin({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; deleted?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const db = await createUserClient();
  let q = db.from("events")
    .select("id, title, slug, event_date, location, status, visibility, is_password_protected, is_featured, photo_count, published_photo_count, updated_at")
    .is("deleted_at", null).order("event_date", { ascending: false, nullsFirst: true });
  if (sp.status && ["draft", "published", "archived"].includes(sp.status)) q = q.eq("status", sp.status as "draft");
  if (sp.q) q = q.ilike("title", `%${sp.q.replace(/[%_]/g, "")}%`);
  const { data: events } = await q.limit(500);

  return (
    <div>
      <PageHeader eyebrow="Content" title="Events" actions={<LinkButton href="/admin/events/new" variant="primary"><Plus className="size-4" />New event</LinkButton>}>
        Every event gets its own public URL, gallery, albums and share link automatically.
      </PageHeader>
      {sp.deleted && <p className="mb-4 text-sm text-emerald-300">Event deleted. Its photos are in the trash (Photo Library → Trash) until the retention period ends.</p>}
      <form className="mb-5 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search events…" className="h-10 min-w-56 flex-1 border border-line bg-bg px-3 text-sm" />
        <select name="status" defaultValue={sp.status ?? ""} className="h-10 border border-line bg-bg px-3 text-sm">
          <option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
        </select>
        <button className="h-10 border border-line px-4 text-sm hover:border-fg/40">Filter</button>
      </form>
      {!events?.length ? (
        <EmptyState title="No events yet" body="Create an event, then upload photos into it." action={<LinkButton href="/admin/events/new" variant="primary">Create event</LinkButton>} />
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="px-4 py-3">Event</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Visibility</th><th className="px-4 py-3 text-right">Photos</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {events.map((e) => (
                <tr key={e.id} className="hover:bg-fg/[0.03]">
                  <td className="px-4 py-3">
                    <Link href={`/admin/events/${e.id}`} className="font-medium hover:text-accent">{e.title}</Link>
                    {e.is_featured && <Star className="ml-2 inline size-3.5 text-accent" aria-label="Featured" />}
                    <span className="block text-xs text-muted">/events/{e.slug}{e.location ? ` · ${e.location}` : ""}</span>
                  </td>
                  <td className="px-4 py-3 text-muted">{formatDate(e.event_date) || "—"}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(e.status)}>{e.status}</Badge></td>
                  <td className="px-4 py-3 text-muted">{e.visibility}{e.is_password_protected && <Lock className="ml-1.5 inline size-3.5" aria-label="Password protected" />}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{e.published_photo_count}<span className="text-muted"> / {e.photo_count}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
