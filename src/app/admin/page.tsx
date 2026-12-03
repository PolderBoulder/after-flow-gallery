import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { requireRole, isStaff } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { Badge, EmptyState, LinkButton, PageHeader, Section, Stat, statusTone } from "@/components/ui/primitives";
import { formatBytes } from "@/lib/utils";

export const metadata = { title: "Overview" };

export default async function AdminOverview() {
  const user = await requireRole("photographer");
  const db = await createUserClient();
  const staff = isStaff(user);
  const head = { count: "exact" as const, head: true };

  const [events, albums, photos, published, drafts, failed, recent, audit, storage, summary, popular, batches] = await Promise.all([
    db.from("events").select("id", head).is("deleted_at", null),
    db.from("albums").select("id", head).is("deleted_at", null),
    db.from("photos").select("id", head).is("deleted_at", null).eq("status", "ready"),
    db.from("photos").select("id", head).is("deleted_at", null).eq("status", "ready").eq("is_published", true),
    db.from("photos").select("id", head).is("deleted_at", null).eq("status", "ready").eq("is_published", false),
    db.from("photos").select("id", head).is("deleted_at", null).eq("status", "failed"),
    db.from("photos").select("id, original_filename, created_at, status, events!photos_event_id_fkey(title)").is("deleted_at", null).order("created_at", { ascending: false }).limit(8),
    staff ? db.from("audit_logs").select("id, actor_email, action, entity_type, created_at").order("created_at", { ascending: false }).limit(10) : Promise.resolve({ data: [] }),
    staff ? db.rpc("storage_stats") : Promise.resolve({ data: null }),
    staff ? db.rpc("analytics_summary", { p_days: 30 }) : Promise.resolve({ data: [] }),
    staff ? db.rpc("popular_events", { p_days: 30, p_limit: 5 }) : Promise.resolve({ data: [] }),
    db.from("upload_batches").select("id, total_files, processed, failed, duplicates, status, created_at, events(title)").order("created_at", { ascending: false }).limit(5),
  ]);

  const st = Array.isArray(storage.data) ? storage.data[0] : null;
  const sum = new Map((summary.data ?? []).map((r: { kind: string; total: number }) => [r.kind, Number(r.total)]));
  const views = (sum.get("event_view") ?? 0) + (sum.get("photo_view") ?? 0) + (sum.get("page_view") ?? 0);
  const downloads = (sum.get("download") ?? 0) + (sum.get("zip_download") ?? 0);
  const nothingYet = (events.count ?? 0) === 0;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Overview" title={`Hello, ${user.displayName.split(" ")[0]}.`}
        actions={<>
          {staff && <LinkButton href="/admin/events/new" variant="secondary"><Plus className="size-4" />New event</LinkButton>}
          <LinkButton href="/admin/upload" variant="primary"><Upload className="size-4" />Upload photos</LinkButton>
        </>}>
        Create event → Upload photos → Publish → Share.
      </PageHeader>

      {nothingYet && staff && (
        <EmptyState title="Let’s create your first event" body="An event holds the photos (and optional albums). Upload, publish, and the gallery appears on the website automatically."
          action={<LinkButton href="/admin/events/new" variant="primary"><Plus className="size-4" />Create event</LinkButton>} />
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Events" value={events.count ?? 0} />
        <Stat label="Albums" value={albums.count ?? 0} />
        <Stat label="Photos" value={photos.count ?? 0} />
        <Stat label="Published" value={published.count ?? 0} />
        <Stat label="Awaiting approval" value={drafts.count ?? 0} hint="Ready but unpublished" />
        <Stat label="Failed uploads" value={failed.count ?? 0} hint={failed.count ? "Retry in Upload Manager / Library" : undefined} />
        {staff && <Stat label="Storage used" value={formatBytes(Number(st?.originals_bytes ?? 0) + Number(st?.variants_bytes ?? 0))} hint="Originals + web variants" />}
        {staff && <Stat label="Views · 30 days" value={views} hint={`${downloads} downloads`} />}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Recent uploads">
          {recent.data?.length ? (
            <ul className="divide-y divide-line text-sm">
              {recent.data.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">{p.original_filename || p.id} <span className="text-muted">· {(p.events as unknown as { title: string } | null)?.title}</span></span>
                  <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No uploads yet.</p>}
        </Section>
        <Section title="Upload batches">
          {batches.data?.length ? (
            <ul className="divide-y divide-line text-sm">
              {batches.data.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">{(b.events as unknown as { title: string } | null)?.title} <span className="text-muted">· {new Date(b.created_at).toLocaleString("en-GB")}</span></span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">{b.processed}/{b.total_files} ok{b.failed ? ` · ${b.failed} failed` : ""}{b.duplicates ? ` · ${b.duplicates} dup` : ""}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No batches yet.</p>}
        </Section>
        {staff && (
          <Section title="Popular events · 30 days" description="Counted without cookies; zero until visitors arrive.">
            {popular.data?.length ? (
              <ul className="divide-y divide-line text-sm">
                {popular.data.map((e: { event_id: string; title: string; views: number; downloads: number }) => (
                  <li key={e.event_id} className="flex justify-between gap-3 py-2">
                    <Link href={`/admin/events/${e.event_id}`} className="truncate hover:text-accent">{e.title}</Link>
                    <span className="tabular-nums text-muted">{e.views} views · {e.downloads} downloads</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No visits recorded yet.</p>}
          </Section>
        )}
        {staff && (
          <Section title="Recent activity">
            {audit.data?.length ? (
              <ul className="divide-y divide-line text-sm">
                {audit.data.map((a: { id: number; actor_email: string; action: string; created_at: string }) => (
                  <li key={a.id} className="flex justify-between gap-3 py-2">
                    <span className="truncate"><span className="font-mono text-xs text-accent">{a.action}</span> <span className="text-muted">· {a.actor_email || "system"}</span></span>
                    <span className="shrink-0 text-xs text-muted">{new Date(a.created_at).toLocaleString("en-GB")}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No activity yet.</p>}
          </Section>
        )}
      </div>
    </div>
  );
}
