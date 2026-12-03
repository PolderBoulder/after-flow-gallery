import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { signPaths } from "@/lib/media";
import { LinkButton, PageHeader, Section } from "@/components/ui/primitives";
import { HeroPicker } from "@/components/admin/hero-picker";

export const metadata = { title: "Featured Content" };

export default async function FeaturedPage() {
  await requireRole("admin");
  const s = await getSettings();
  const db = await createUserClient();
  const [{ data: featured }, { data: heroRows }, { data: featuredEvents }] = await Promise.all([
    db.from("photos").select("id, original_filename, is_published, events!photos_event_id_fkey(title), photo_variants(kind, format, storage_path)")
      .eq("is_featured", true).eq("status", "ready").is("deleted_at", null).order("updated_at", { ascending: false }).limit(120),
    s.home.heroPhotoIds.length
      ? db.from("photos").select("id, original_filename, is_published, events!photos_event_id_fkey(title), photo_variants(kind, format, storage_path)").in("id", s.home.heroPhotoIds)
      : Promise.resolve({ data: [] }),
    db.from("events").select("id, title").eq("is_featured", true).is("deleted_at", null),
  ]);
  const all = new Map([...(heroRows ?? []), ...(featured ?? [])].map((p) => [p.id, p]));
  const thumbPath = (p: { photo_variants: { kind: string; format: string; storage_path: string }[] }) =>
    p.photo_variants.find((v) => v.kind === "thumb" && v.format === "webp")?.storage_path;
  const signed = await signPaths([...all.values()].map(thumbPath).filter((x): x is string => !!x), 3600);
  const items = [...all.values()].map((p) => ({
    id: p.id, name: p.original_filename, event: (p.events as unknown as { title: string } | null)?.title ?? "",
    published: p.is_published, thumb: signed.get(thumbPath(p) ?? "") ?? "",
  }));

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Homepage" title="Featured Content" actions={<LinkButton href="/admin/appearance">Hero mode & sections</LinkButton>}>
        Hero mode is currently <strong className="text-fg">{s.home.heroMode.replace("_", " ")}</strong>. Mark photos as featured in the Photo Library (select → Feature).
      </PageHeader>
      <Section title="Hero photographs" description="Used when the hero mode is “Manually selected” or “Rotating”. Pick from your featured photos, in order.">
        <HeroPicker items={items} initial={s.home.heroPhotoIds} />
      </Section>
      <Section title="Featured events">
        {featuredEvents?.length ? <ul className="list-inside list-disc text-sm">{featuredEvents.map((e) => <li key={e.id}>{e.title}</li>)}</ul>
          : <p className="text-sm text-muted">No events are marked as featured (edit an event → “Featured event”).</p>}
      </Section>
    </div>
  );
}
