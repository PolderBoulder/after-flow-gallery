import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/i18n/server";
import { searchAll } from "@/lib/data/public";
import { EventCard } from "@/components/public/event-card";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = String((await searchParams).q ?? "").slice(0, 100);
  const [{ t, locale }, res] = await Promise.all([getMessages(), searchAll(q)]);
  const none = q && !res.events.length && !res.albums.length;
  return (
    <div className="mx-auto max-w-[1800px] px-4 pt-28 sm:px-8 sm:pt-36">
      <h1 className="display-xl">{t.search_title}</h1>
      <form role="search" className="mt-10 flex max-w-3xl border-b-2 border-fg focus-within:border-accent" data-testid="search-form">
        <input type="search" name="q" defaultValue={q} autoFocus placeholder={t.events_search_placeholder} aria-label={t.nav_search}
          className="h-16 flex-1 bg-transparent font-display text-2xl font-bold outline-none placeholder:text-fg/25 sm:text-4xl" />
        <button className="px-4 font-display text-sm font-bold uppercase tracking-widest hover:text-accent">{t.nav_search}</button>
      </form>
      {q && <p className="mt-6 text-muted">{t.search_results_for} “{q}”</p>}
      {none && <p className="py-24 display-md text-muted">{t.search_none}</p>}
      {res.events.length > 0 && (
        <section className="mt-16" aria-labelledby="sr-ev">
          <h2 id="sr-ev" className="mb-8 border-t border-fg pt-4 eyebrow !text-fg">{t.search_events} ({res.events.length})</h2>
          <div className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {res.events.map((e) => <EventCard key={e.id} e={e} t={t} locale={locale} />)}
          </div>
        </section>
      )}
      {res.albums.length > 0 && (
        <section className="mt-20" aria-labelledby="sr-al">
          <h2 id="sr-al" className="mb-4 border-t border-fg pt-4 eyebrow !text-fg">{t.search_albums} ({res.albums.length})</h2>
          <ul className="divide-y divide-line">
            {res.albums.map((a) => (
              <li key={`${a.eventSlug}/${a.slug}`}>
                <Link href={`/events/${a.eventSlug}/${a.slug}`} className="group flex items-baseline justify-between gap-4 py-4">
                  <span className="font-display text-xl font-bold group-hover:text-accent">{a.title} <span className="ml-2 text-sm font-normal text-muted">{a.eventTitle}</span></span>
                  <span className="text-sm tabular-nums text-muted">{a.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
