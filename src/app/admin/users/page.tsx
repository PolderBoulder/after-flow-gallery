import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Field, Input, PageHeader, Section, Select } from "@/components/ui/primitives";
import { deleteUser, inviteUser, setUserActive, updateUserRole } from "@/app/admin/actions/users";

export const metadata = { title: "User Management" };

export default async function UsersPage() {
  const me = await requireRole("owner");
  const db = await createUserClient();
  const [{ data: users }, { data: roles }] = await Promise.all([
    db.from("profiles").select("id, email, display_name, role, deactivated_at, created_at").order("created_at"),
    db.from("roles").select("key, name, description").order("rank", { ascending: false }),
  ]);
  return (
    <div className="max-w-5xl space-y-8">
      <PageHeader eyebrow="Access" title="User Management">Public visitors never need an account. Accounts are for your team, photographers and invited guests of private galleries.</PageHeader>
      <Section title="Roles">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">{(roles ?? []).map((r) => <li key={r.key}><strong>{r.name}</strong> <span className="text-muted">— {r.description}</span></li>)}</ul>
      </Section>
      <Section title="Invite a user" description="They receive an email to set their password. (Production needs SMTP configured in Supabase.)">
        <ActionForm action={inviteUser} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <Field label="Email"><Input type="email" name="email" required /></Field>
          <Field label="Name"><Input name="display_name" /></Field>
          <Field label="Role"><Select name="role" defaultValue="photographer"><option value="admin">Administrator</option><option value="photographer">Photographer</option><option value="viewer">Viewer</option></Select></Field>
          <SubmitButton>Send invite</SubmitButton>
        </ActionForm>
      </Section>
      <Section title="Users">
        <ul className="divide-y divide-line">
          {(users ?? []).map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{u.display_name}</span> {u.id === me.id && <Badge tone="accent">you</Badge>} {u.deactivated_at && <Badge tone="red">deactivated</Badge>}
                <span className="block text-xs text-muted">{u.email}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <ActionForm action={updateUserRole} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={u.id} />
                  <Select name="role" defaultValue={u.role} className="h-9 w-40" aria-label={`Role of ${u.email}`} disabled={u.id === me.id}>
                    {(roles ?? []).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
                  </Select>
                  {u.id !== me.id && <SubmitButton variant="secondary" pendingText="…">Save</SubmitButton>}
                </ActionForm>
                {u.id !== me.id && (
                  <>
                    <ActionForm action={setUserActive}>
                      <input type="hidden" name="id" value={u.id} /><input type="hidden" name="active" value={u.deactivated_at ? "1" : "0"} />
                      <SubmitButton variant="ghost" pendingText="…">{u.deactivated_at ? "Reactivate" : "Deactivate"}</SubmitButton>
                    </ActionForm>
                    <ActionForm action={deleteUser} confirm={`Permanently delete ${u.email}? Their uploads stay; their account is removed.`}>
                      <input type="hidden" name="id" value={u.id} />
                      <SubmitButton variant="danger" pendingText="…">Delete</SubmitButton>
                    </ActionForm>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
