import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Lock } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { getMessages } from "@/i18n/server";
import { canSeePhotos, loadGalleryContext } from "@/lib/data/gallery-context";
import { listEventPhotos } from "@/lib/data/public";
import { Gallery } from "./gallery";
import { ShareMenu } from "./share";
import { UnlockForm } from "./unlock-form";
import { EventViewTracker } from "./page-view";
import { Photo } from "./event-card";
import { toPhotoDTOs, PHOTO_SELECT, type PhotoRow } from "@/lib/media";
import { getAdminClient } from "@/lib/supabase/clients";
import { cn, formatDateRange } from "@/lib/utils";
import type { GalleryLayout } from "@/lib/types";

/** Shared server view for /events/[slug], /events/[slug]/[album] and /events/[slug]/photos/[id]. */
export async function EventView({ slug, albumSlug, openPhotoId }: { slug: string; albumSlug?: string; openPhotoId?: string }) {
  const ctx = await loadGalleryContext(slug, albumSlug);
  if (!ctx) notFound();
  const { event, access, album } = ctx;
  const [s, { t, locale }] = await Promise.all([getSettings(), getMessages()]);
  const allowed = canSeePhotos(access);
  const page = allowed ? await listEventPhotos(event.id, album?.id ?? null, 0, s.gallery.pageSize, access) : null;

  // Deep-linked photo beyond the first page: include it so the viewer can open on it.
  if (page && openPhotoId && !page.photos.some((p) => p.id === openPhotoId)) {
    const { data } = await getAdminClient().from("photos").select(PHOTO_SELECT).eq("id", openPhotoId).eq("event_id", event.id)
      .eq("status", "ready").eq("is_published", true).is("deleted_at", null).maybeSingle();
    if (data) page.photos.unshift(...(await toPhotoDTOs([data as PhotoRow])));
  }

  // Cover is visible even when locked (invitation to unlock), never for private/no-access.
  const coverId = album?.cover_photo_id ?? event.cover_photo_id;
  let cover = page?.photos.find((p) => p.id === coverId) ?? null;
  if (!cover && coverId && access !== "login" && access !== "denied") {
    const { data } = await getAdminClient().from("photos").select(PHOTO_SELECT).eq("id", coverId).eq("status", "ready").is("deleted_at", null).maybeSingle();
    if (data) cover = (await toPhotoDTOs([data as PhotoRow]))[0] ?? null;
  }
  cover ??= page?.photos[0] ?? null;

  const layout = (event.gallery_layout ?? s.gallery.defaultLayout) as GalleryLayout;
  const visibleAlbums = event.albums.filter((a) => a.is_published && a.published_photo_count > 0);
  const path = `/events/${event.slug}${album ? `/${album.slug}` : ""}`;
  const title = album ? `${album.title} — ${event.title}` : event.title;
  const d = event.download;
  const canDownload = access === "staff" || d.allowDownloads;
  const zipAllowed = access === "staff" || (d.allowDownloads && (album ? d.allowAlbumZip : d.allowEventZip));

  return (
    <article>
      {access === "staff" && event.status !== "published" && (
        <p className="fixed inset-x-0 top-16 z-40 bg-accent py-1.5 text-center text-xs font-bold uppercase tracking-widest text-[#101010]">{t.preview_banner}</p>
      )}
      <header className="relative flex min-h-[78svh] items-end overflow-hidden">
        {cover && (
          <div className="absolute inset-0" style={{ backgroundColor: cover.color }}>
            <Photo p={cover} sizes="100vw" priority className="animate-fade" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-black/30" />
        <div className="relative z-10 mx-auto w-full max-w-[1800px] px-4 pb-10 sm:px-8 sm:pb-14">
          <p className="eyebrow !text-fg/80">{[formatDateRange(event.event_date, event.end_date, locale), event.location].filter(Boolean).join(" — ")}</p>
          {album && <Link href={`/events/${event.slug}`} className="mt-3 inline-block font-display text-lg font-bold text-fg/80 hover:text-accent">← {event.title}</Link>}
          <h1 className="mt-3 max-w-6xl display-lg">{album ? album.title : event.title}</h1>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {allowed && <p className="mr-4 font-display text-sm font-semibold tabular-nums">{page?.total ?? 0} {page?.total === 1 ? t.photo : t.photos}</p>}
            <ShareMenu path={path} title={title} labels={t} eventId={event.id} align="left" />
            {allowed && zipAllowed && (page?.total ?? 0) > 0 && (
              <a href={`/api/download/zip?event=${event.slug}${album ? `&album=${album.slug}` : ""}`} className="inline-flex h-10 items-center gap-2 border border-fg/25 px-4 text-sm font-semibold hover:border-fg" data-testid="zip-download">
                <Download className="size-4" />{album ? t.download_album : t.download_event}
              </a>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1800px] px-4 sm:px-8">
        {(event.description || event.credits || event.photographers.length > 0 || event.categories.length > 0) && !album && (
          <div className="grid gap-8 border-b border-line py-10 lg:grid-cols-12">
            {event.description && <div className="prose-af text-lg lg:col-span-7">{event.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>}
            <dl className="space-y-4 text-sm lg:col-span-4 lg:col-start-9">
              {(event.photographers.length > 0 || event.credits) && (
                <div><dt className="eyebrow">{t.photographer}</dt><dd className="mt-1">
                  {event.photographers.map((p, i) => (
                    <span key={p.id}>{i > 0 && ", "}{p.website || p.instagram ? <a href={(p.website || p.instagram)!} target="_blank" rel="noopener noreferrer" className="hover:text-accent">{p.name}</a> : p.name}</span>
                  ))}
                  {event.credits && <span className="block text-muted">{event.credits}</span>}
                </dd></div>
              )}
              {event.categories.length > 0 && (
                <div><dt className="eyebrow">{t.events_filter_category}</dt><dd className="mt-1 flex flex-wrap gap-2">
                  {event.categories.map((c) => <Link key={c.slug} href={`/events?category=${c.slug}`} className="border border-line px-2 py-0.5 text-xs hover:border-accent hover:text-accent">{c.name}</Link>)}
                </dd></div>
              )}
              {event.tags.length > 0 && <div><dt className="eyebrow">Tags</dt><dd className="mt-1 text-muted">{event.tags.map((x) => `#${x.name}`).join("  ")}</dd></div>}
            </dl>
          </div>
        )}

        {allowed && visibleAlbums.length > 0 && (
          <nav aria-label={t.albums} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-6 sm:-mx-8 sm:px-8">
            <Link href={`/events/${event.slug}`} aria-current={!album ? "page" : undefined}
              className={cn("shrink-0 border px-4 py-2 font-display text-sm font-semibold uppercase tracking-wider", !album ? "border-accent bg-accent text-[#101010]" : "border-line hover:border-fg")}>
              {t.all_photos} <span className="opacity-60">{event.published_photo_count}</span>
            </Link>
            {visibleAlbums.map((a) => (
              <Link key={a.id} href={`/events/${event.slug}/${a.slug}`} aria-current={album?.id === a.id ? "page" : undefined}
                className={cn("shrink-0 border px-4 py-2 font-display text-sm font-semibold uppercase tracking-wider", album?.id === a.id ? "border-accent bg-accent text-[#101010]" : "border-line hover:border-fg")}>
                {a.title} <span className="opacity-60">{a.published_photo_count}</span>
              </Link>
            ))}
          </nav>
        )}

        <div className="py-6">
          {access === "locked" && <UnlockForm eventId={event.id} t={t} />}
          {(access === "login" || access === "denied") && (
            <div className="mx-auto max-w-md py-24 text-center">
              <Lock className="mx-auto size-8 text-accent" aria-hidden />
              <h2 className="mt-6 display-md">{t.private_title}</h2>
              <p className="mt-3 text-muted">{access === "denied" ? t.private_denied : t.private_body}</p>
              {access === "login" && <Link href={`/login?next=${encodeURIComponent(path)}`} className="mt-8 inline-block bg-accent px-8 py-3 font-display text-sm font-bold uppercase tracking-[0.14em] text-[#101010]">{t.sign_in}</Link>}
            </div>
          )}
          {allowed && page && (
            <>
              <EventViewTracker eventId={event.id} albumId={album?.id} />
              <Gallery
                initial={page}
                eventSlug={event.slug}
                albumSlug={album?.slug ?? null}
                title={title}
                layout={layout}
                t={t}
                locale={locale}
                download={d}
                canDownload={canDownload && (d.allowWeb || d.allowOriginal || access === "staff")}
                showExif={s.gallery.showExif}
                openPhotoId={openPhotoId ?? null}
              />
            </>
          )}
        </div>
      </div>
    </article>
  );
}
