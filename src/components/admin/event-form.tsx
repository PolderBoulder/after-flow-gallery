import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ActionResult } from "@/components/ui/action-form";

type Option = { id: string; name: string };
export type EventFormValues = {
  id?: string; title?: string; slug?: string; event_date?: string | null; end_date?: string | null; location?: string;
  description?: string; credits?: string; is_featured?: boolean; gallery_layout?: string | null; publishing_mode?: string;
  seo_title?: string; seo_description?: string; categories?: string[]; photographers?: string[]; tags?: string;
};

export function EventForm({ action, values = {}, categories, photographers, submitLabel }: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  values?: EventFormValues; categories: Option[]; photographers: Option[]; submitLabel: string;
}) {
  return (
    <ActionForm action={action} className="space-y-6">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Event name" className="md:col-span-2"><Input name="title" required maxLength={160} defaultValue={values.title} placeholder="FLOW Festival 2027" data-testid="event-title" /></Field>
        <Field label="URL slug" hint="Leave empty to generate from the name."><Input name="slug" defaultValue={values.slug} placeholder="flow-festival-2027" pattern="[a-z0-9-]*" /></Field>
        <Field label="Location"><Input name="location" defaultValue={values.location} placeholder="Amsterdam" maxLength={200} /></Field>
        <Field label="Date"><Input type="date" name="event_date" defaultValue={values.event_date ?? ""} /></Field>
        <Field label="End date (optional)"><Input type="date" name="end_date" defaultValue={values.end_date ?? ""} /></Field>
        <Field label="Description" className="md:col-span-2"><Textarea name="description" rows={4} defaultValue={values.description} maxLength={8000} /></Field>
        <Field label="Photographer credits (free text)" hint="Shown on the gallery, e.g. “Photos by Studio North”."><Input name="credits" defaultValue={values.credits} maxLength={500} /></Field>
        <Field label="Tags" hint="Comma separated."><Input name="tags" defaultValue={values.tags} placeholder="techno, outdoor, summer" /></Field>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Categories</legend>
          {categories.length ? categories.map((c) => (
            <Checkbox key={c.id} name="categories" value={c.id} label={c.name} defaultChecked={values.categories?.includes(c.id)} />
          )) : <p className="text-sm text-muted">No categories yet (Categories page).</p>}
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Photographers</legend>
          {photographers.length ? photographers.map((p) => (
            <Checkbox key={p.id} name="photographers" value={p.id} label={p.name} defaultChecked={values.photographers?.includes(p.id)} />
          )) : <p className="text-sm text-muted">No photographers yet (Photographers page).</p>}
        </fieldset>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Gallery layout">
          <Select name="gallery_layout" defaultValue={values.gallery_layout ?? ""}>
            <option value="">Site default</option><option value="justified">Justified</option><option value="masonry">Masonry</option>
            <option value="grid">Classic grid</option><option value="editorial">Full-width editorial</option><option value="slideshow">Slideshow</option>
          </Select>
        </Field>
        <Field label="New photos" hint="Auto: appear after processing. Manual: wait for approval.">
          <Select name="publishing_mode" defaultValue={values.publishing_mode ?? "inherit"}>
            <option value="inherit">Site default</option><option value="auto">Publish automatically</option><option value="manual">Require approval</option>
          </Select>
        </Field>
        <div className="pt-6"><Checkbox name="is_featured" label="Featured event" defaultChecked={values.is_featured} /></div>
      </div>

      <details className="border border-line p-4">
        <summary className="cursor-pointer text-sm font-semibold">SEO &amp; social sharing</summary>
        <div className="mt-4 grid gap-4">
          <Field label="SEO title" hint="Defaults to the event name."><Input name="seo_title" defaultValue={values.seo_title} maxLength={160} /></Field>
          <Field label="SEO / share description" hint="Defaults to the first lines of the description."><Textarea name="seo_description" rows={2} defaultValue={values.seo_description} maxLength={320} /></Field>
          <p className="text-xs text-muted">The share image (Open Graph) is the event cover photo.</p>
        </div>
      </details>

      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
