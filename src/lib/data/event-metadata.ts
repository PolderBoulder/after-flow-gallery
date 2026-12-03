import "server-only";
import type { Metadata } from "next";
import { getEventBySlug } from "./public";
import { getSettings } from "@/lib/settings";

/** Metadata for event / album / photo pages. Only open (public|unlisted, published, no password) events expose an OG image. */
export async function eventMetadata(slug: string, opts: { albumSlug?: string; photoId?: string } = {}): Promise<Metadata> {
  const [event, s] = await Promise.all([getEventBySlug(slug), getSettings()]);
  if (!event || event.status !== "published" || event.visibility === "private") return { title: "Not found", robots: { index: false } };
  const album = opts.albumSlug ? event.albums.find((a) => a.slug === opts.albumSlug && a.is_published) : undefined;
  const open = !event.is_password_protected;
  const title = album ? `${album.title} — ${event.seo_title || event.title}` : event.seo_title || event.title;
  const description = (album?.description || event.seo_description || event.description || s.brand.tagline).slice(0, 200);
  const path = `/events/${event.slug}${album ? `/${album.slug}` : ""}${opts.photoId ? `/photos/${opts.photoId}` : ""}`;
  const ogPhoto = opts.photoId ?? album?.cover_photo_id ?? event.cover_photo_id;
  const images = open && ogPhoto ? [{ url: `/api/og/${ogPhoto}` }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: event.visibility === "public" && open ? undefined : { index: false, follow: false },
    openGraph: { type: "website", title, description, url: path, siteName: s.brand.name, images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images: images?.map((i) => i.url) },
  };
}
