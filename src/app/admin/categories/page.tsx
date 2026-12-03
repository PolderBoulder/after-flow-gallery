import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { PageHeader } from "@/components/ui/primitives";
import { TaxonomyManager } from "@/components/admin/taxonomy-manager";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await requireRole("admin");
  const db = await createUserClient();
  const { data } = await db.from("categories").select("id, name, slug, description, position, event_categories(count)").order("position").order("name");
  const rows = (data ?? []).map((r) => ({ ...r, usage: (r.event_categories as unknown as { count: number }[])[0]?.count ?? 0 }));
  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Taxonomy" title="Categories">Used for filtering on the Events page (e.g. Festival, Concert, Sport).</PageHeader>
      <TaxonomyManager kind="categories" singular="category" rows={rows} />
    </div>
  );
}
