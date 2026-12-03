import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { PageHeader } from "@/components/ui/primitives";
import { TaxonomyManager } from "@/components/admin/taxonomy-manager";

export const metadata = { title: "Tags" };

export default async function TagsPage() {
  await requireRole("admin");
  const db = await createUserClient();
  const { data } = await db.from("tags").select("id, name, slug, event_tags(count)").order("name");
  const rows = (data ?? []).map((r) => ({ ...r, usage: (r.event_tags as unknown as { count: number }[])[0]?.count ?? 0 }));
  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Taxonomy" title="Tags">Free-form keywords for events and photos. Tags are also created automatically when you type them on an event.</PageHeader>
      <TaxonomyManager kind="tags" singular="tag" rows={rows} />
    </div>
  );
}
