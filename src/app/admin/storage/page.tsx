import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { PageHeader, Section, Stat } from "@/components/ui/primitives";
import { emptyTrash, runMaintenance } from "@/app/admin/actions/privacy";
import { formatBytes } from "@/lib/utils";

export const metadata = { title: "Storage" };

export default async function StoragePage() {
  await requireRole("admin");
  const db = await createUserClient();
  const s = await getSettings();
  const head = { count: "exact" as const, head: true };
  const [{ data: stats }, failed, incomplete, { data: perEvent }] = await Promise.all([
    db.rpc("storage_stats"),
    db.from("photos").select("id", head).eq("status", "failed").is("deleted_at", null),
    db.from("photos").select("id", head).eq("status", "uploading"),
    db.from("events").select("id, title, photo_count").is("deleted_at", null).order("photo_count", { ascending: false }).limit(10),
  ]);
  const st = stats?.[0];
  const originals = Number(st?.originals_bytes ?? 0);
  const variants = Number(st?.variants_bytes ?? 0);
  return (
    <div className="max-w-5xl space-y-8">
      <PageHeader eyebrow="System" title="Storage Management">Measured from the database records of every stored file.</PageHeader>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total" value={formatBytes(originals + variants)} />
        <Stat label="Originals" value={formatBytes(originals)} hint={`${st?.photo_count ?? 0} live photos`} />
        <Stat label="Web variants" value={formatBytes(variants)} hint={`${st?.variant_count ?? 0} files`} />
        <Stat label="In trash" value={st?.trashed_count ?? 0} hint={`Purged after ${s.privacy.trashRetentionDays} days`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Housekeeping" description="Runs daily via the scheduled job; you can also run it now.">
          <ul className="mb-4 list-inside list-disc text-sm text-muted">
            <li>{failed.count ?? 0} photo(s) failed processing — <Link className="text-accent hover:underline" href="/admin/photos?status=failed">review & retry</Link></li>
            <li>{incomplete.count ?? 0} incomplete upload(s) (removed after 24 h)</li>
          </ul>
          <ActionForm action={runMaintenance}><SubmitButton pendingText="Running…">Run cleanup now</SubmitButton></ActionForm>
        </Section>
        <Section title="Trash" description="Permanently deletes every photo in the trash, including original files.">
          <ActionForm action={emptyTrash} confirm="Permanently delete everything in the trash? This cannot be undone.">
            <SubmitButton variant="danger" pendingText="Deleting…">Empty trash now</SubmitButton>
          </ActionForm>
          <p className="mt-3 text-sm"><Link className="text-accent hover:underline" href="/admin/photos?status=trash">Open trash</Link> to restore individual photos.</p>
        </Section>
      </div>
      <Section title="Largest events">
        <ul className="divide-y divide-line text-sm">{(perEvent ?? []).map((e) => (
          <li key={e.id} className="flex justify-between py-2"><Link className="hover:text-accent" href={`/admin/events/${e.id}`}>{e.title}</Link><span className="tabular-nums text-muted">{e.photo_count} photos</span></li>
        ))}</ul>
      </Section>
    </div>
  );
}
