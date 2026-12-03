import Link from "next/link";
import { ArrowRight, ArrowDown } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { getMessages } from "@/i18n/server";
import { getHomeData } from "@/lib/data/public";
import { HeroImages } from "@/components/public/hero";
import { EventCard, Photo } from "@/components/public/event-card";
import { Logo } from "@/components/brand/logo";
import { formatDate } from "@/lib/utils";

export default async function HomePage() {
  const [s, { t, locale }, home] = await Promise.all([getSettings(), getMessages(), getHomeData()]);
  const empty = !home.featuredEvent && !home.latestEvents.length && !home.recentPhotos.length;

  return (
    <>
      {/* HERO */}
      <section className="relative flex min-h-[100svh] items-end overflow-hidden" aria-label={s.brand.name}>
        {home.hero.length > 0 ? <HeroImages photos={home.hero} /> : <EmptyHeroArt />}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-black/20" />
        <div className="relative z-10 mx-auto w-full max-w-[1800px] px-4 pb-14 sm:px-8 sm:pb-20">
          <h1 className="display-xl animate-fade-up"><Logo text={s.brand.logoText} /></h1>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6 animate-fade-up [animation-delay:150ms]">
            <div>
              <p className="max-w-xl font-display text-2xl font-bold leading-tight sm:text-4xl">{s.brand.tagline}</p>
              <p className="mt-2 font-display text-sm font-semibold uppercase tracking-[0.3em] text-accent">{s.brand.secondaryTagline}</p>
            </div>
            {home.featuredEvent && (
              <Link href={`/events/${home.featuredEvent.slug}`} className="group inline-flex items-center gap-3 bg-accent px-6 py-4 font-display text-sm font-bold uppercase tracking-[0.14em] text-[#101010]">
                {home.featuredEvent.title}<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
            )}
          </div>
        </div>
        {!empty && <ArrowDown className="absolute bottom-6 left-1/2 z-10 hidden size-5 -translate-x-1/2 animate-bounce text-fg/60 sm:block" aria-hidden />}
      </section>

      {empty ? (
        <section className="mx-auto max-w-[1800px] px-4 py-32 sm:px-8">
          <p className="eyebrow">{s.brand.secondaryTagline}</p>
          <h2 className="mt-4 max-w-4xl display-lg">{t.home_empty_title}</h2>
          <p className="mt-6 max-w-xl text-lg text-muted">{t.home_empty_body}</p>
        </section>
      ) : (
        <div className="mx-auto max-w-[1800px] space-y-32 px-4 pt-24 sm:px-8">
          {/* FEATURED EVENT */}
          {s.home.showFeaturedEvent && home.featuredEvent && (
            <section aria-labelledby="featured-h">
              <div className="mb-8 flex items-baseline justify-between gap-4 border-t border-fg pt-4">
                <h2 id="featured-h" className="eyebrow !text-fg">{t.home_featured_event}</h2>
                <Link href={`/events/${home.featuredEvent.slug}`} className="text-sm font-semibold hover:text-accent">{t.home_view_gallery} →</Link>
              </div>
              <div className="grid gap-8 lg:grid-cols-12">
                <div className="lg:col-span-8"><EventCard e={home.featuredEvent} t={t} locale={locale} size="lg" /></div>
                <div className="flex flex-col justify-end lg:col-span-4">
                  <p className="display-md text-muted">{String(home.featuredEvent.photoCount).padStart(3, "0")}</p>
                  <p className="eyebrow mt-2">{t.photos}</p>
                </div>
              </div>
            </section>
          )}

          {/* LATEST EVENTS */}
          {s.home.showLatestEvents && home.latestEvents.length > 0 && (
            <section aria-labelledby="latest-h">
              <div className="mb-8 flex items-baseline justify-between gap-4 border-t border-fg pt-4">
                <h2 id="latest-h" className="eyebrow !text-fg">{t.home_latest_events}</h2>
                <Link href="/events" className="text-sm font-semibold hover:text-accent">{t.home_all_events} →</Link>
              </div>
              <div className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
                {home.latestEvents.map((e, i) => (
                  <div key={e.id} className={i % 3 === 1 ? "lg:mt-24" : ""}><EventCard e={e} t={t} locale={locale} /></div>
                ))}
              </div>
            </section>
          )}

          {/* FEATURED PHOTOS */}
          {s.home.showFeaturedPhotos && home.featuredPhotos.length > 0 && (
            <section aria-labelledby="fp-h">
              <h2 id="fp-h" className="mb-8 border-t border-fg pt-4 eyebrow !text-fg">{t.home_featured_photos}</h2>
              <div className="grid auto-rows-[38vw] grid-cols-2 gap-1.5 sm:auto-rows-[22vw] md:grid-cols-4">
                {home.featuredPhotos.slice(0, 7).map((p, i) => (
                  <Link key={p.id} href={`/events/${p.eventSlug}/photos/${p.id}`}
                    className={`group relative overflow-hidden bg-surface ${i === 0 ? "col-span-2 row-span-2" : ""} ${i === 3 ? "md:row-span-2" : ""}`}>
                    <Photo p={p} sizes={i === 0 ? "50vw" : "25vw"} className="transition-transform duration-700 group-hover:scale-[1.04]" />
                    <span className="absolute bottom-2 left-2 bg-black/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white opacity-0 transition-opacity group-hover:opacity-100">{p.eventTitle}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* RECENT PHOTOS */}
          {s.home.showRecentPhotos && home.recentPhotos.length > 0 && (
            <section aria-labelledby="rp-h">
              <h2 id="rp-h" className="mb-8 border-t border-fg pt-4 eyebrow !text-fg">{t.home_recent_photos}</h2>
              <div className="no-scrollbar -mx-4 flex snap-x gap-1.5 overflow-x-auto px-4 sm:-mx-8 sm:px-8">
                {home.recentPhotos.map((p) => (
                  <Link key={p.id} href={`/events/${p.eventSlug}/photos/${p.id}`} className="group relative h-[52vw] max-h-[420px] shrink-0 snap-start overflow-hidden bg-surface sm:h-[28vw]"
                    style={{ aspectRatio: `${p.width} / ${p.height}` }}>
                    <Photo p={p} sizes="(max-width: 640px) 70vw, 30vw" className="transition-transform duration-700 group-hover:scale-[1.04]" />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* ARCHIVE */}
          {s.home.showArchive && home.archive.length > 0 && (
            <section aria-labelledby="ar-h">
              <h2 id="ar-h" className="mb-8 border-t border-fg pt-4 eyebrow !text-fg">{t.home_archive}</h2>
              <div className="space-y-12">
                {home.archive.map(({ year, events }) => (
                  <div key={year} className="grid gap-4 md:grid-cols-12">
                    <p className="font-display text-6xl font-bold tracking-tighter text-fg/20 md:col-span-3 md:text-8xl">{year}</p>
                    <ul className="divide-y divide-line md:col-span-9">
                      {events.map((e) => (
                        <li key={e.slug}>
                          <Link href={`/events/${e.slug}`} className="group grid grid-cols-[1fr_auto] items-baseline gap-4 py-4 sm:grid-cols-[8rem_1fr_auto]">
                            <span className="hidden text-sm tabular-nums text-muted sm:block">{formatDate(e.date, locale, { day: "2-digit", month: "short" })}</span>
                            <span className="font-display text-xl font-bold tracking-tight group-hover:text-accent sm:text-2xl">{e.title}<span className="ml-3 text-sm font-normal text-muted">{e.location}</span></span>
                            <span className="text-sm tabular-nums text-muted">{e.count}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}

/** Typographic artwork for the hero before any photo exists (no fake photography). */
function EmptyHeroArt() {
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute -right-[10vw] top-[8vh] font-display text-[42vw] font-bold leading-none tracking-tighter text-fg/[0.04]">AF.</div>
      <div className="absolute left-0 top-1/3 h-px w-full bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
      <div className="absolute left-[12%] top-0 h-full w-px bg-fg/5" />
      <div className="absolute right-[30%] top-0 h-full w-px bg-fg/5" />
    </div>
  );
}
