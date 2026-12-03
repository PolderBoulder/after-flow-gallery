import Link from "next/link";
import { requireRole, hasRole } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/primitives";
import { updateAccount } from "@/app/admin/actions/users";

export const metadata = { title: "Your account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireRole("viewer");
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <p className="eyebrow">Account</p>
      <h1 className="mt-2 font-display text-3xl font-bold">{user.displayName}</h1>
      <p className="mt-1 text-sm text-muted">{user.email} · {user.role}</p>
      <ActionForm action={updateAccount} className="mt-8 space-y-4">
        <Field label="Display name"><Input name="display_name" defaultValue={user.displayName} /></Field>
        <Field label="New password" hint="At least 10 characters. Leave empty to keep your current password."><Input type="password" name="password" autoComplete="new-password" minLength={10} /></Field>
        <Field label="Repeat new password"><Input type="password" name="password_confirm" autoComplete="new-password" /></Field>
        <SubmitButton>Save</SubmitButton>
      </ActionForm>
      <div className="mt-10 flex gap-4 text-sm">
        {hasRole(user, "photographer") ? <Link className="text-accent hover:underline" href="/admin">Go to admin →</Link> : <Link className="text-accent hover:underline" href="/events">Browse galleries →</Link>}
        <form action="/auth/signout" method="post"><button className="text-muted hover:text-fg">Sign out</button></form>
      </div>
    </main>
  );
}
