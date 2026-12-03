import { getSettings } from "@/lib/settings";
import { getMessages } from "@/i18n/server";
import { SiteHeader } from "@/components/public/header";
import { SiteFooter } from "@/components/public/footer";
import { PageViewTracker } from "@/components/public/page-view";
import { setLocale } from "./actions";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [s, { locale, t }] = await Promise.all([getSettings(), getMessages()]);
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:bg-accent focus:px-4 focus:py-2 focus:text-[#101010]">
        {t.skip_to_content}
      </a>
      <SiteHeader logoText={s.brand.logoText} logoUrl={s.brand.logoUrl || undefined} t={t} locale={locale} locales={s.i18n.enabledLocales} setLocale={setLocale} />
      <main id="main">{children}</main>
      <SiteFooter s={s} t={t} />
      {s.privacy.analyticsEnabled && <PageViewTracker />}
    </>
  );
}
