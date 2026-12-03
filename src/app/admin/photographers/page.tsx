import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { PageHeader } from "@/components/ui/primitives";
import { TaxonomyManager } from "@/components/admin/taxonomy-manager";

export const metadata = { title: "Photographers" };

export default async function PhotographersPage() {
  await requireRole("admin");
  const db = await createUserClient();
  const { data } = await db.from("photographers").select("id, name, slug, bio, website, instagram, event_photographers(count)").order("name");
  const rows = (data ?? []).map((r) => ({ ...r, usage: (r.event_photographers as unknown as { count: number }[])[0]?.count ?? 0 }));
  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="People" title="Photographers">Credits shown on galleries and in the photo viewer. To let a photographer upload, invite them as a user and grant access on the event.</PageHeader>
      <TaxonomyManager kind="photographers" singular="photographer" rows={rows} />
    </div>
  );
}
