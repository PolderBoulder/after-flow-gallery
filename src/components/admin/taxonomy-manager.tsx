import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { EmptyState, Field, Input, Section, Textarea } from "@/components/ui/primitives";
import { deleteTaxonomy, saveTaxonomy } from "@/app/admin/actions/taxonomy";

type Row = { id: string; name: string; slug: string; description?: string; position?: number; bio?: string; website?: string | null; instagram?: string | null; usage?: number };
type Kind = "categories" | "tags" | "photographers";

function Fields({ kind, row }: { kind: Kind; row?: Row }) {
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      {row && <input type="hidden" name="id" value={row.id} />}
      <Field label="Name"><Input name="name" defaultValue={row?.name} required maxLength={120} /></Field>
      <Field label="Slug" hint="Used in URLs and filters."><Input name="slug" defaultValue={row?.slug} pattern="[a-z0-9-]*" /></Field>
      {kind === "categories" && (
        <>
          <Field label="Description"><Input name="description" defaultValue={row?.description} maxLength={500} /></Field>
          <Field label="Order"><Input type="number" name="position" defaultValue={row?.position ?? 0} /></Field>
        </>
      )}
      {kind === "photographers" && (
        <>
          <Field label="Website"><Input type="url" name="website" defaultValue={row?.website ?? ""} placeholder="https://" /></Field>
          <Field label="Instagram"><Input name="instagram" defaultValue={row?.instagram ?? ""} placeholder="https://instagram.com/…" /></Field>
          <Field label="Bio" className="sm:col-span-2"><Textarea name="bio" rows={2} defaultValue={row?.bio} maxLength={2000} /></Field>
        </>
      )}
    </>
  );
}

export function TaxonomyManager({ kind, rows, singular }: { kind: Kind; rows: Row[]; singular: string }) {
  return (
    <div className="space-y-6">
      <Section title={`Add ${singular}`}>
        <ActionForm action={saveTaxonomy} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
          <Fields kind={kind} />
          <div className="sm:col-span-2"><SubmitButton>Add {singular}</SubmitButton></div>
        </ActionForm>
      </Section>
      {rows.length === 0 ? <EmptyState title={`No ${kind} yet`} /> : (
        <div className="space-y-2">
          {rows.map((r) => (
            <details key={r.id} className="border border-line">
              <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                <span className="font-medium">{r.name} <span className="text-xs text-muted">/{r.slug}</span></span>
                {typeof r.usage === "number" && <span className="text-xs text-muted">{r.usage} event(s)</span>}
              </summary>
              <div className="grid gap-4 border-t border-line p-4 md:grid-cols-[1fr_auto]">
                <ActionForm action={saveTaxonomy} className="grid gap-3 sm:grid-cols-2">
                  <Fields kind={kind} row={r} />
                  <div className="sm:col-span-2"><SubmitButton>Save</SubmitButton></div>
                </ActionForm>
                <ActionForm action={deleteTaxonomy} confirm={`Delete “${r.name}”? It will be removed from all events.`}>
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="id" value={r.id} />
                  <SubmitButton variant="danger" pendingText="Deleting…">Delete</SubmitButton>
                </ActionForm>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
