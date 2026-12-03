import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { getMessages } from "@/i18n/server";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { submitRemovalRequest } from "../actions";

export const metadata: Metadata = { title: "Privacy", alternates: { canonical: "/privacy" } };

const field = "mt-2 w-full border border-line bg-bg px-4 py-3 text-base focus:border-accent focus:outline-none";

export default async function PrivacyPage({ searchParams }: { searchParams: Promise<{ photo?: string }> }) {
  const [s, { t }, sp] = await Promise.all([getSettings(), getMessages(), searchParams]);
  const prefill = String(sp.photo ?? "").slice(0, 500);
  return (
    <div className="mx-auto max-w-[1800px] px-4 pb-24 pt-28 sm:px-8 sm:pt-36">
      <h1 className="display-xl">{t.privacy_title}</h1>
      <div className="mt-16 grid gap-12 border-t border-line pt-10 lg:grid-cols-12">
        <div className="prose-af lg:col-span-7">
          {s.privacy.policyText ? (
            s.privacy.policyText.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)
          ) : (
            <>
              <p>This site publishes event photography. Photos are processed to remove location (GPS) and other personal metadata before publication.</p>
              <p>{s.privacy.analyticsEnabled
                ? "We collect anonymous, cookieless usage statistics (page views, photo views, downloads and shares) to understand which galleries are used. No tracking cookies are set and no personal profile is built. IP addresses are not stored."
                : "Usage statistics are currently switched off."}</p>
              <p>A language preference cookie is stored if you switch language, and a short-lived access cookie is stored if you unlock a password-protected gallery. Staff members use a session cookie to sign in.</p>
              <p>If you appear in a photo and would like it removed, use the form on this page. Messages you send are stored only to handle your request.</p>
              <p className="text-sm text-muted">The site owner should replace this text with their own privacy statement in Admin → Settings → Privacy.</p>
            </>
          )}
        </div>
        <section id="removal" className="scroll-mt-28 lg:col-span-4 lg:col-start-9" aria-labelledby="removal-h">
          <h2 id="removal-h" className="display-md">{t.removal_title}</h2>
          <p className="mt-3 text-muted">{t.removal_body}</p>
          <ActionForm action={submitRemovalRequest} resetOnSuccess className="mt-8 grid gap-5">
            <input type="hidden" name="success" value={t.removal_sent} />
            <div className="hidden" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
            <label><span className="eyebrow">{t.contact_name}</span><input name="name" required maxLength={120} autoComplete="name" className={field} /></label>
            <label><span className="eyebrow">{t.contact_email}</span><input name="email" type="email" required maxLength={254} autoComplete="email" className={field} /></label>
            <label><span className="eyebrow">{t.removal_reference}</span><textarea name="photo_reference" required rows={3} maxLength={2000} defaultValue={prefill} className={field} data-testid="removal-reference" /></label>
            <label><span className="eyebrow">{t.removal_reason}</span><textarea name="reason" rows={4} maxLength={4000} className={field} /></label>
            <SubmitButton className="h-12">{t.removal_send}</SubmitButton>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
