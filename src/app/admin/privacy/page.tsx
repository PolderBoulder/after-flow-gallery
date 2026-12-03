import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, PageHeader, Section, Select, statusTone } from "@/components/ui/primitives";
import { deleteAnalytics, deleteRemovalRequest, markMessage, removeSampleContent, updateRemovalRequest } from "@/app/admin/actions/privacy";

export const metadata = { title: "Privacy & Security" };

export default async function PrivacyAdmin() {
  const user = await requireRole("admin");
  const db = await createUserClient();
  const [{ data: requests }, { data: messages }, { data: logs }, { count: samples }] = await Promise.all([
    db.from("removal_requests").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("audit_logs").select("id, actor_email, action, entity_type, entity_id, created_at").order("created_at", { ascending: false }).limit(200),
    db.from("events").select("id", { count: "exact", head: true }).eq("is_sample", true),
  ]);
  return (
    <div className="max-w-5xl space-y-8">
      <PageHeader eyebrow="Compliance" title="Privacy & Security">
        Photo removal requests, contact messages, audit trail and data deletion. See SECURITY.md for the organisational GDPR duties these tools support.
      </PageHeader>

      <Section title="Photo removal requests" description="Submitted via the public “Photo removal” form. Resolve by deleting the photo in the library.">
        <ul className="divide-y divide-line text-sm">
          {(requests ?? []).map((r) => (
            <li key={r.id} className="grid gap-2 py-3 md:grid-cols-[1fr_auto]">
              <div>
                <p><strong>{r.name}</strong> <span className="text-muted">· {r.email} · {new Date(r.created_at).toLocaleString("en-GB")}</span> <Badge tone={statusTone(r.status)}>{r.status}</Badge></p>
                <p className="mt-1 whitespace-pre-wrap break-words">{r.photo_reference}</p>
                {r.reason && <p className="mt-1 whitespace-pre-wrap text-muted">{r.reason}</p>}
              </div>
              <div className="flex items-start gap-2">
                <ActionForm action={updateRemovalRequest} className="flex gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <Select name="status" defaultValue={r.status} className="h-9 w-36" aria-label="Status">
                    <option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option>
                  </Select>
                  <SubmitButton variant="secondary" pendingText="…">Update</SubmitButton>
                </ActionForm>
                <ActionForm action={deleteRemovalRequest} confirm="Delete this request (including the requester’s contact details)?">
                  <input type="hidden" name="id" value={r.id} /><SubmitButton variant="ghost" pendingText="…">Delete</SubmitButton>
                </ActionForm>
              </div>
            </li>
          ))}
          {!requests?.length && <li className="py-2 text-muted">No requests.</li>}
        </ul>
      </Section>

      <Section title="Contact messages">
        <ul className="divide-y divide-line text-sm">
          {(messages ?? []).map((m) => (
            <li key={m.id} className="grid gap-2 py-3 md:grid-cols-[1fr_auto]">
              <div>
                <p><strong>{m.subject || "(no subject)"}</strong> {!m.read_at && <Badge tone="accent">new</Badge>}</p>
                <p className="text-muted">{m.name} · <a className="hover:text-fg" href={`mailto:${m.email}`}>{m.email}</a> · {new Date(m.created_at).toLocaleString("en-GB")}</p>
                <p className="mt-1 whitespace-pre-wrap break-words">{m.message}</p>
              </div>
              <div className="flex items-start gap-2">
                {!m.read_at && <ActionForm action={markMessage}><input type="hidden" name="id" value={m.id} /><SubmitButton variant="secondary" pendingText="…">Mark read</SubmitButton></ActionForm>}
                <ActionForm action={markMessage} confirm="Delete this message?"><input type="hidden" name="id" value={m.id} /><input type="hidden" name="delete" value="1" /><SubmitButton variant="ghost" pendingText="…">Delete</SubmitButton></ActionForm>
              </div>
            </li>
          ))}
          {!messages?.length && <li className="py-2 text-muted">No messages.</li>}
        </ul>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Data deletion">
          <p className="mb-3 text-sm text-muted">Analytics contain no personal data, but can be wiped completely (owner only).</p>
          {user.role === "owner" ? (
            <ActionForm action={deleteAnalytics} confirm="Delete ALL analytics records?"><SubmitButton variant="danger" pendingText="Deleting…">Delete all analytics</SubmitButton></ActionForm>
          ) : <p className="text-sm text-muted">Only the owner can do this.</p>}
        </Section>
        <Section title="Sample content">
          <p className="mb-3 text-sm text-muted">{samples ?? 0} sample event(s) flagged as development content.</p>
          <ActionForm action={removeSampleContent} confirm="Remove all sample events, photos and files?"><SubmitButton variant="danger" pendingText="Removing…" disabled={!samples}>Remove sample content</SubmitButton></ActionForm>
        </Section>
      </div>

      <Section title="Audit log" description="Append-only record of administrative actions (latest 200).">
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-xs">
            <tbody className="divide-y divide-line">
              {(logs ?? []).map((l) => (
                <tr key={l.id}><td className="whitespace-nowrap py-1.5 pr-3 text-muted">{new Date(l.created_at).toLocaleString("en-GB")}</td><td className="pr-3 font-mono text-accent">{l.action}</td><td className="pr-3">{l.actor_email || "system"}</td><td className="truncate text-muted">{l.entity_type} {l.entity_id}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
