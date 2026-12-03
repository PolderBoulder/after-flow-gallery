import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import type { SiteSettings } from "@/lib/settings-schema";
import type { Messages } from "@/i18n/messages";

export function SiteFooter({ s, t }: { s: SiteSettings; t: Messages }) {
  const socials: { href: string; label: string }[] = [];
  const textSocials = [
    { href: s.social.instagram, label: "Instagram" },
    { href: s.social.facebook, label: "Facebook" },
    { href: s.social.youtube, label: "YouTube" },
    { href: s.social.linkedin, label: "LinkedIn" },
    { href: s.social.tiktok, label: "TikTok" },
    { href: s.social.x, label: "X" },
  ].filter((x) => x.href);
  return (
    <footer className="mt-32 border-t border-line">
      <div className="mx-auto grid max-w-[1800px] gap-12 px-4 py-16 sm:px-8 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Logo text={s.brand.logoText} className="text-5xl sm:text-7xl" />
          <p className="mt-6 max-w-md font-display text-xl font-bold leading-tight">{s.brand.tagline}</p>
          <p className="mt-2 text-sm text-muted">{s.footer.text}</p>
        </div>
        <nav aria-label="Footer" className="space-y-2 text-sm">
          <Link className="block hover:text-accent" href="/events">{t.nav_events}</Link>
          <Link className="block hover:text-accent" href="/search">{t.nav_search}</Link>
          <Link className="block hover:text-accent" href="/about">{t.nav_about}</Link>
          <Link className="block hover:text-accent" href="/contact">{t.nav_contact}</Link>
          <Link className="block hover:text-accent" href="/privacy">{t.footer_privacy}</Link>
          <Link className="block hover:text-accent" href="/privacy#removal">{t.footer_removal}</Link>
        </nav>
        <div className="space-y-4 text-sm">
          {(socials.length > 0 || textSocials.length > 0) && (
            <div className="flex flex-wrap items-center gap-4">
              {textSocials.map(({ href, label }) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="font-display text-sm font-bold hover:text-accent">{label}</a>
              ))}
            </div>
          )}
          {s.contact.email && <a className="block hover:text-accent" href={`mailto:${s.contact.email}`}>{s.contact.email}</a>}
          {s.contact.phone && <p className="text-muted">{s.contact.phone}</p>}
        </div>
      </div>
      <div className="mx-auto flex max-w-[1800px] flex-wrap justify-between gap-4 border-t border-line px-4 py-6 text-xs text-muted sm:px-8">
        <p>© {new Date().getFullYear()} {s.footer.copyright}. {s.brand.secondaryTagline}</p>
        <Link href="/login" className="hover:text-fg">{t.footer_admin}</Link>
      </div>
    </footer>
  );
}
