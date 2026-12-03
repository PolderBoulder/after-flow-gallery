import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { getMessages } from "@/i18n/server";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { submitContact } from "../actions";

export const metadata: Metadata = { title: "Contact", alternates: { canonical: "/contact" } };

const field = "mt-2 w-full border border-line bg-bg px-4 py-3 text-base focus:border-accent focus:outline-none";

export default async function ContactPage() {
  const [s, { t }] = await Promise.all([getSettings(), getMessages()]);
  return (
    <div className="mx-auto max-w-[1800px] px-4 pb-24 pt-28 sm:px-8 sm:pt-36">
      <h1 className="display-xl">{t.contact_title}</h1>
      <div className="mt-16 grid gap-12 border-t border-line pt-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-4">
          <p className="text-lg text-muted">{s.contact.intro}</p>
          {s.contact.email && <p><span className="eyebrow block">Email</span><a href={`mailto:${s.contact.email}`} className="font-display text-xl font-bold hover:text-accent">{s.contact.email}</a></p>}
          {s.contact.phone && <p><span className="eyebrow block">Phone</span><a href={`tel:${s.contact.phone.replace(/\s/g, "")}`} className="font-display text-xl font-bold hover:text-accent">{s.contact.phone}</a></p>}
          {s.contact.address && <p className="whitespace-pre-line text-muted">{s.contact.address}</p>}
        </div>
        <ActionForm action={submitContact} resetOnSuccess className="grid gap-5 lg:col-span-7 lg:col-start-6">
          <input type="hidden" name="success" value={t.contact_sent} />
          <div className="hidden" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          <div className="grid gap-5 sm:grid-cols-2">
            <label><span className="eyebrow">{t.contact_name}</span><input name="name" required maxLength={120} autoComplete="name" className={field} /></label>
            <label><span className="eyebrow">{t.contact_email}</span><input name="email" type="email" required maxLength={254} autoComplete="email" className={field} /></label>
          </div>
          <label><span className="eyebrow">{t.contact_subject}</span><input name="subject" maxLength={200} className={field} /></label>
          <label><span className="eyebrow">{t.contact_message}</span><textarea name="message" required rows={7} maxLength={5000} className={field} /></label>
          <SubmitButton className="h-12 w-full sm:w-auto">{t.contact_send}</SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}
