import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { PageHeader } from "@/components/ui/primitives";
import { EventForm } from "@/components/admin/event-form";
import { createEvent } from "@/app/admin/actions/events";

export const metadata = { title: "New event" };

export default async function NewEventPage() {
  await requireRole("admin");
  const db = await createUserClient();
  const [{ data: categories }, { data: photographers }] = await Promise.all([
    db.from("categories").select("id, name").order("position"),
    db.from("photographers").select("id, name").order("name"),
  ]);
  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Events" title="New event">The event is saved as a draft. Upload photos next, then publish.</PageHeader>
      <EventForm action={createEvent} categories={categories ?? []} photographers={photographers ?? []} submitLabel="Create event" />
    </div>
  );
}
