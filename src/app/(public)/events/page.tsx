import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { listEvents, listFilterOptions } from "@/lib/data/public";
import { EventCard } from "@/components/public/event-card";

export const metadata: Metadata = { title: "Events", alternates: { canonical: "/events" } };

type SP = { q?: string; year?: string; month?: string; category?: string; location?: string; photographer?: string; sort?: string };

export default async function EventsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const query = Object.fromEntries(Object.entries(sp).filter(([, v]) => typeof v === "string" && v).map(([k, v]) => [k, String(v).slice(0, 100)])) as SP;
  const [{ t, locale }, events, opts] = await Promise.all([getMessages(), listEvents(query), listFilterOptions()]);
  const filtered = Object.keys(query).some((k) => k !== "sort");
  const select = "h-11 border border-line bg-bg px-3 text-sm text-fg";
  const months = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale === "nl" ? "nl-NL" : "en-GB", { month: "long" }).format(new Date(2024, i, 1)));

  // Group by year for the archive view
  const byYear = new Map<string, typeof events>();
  for (const e of events) {
    const y = e.date?.slice(0, 4) ?? "—";
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y)!.push(e);
  }
  const grouped = !query.sort || query.sort === "newest" || query.sort === "oldest";

  return (
    <div className="mx-auto max-w-[1800px] px-4 pt-28 sm:px-8 sm:pt-36">
      <header className="mb-12 grid gap-6 border-b border-line pb-10 lg:grid-cols-12 lg:items-end">
        <h1 className="display-xl lg:col-span-7">{t.events_title}</h1>
        <p className="text-lg text-muted lg:col-span-5">{t.events_intro}</p>
      </header>

      <form className="mb-14 grid gap-2 sm:grid-cols-2 lg:grid-cols-[2fr_repeat(5,1fr)_auto]" role="search" data-testid="event-filters">
        <input type="search" name="q" defaultValue={sp.q} placeholder={t.events_search_placeholder} aria-label={t.nav_search} className="h-11 border border-line bg-bg px-4 text-sm sm:col-span-2 lg:col-span-1" />
        <select name="year" defaultValue={sp.year ?? ""} aria-label={t.events_filter_year} className={select}>
          <option value="">{t.events_filter_year}: {t.events_filter_all}</option>
          {opts.years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select name="month" defaultValue={sp.month ?? ""} aria-label={t.events_filter_month} className={select}>
          <option value="">{t.events_filter_month}: {t.events_filter_all}</option>
          {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <select name="category" defaultValue={sp.category ?? ""} aria-label={t.events_filter_category} className={select}>
          <option value="">{t.events_filter_category}: {t.events_filter_all}</option>
          {opts.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        <select name="location" defaultValue={sp.location ?? ""} aria-label={t.events_filter_location} className={select}>
          <option value="">{t.events_filter_location}: {t.events_filter_all}</option>
          {opts.locations.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <select name="sort" defaultValue={sp.sort ?? "newest"} aria-label={t.events_sort} className={select}>
          <option value="newest">{t.events_sort_newest}</option><option value="oldest">{t.events_sort_oldest}</option>
          <option value="title">{t.events_sort_title}</option><option value="photos">{t.events_sort_photos}</option>
        </select>
        {opts.photographers.length > 0 && (
          <select name="photographer" defaultValue={sp.photographer ?? ""} aria-label={t.events_filter_photographer} className={select}>
            <option value="">{t.events_filter_photographer}: {t.events_filter_all}</option>
            {opts.photographers.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
        )}
        <button className="h-11 bg-fg px-6 text-sm font-bold uppercase tracking-wider text-bg hover:bg-accent">{t.nav_search}</button>
      </form>

      {events.length === 0 ? (
        <div className="py-24 text-center">
          <p className="display-md">{t.events_empty}</p>
          {filtered && <Link href="/events" className="mt-6 inline-block text-accent hover:underline">{t.events_clear}</Link>}
        </div>
      ) : grouped ? (
        <div className="space-y-24">
          {[...byYear.entries()].map(([year, list]) => (
            <section key={year} aria-label={year}>
              <h2 className="mb-8 border-t border-fg pt-4 font-display text-sm font-bold tracking-[0.3em]">{year}</h2>
              <div className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((e, i) => <EventCard key={e.id} e={e} t={t} locale={locale} priority={i < 3} />)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((e, i) => <EventCard key={e.id} e={e} t={t} locale={locale} priority={i < 3} />)}
        </div>
      )}
    </div>
  );
}
