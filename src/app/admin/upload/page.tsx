import { requireRole, isStaff } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { Badge, PageHeader, Section, statusTone } from "@/components/ui/primitives";
import { UploadManager } from "@/components/admin/upload/upload-manager";
import { isUuid } from "@/lib/utils";

export const metadata = { title: "Upload Manager" };

export default async function UploadPage({ searchParams }: { searchParams: Promise<{ event?: string; album?: string }> }) {
  const user = await requireRole("photographer");
  const sp = await searchParams;
  const db = await createUserClient();
  const settings = await getSettings();

  let eventsQuery = db.from("events").select("id, title, event_date, albums(id, title, position, deleted_at)").is("deleted_at", null)
    .order("event_date", { ascending: false, nullsFirst: true }).limit(300);
  if (!isStaff(user)) {
    const { data: grants } = await db.from("gallery_access").select("event_id").eq("user_id", user.id).eq("access_level", "photographer");
    eventsQuery = eventsQuery.in("id", (grants ?? []).map((g) => g.event_id));
  }
  const [{ data: events }, { data: photographers }, { data: batches }] = await Promise.all([
    eventsQuery,
    db.from("photographers").select("id, name").order("name"),
    db.from("upload_batches").select("id, total_files, uploaded, processed, failed, duplicates, status, created_at, events(title), profiles(display_name)")
      .order("created_at", { ascending: false }).limit(20),
  ]);

  const options = (events ?? []).map((e) => ({
    id: e.id,
    title: e.title,
    albums: (e.albums ?? []).filter((a) => !a.deleted_at).sort((a, b) => a.position - b.position).map((a) => ({ id: a.id, title: a.title })),
  }));

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Upload Manager" title="Upload photos">
        Files go straight to secure storage, are processed automatically (orientation, thumbnails, web sizes, metadata stripped) and
        appear in the gallery {settings.publishing.mode === "auto" ? "as soon as they are ready (automatic publishing)" : "after you approve them (manual approval)"}.
      </PageHeader>
      <UploadManager
        events={options}
        photographers={photographers ?? []}
        concurrency={settings.uploads.concurrency}
        maxFileMb={settings.uploads.maxFileMb}
        defaultEventId={isUuid(sp.event) ? sp.event : undefined}
        defaultAlbumId={isUuid(sp.album) ? sp.album : undefined}
      />
      <Section title="Upload history">
        {batches?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-muted">
                <tr><th className="py-2">Started</th><th>Event</th><th>By</th><th className="text-right">Files</th><th className="text-right">Processed</th><th className="text-right">Duplicates</th><th className="text-right">Failed</th><th className="text-right">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 text-muted">{new Date(b.created_at).toLocaleString("en-GB")}</td>
                    <td>{(b.events as unknown as { title: string } | null)?.title}</td>
                    <td className="text-muted">{(b.profiles as unknown as { display_name: string } | null)?.display_name}</td>
                    <td className="text-right tabular-nums">{b.total_files}</td>
                    <td className="text-right tabular-nums">{b.processed}</td>
                    <td className="text-right tabular-nums">{b.duplicates}</td>
                    <td className="text-right tabular-nums">{b.failed ? <span className="text-red-300">{b.failed}</span> : 0}</td>
                    <td className="text-right"><Badge tone={statusTone(b.status)}>{b.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-muted">No uploads yet.</p>}
      </Section>
    </div>
  );
}
