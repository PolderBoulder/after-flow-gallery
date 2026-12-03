"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Search, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import type { Messages } from "@/i18n/messages";
import { cn } from "@/lib/utils";

type Props = {
  logoText: string;
  logoUrl?: string;
  t: Pick<Messages, "nav_events" | "nav_search" | "nav_about" | "nav_contact" | "nav_menu" | "nav_close" | "language">;
  locale: string;
  locales: string[];
  setLocale: (formData: FormData) => Promise<void>;
};

export function SiteHeader({ logoText, logoUrl, t, locale, locales, setLocale }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  const overlay = pathname === "/" || /^\/events\/[^/]+(\/[^/]+)?$/.test(pathname);

  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) { setPrevPath(pathname); setOpen(false); }
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    { href: "/events", label: t.nav_events },
    { href: "/about", label: t.nav_about },
    { href: "/contact", label: t.nav_contact },
  ];

  return (
    <header className={cn(
      "fixed inset-x-0 top-0 z-50 transition-colors duration-300",
      solid || !overlay || open ? "bg-bg/90 backdrop-blur-md" : "bg-gradient-to-b from-black/50 to-transparent",
    )}>
      <div className="mx-auto flex h-16 max-w-[1800px] items-center justify-between px-4 sm:px-8">
        <Link href="/" className="text-xl sm:text-2xl" aria-label="Home"><Logo text={logoText} imageUrl={logoUrl} /></Link>
        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname.startsWith(l.href) ? "page" : undefined}
              className={cn("font-display text-sm font-semibold uppercase tracking-[0.14em] transition-colors hover:text-accent", pathname.startsWith(l.href) ? "text-accent" : "text-fg")}>
              {l.label}
            </Link>
          ))}
          <Link href="/search" aria-label={t.nav_search} className="text-fg hover:text-accent"><Search className="size-5" /></Link>
          {locales.length > 1 && (
            <form action={setLocale} className="flex gap-1">
              {locales.map((l) => (
                <button key={l} name="locale" value={l} aria-pressed={l === locale} aria-label={`${t.language}: ${l.toUpperCase()}`}
                  className={cn("px-1 text-xs font-bold uppercase", l === locale ? "text-accent" : "text-muted hover:text-fg")}>{l}</button>
              ))}
            </form>
          )}
        </nav>
        <button className="grid size-11 place-items-center md:hidden" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? t.nav_close : t.nav_menu} onClick={() => setOpen(!open)}>
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="h-[calc(100dvh-4rem)] border-t border-line bg-bg px-6 py-10 md:hidden animate-fade">
          <ul className="space-y-6">
            {[...links, { href: "/search", label: t.nav_search }].map((l) => (
              <li key={l.href}><Link href={l.href} className="font-display text-5xl font-bold uppercase tracking-tight hover:text-accent">{l.label}</Link></li>
            ))}
          </ul>
          {locales.length > 1 && (
            <form action={setLocale} className="mt-12 flex gap-4">
              {locales.map((l) => (
                <button key={l} name="locale" value={l} aria-pressed={l === locale} className={cn("text-sm font-bold uppercase", l === locale ? "text-accent" : "text-muted")}>{l}</button>
              ))}
            </form>
          )}
        </nav>
      )}
    </header>
  );
}
