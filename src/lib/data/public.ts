import "server-only";
import { unstable_cache } from "next/cache";
import { getAdminClient, getPublicClient } from "@/lib/supabase/clients";
import { PHOTO_SELECT, toPhotoDTOs, type PhotoRow } from "@/lib/media";
import { TAGS } from "@/lib/cache";
import { getSettings } from "@/lib/settings";
import type { DownloadPolicy, EventCard, PhotoDTO } from "@/lib/types";
import type { AccessKind } from "./access";

const CACHE = { revalidate: 3600 };

// ---------------------------------------------------------------------------
// Event cards / listings
// ---------------------------------------------------------------------------
type EventRowForCard = {
  id: string; slug: string; title: string; event_date: string | null; end_date: string | null; location: string;
  published_photo_count: number; is_featured: boolean; is_password_protected: boolean; cover_photo_id: string | null;
  event_categories?: { categories: { name: string; slug: string } | null }[];
};

const CARD_SELECT =
  "id, slug, title, event_date, end_date, location, published_photo_count, is_featured, is_password_protected, cover_photo_id, event_categories(categories(name, slug))";

async function coversFor(rows: EventRowForCard[]): Promise<Map<string, PhotoDTO>> {
  const ids = rows.map((r) => r.cover_photo_id).filter((x): x is string => !!x);
  if (!ids.length) return new Map();
  // Covers are shown even for password-protected events (title + cover is the invitation to unlock).
  const { data } = await getAdminClient()
    .from("photos").select(PHOTO_SELECT).in("id", ids).eq("status", "ready").is("deleted_at", null);
  const dtos = await toPhotoDTOs((data ?? []) as PhotoRow[]);
  return new Map(dtos.map((d) => [d.id, d]));
}

async function toCards(rows: EventRowForCard[]): Promise<EventCard[]> {
  const covers = await coversFor(rows);
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    date: r.event_date,
    endDate: r.end_date,
    location: r.location,
    photoCount: r.published_photo_count,
    isFeatured: r.is_featured,
    isPasswordProtected: r.is_password_protected,
    categories: (r.event_categories ?? []).map((ec) => ec.categories).filter((c): c is { name: string; slug: string } => !!c),
    cover: r.cover_photo_id ? covers.get(r.cover_photo_id) ?? null : null,
  }));
}

export type EventListQuery = { q?: string; year?: string; category?: string; location?: string; photographer?: string; month?: string; sort?: string };

async function _listEvents(query: EventListQuery): Promise<EventCard[]> {
  const db = getPublicClient();
  let ids: string[] | null = null;
  if (query.q?.trim()) {
    const { data } = await db.rpc("search_events", { p_query: query.q.trim().slice(0, 100) });
    ids = (data ?? []).map((e) => e.id);
    if (!ids.length) return [];
  }
  if (query.category) {
    const { data } = await db.from("event_categories").select("event_id, categories!inner(slug)").eq("categories.slug", query.category);
    const cat = (data ?? []).map((d) => d.event_id);
    ids = ids ? ids.filter((i) => cat.includes(i)) : cat;
    if (!ids.length) return [];
  }
  if (query.photographer) {
    const { data } = await db.from("event_photographers").select("event_id, photographers!inner(slug)").eq("photographers.slug", query.photographer);
    const ph = (data ?? []).map((d) => d.event_id);
    ids = ids ? ids.filter((i) => ph.includes(i)) : ph;
    if (!ids.length) return [];
  }
  let req = db.from("events").select(CARD_SELECT)
    .eq("status", "published").eq("visibility", "public").is("deleted_at", null);
  if (ids) req = req.in("id", ids);
  if (query.year && /^\d{4}$/.test(query.year)) {
    if (query.month && /^(0?[1-9]|1[0-2])$/.test(query.month)) {
      const m = Number(query.month);
      const start = `${query.year}-${String(m).padStart(2, "0")}-01`;
      const end = m === 12 ? `${Number(query.year) + 1}-01-01` : `${query.year}-${String(m + 1).padStart(2, "0")}-01`;
      req = req.gte("event_date", start).lt("event_date", end);
    } else {
      req = req.gte("event_date", `${query.year}-01-01`).lte("event_date", `${query.year}-12-31`);
    }
  }
  if (query.location) req = req.ilike("location", `%${query.location.replace(/[%_]/g, "")}%`);
  switch (query.sort) {
    case "oldest": req = req.order("event_date", { ascending: true, nullsFirst: false }); break;
    case "title": req = req.order("title", { ascending: true }); break;
    case "photos": req = req.order("published_photo_count", { ascending: false }); break;
    default: req = req.order("event_date", { ascending: false, nullsFirst: false });
  }
  const { data } = await req.limit(200);
  return toCards((data ?? []) as EventRowForCard[]);
}

export const listEvents = unstable_cache(_listEvents, ["list-events"], { tags: [TAGS.gallery], ...CACHE });

export const listFilterOptions = unstable_cache(
  async () => {
    const db = getPublicClient();
    const [{ data: events }, { data: cats }, { data: phs }] = await Promise.all([
      db.from("events").select("event_date, location").eq("status", "published").eq("visibility", "public").is("deleted_at", null),
      db.from("categories").select("name, slug").order("position"),
      db.from("photographers").select("name, slug").order("name"),
    ]);
    const years = [...new Set((events ?? []).map((e) => e.event_date?.slice(0, 4)).filter(Boolean) as string[])].sort().reverse();
    const locations = [...new Set((events ?? []).map((e) => e.location.trim()).filter(Boolean))].sort();
    return { years, locations, categories: cats ?? [], photographers: phs ?? [] };
  },
  ["filter-options"],
  { tags: [TAGS.gallery], ...CACHE },
);

// ---------------------------------------------------------------------------
// Event detail
// ---------------------------------------------------------------------------
export type EventDetail = {
  id: string; slug: string; title: string; event_date: string | null; end_date: string | null; location: string;
  description: string; credits: string; status: string; visibility: string; is_password_protected: boolean;
  is_featured: boolean; gallery_layout: string | null; seo_title: string; seo_description: string;
  cover_photo_id: string | null; published_photo_count: number; deleted_at: string | null; updated_at: string;
  albums: { id: string; slug: string; title: string; description: string; cover_photo_id: string | null; position: number; published_photo_count: number; is_published: boolean }[];
  categories: { name: string; slug: string }[];
  tags: { name: string; slug: string }[];
  photographers: { id: string; name: string; slug: string; website: string | null; instagram: string | null }[];
  download: DownloadPolicy;
};

async function _getEventBySlug(slug: string): Promise<EventDetail | null> {
  const { data: e } = await getAdminClient()
    .from("events")
    .select(`id, slug, title, event_date, end_date, location, description, credits, status, visibility, is_password_protected,
      is_featured, gallery_layout, seo_title, seo_description, cover_photo_id, published_photo_count, deleted_at, updated_at,
      albums(id, slug, title, description, cover_photo_id, position, published_photo_count, is_published, deleted_at),
      event_categories(categories(name, slug)), event_tags(tags(name, slug)),
      event_photographers(photographers(id, name, slug, website, instagram)),
      download_policies(allow_downloads, allow_web, allow_original, allow_album_zip, allow_event_zip)`)
    .eq("slug", slug).is("deleted_at", null).maybeSingle();
  if (!e) return null;
  const settings = await getSettings();
  const dp = Array.isArray(e.download_policies) ? e.download_policies[0] : e.download_policies;
  const d = settings.downloads;
  return {
    ...e,
    albums: (e.albums ?? []).filter((a) => !a.deleted_at).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)),
    categories: (e.event_categories ?? []).map((x) => x.categories).filter(Boolean) as EventDetail["categories"],
    tags: (e.event_tags ?? []).map((x) => x.tags).filter(Boolean) as EventDetail["tags"],
    photographers: (e.event_photographers ?? []).map((x) => x.photographers).filter(Boolean) as EventDetail["photographers"],
    download: {
      allowDownloads: dp?.allow_downloads ?? d.allowDownloads,
      allowWeb: dp?.allow_web ?? d.allowWeb,
      allowOriginal: dp?.allow_original ?? d.allowOriginal,
      allowAlbumZip: dp?.allow_album_zip ?? d.allowAlbumZip,
      allowEventZip: dp?.allow_event_zip ?? d.allowEventZip,
    },
  };
}

export const getEventBySlug = unstable_cache(_getEventBySlug, ["event-by-slug"], { tags: [TAGS.gallery], ...CACHE });

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------
export type PhotoPage = { photos: PhotoDTO[]; nextOffset: number | null; total: number };

async function photographerNames(): Promise<Map<string, string>> {
  const { data } = await getPublicClient().from("photographers").select("id, name");
  return new Map((data ?? []).map((p) => [p.id, p.name]));
}

async function _listEventPhotos(eventId: string, albumId: string | null, offset: number, limit: number, open: boolean): Promise<PhotoPage> {
  // Open galleries go through the anon client so RLS double-checks visibility.
  const db = open ? getPublicClient() : getAdminClient();
  let rows: PhotoRow[] = [];
  let total = 0;
  if (albumId) {
    const { data, count } = await db
      .from("album_photos")
      .select(`position, photos!inner(${PHOTO_SELECT}, status, is_published, deleted_at)`, { count: "exact" })
      .eq("album_id", albumId)
      .eq("photos.status", "ready").eq("photos.is_published", true).is("photos.deleted_at", null)
      .order("position").order("added_at").order("photo_id")
      .range(offset, offset + limit - 1);
    rows = (data ?? []).map((d) => d.photos as unknown as PhotoRow);
    total = count ?? 0;
  } else {
    const { data, count } = await db
      .from("photos")
      .select(PHOTO_SELECT, { count: "exact" })
      .eq("event_id", eventId).eq("status", "ready").eq("is_published", true).is("deleted_at", null)
      .order("position").order("taken_at", { nullsFirst: false }).order("created_at").order("id")
      .range(offset, offset + limit - 1);
    rows = (data ?? []) as PhotoRow[];
    total = count ?? 0;
  }
  const photos = await toPhotoDTOs(rows, await photographerNames());
  const next = offset + limit < total ? offset + limit : null;
  return { photos, nextOffset: next, total };
}

const _listEventPhotosCached = unstable_cache(
  (eventId: string, albumId: string | null, offset: number, limit: number) => _listEventPhotos(eventId, albumId, offset, limit, true),
  ["event-photos"],
  { tags: [TAGS.gallery], ...CACHE },
);

export async function listEventPhotos(eventId: string, albumId: string | null, offset: number, limit: number, access: AccessKind) {
  if (access === "open") return _listEventPhotosCached(eventId, albumId, offset, limit);
  return _listEventPhotos(eventId, albumId, offset, limit, false);
}

/** Single photo for share pages; caller must have resolved access to its event. */
export async function getPhotoForEvent(eventId: string, photoId: string): Promise<PhotoDTO | null> {
  const { data } = await getAdminClient()
    .from("photos").select(PHOTO_SELECT)
    .eq("id", photoId).eq("event_id", eventId).eq("status", "ready").eq("is_published", true).is("deleted_at", null)
    .maybeSingle();
  if (!data) return null;
  const [dto] = await toPhotoDTOs([data as PhotoRow], await photographerNames());
  return dto ?? null;
}

/** Position of a photo in the event gallery (for counters on share pages). */
export async function photoIndexInEvent(eventId: string, photoId: string): Promise<number> {
  const { data } = await getAdminClient()
    .from("photos").select("id")
    .eq("event_id", eventId).eq("status", "ready").eq("is_published", true).is("deleted_at", null)
    .order("position").order("taken_at", { nullsFirst: false }).order("created_at").order("id").limit(5000);
  return (data ?? []).findIndex((p) => p.id === photoId);
}

// ---------------------------------------------------------------------------
// Homepage
// ---------------------------------------------------------------------------
async function openPhotos(filter: "recent" | "featured", limit: number): Promise<(PhotoDTO & { eventSlug: string; eventTitle: string })[]> {
  const db = getPublicClient();
  let req = db.from("photos").select(`${PHOTO_SELECT}, events!photos_event_id_fkey!inner(slug, title)`)
    .eq("status", "ready").eq("is_published", true).is("deleted_at", null);
  if (filter === "featured") req = req.eq("is_featured", true);
  const { data } = await req.order(filter === "featured" ? "updated_at" : "created_at", { ascending: false }).limit(limit);
  const rows = (data ?? []) as unknown as (PhotoRow & { events: { slug: string; title: string } })[];
  const dtos = await toPhotoDTOs(rows);
  const meta = new Map(rows.map((r) => [r.id, r.events]));
  return dtos.map((d) => ({ ...d, eventSlug: meta.get(d.id)?.slug ?? "", eventTitle: meta.get(d.id)?.title ?? "" }));
}

async function _getHomeData() {
  const settings = await getSettings();
  const db = getPublicClient();
  const [latest, recent, featured, archiveRows] = await Promise.all([
    db.from("events").select(CARD_SELECT).eq("status", "published").eq("visibility", "public").is("deleted_at", null)
      .order("event_date", { ascending: false, nullsFirst: false }).limit(7),
    openPhotos("recent", 12),
    openPhotos("featured", 12),
    db.from("events").select("id, slug, title, event_date, location, published_photo_count")
      .eq("status", "published").eq("visibility", "public").is("deleted_at", null)
      .order("event_date", { ascending: false, nullsFirst: false }).limit(200),
  ]);
  const latestCards = await toCards((latest.data ?? []) as EventRowForCard[]);

  let featuredEvent: EventCard | null = null;
  if (settings.home.featuredEventId) {
    const { data } = await db.from("events").select(CARD_SELECT).eq("id", settings.home.featuredEventId)
      .eq("status", "published").in("visibility", ["public", "unlisted"]).is("deleted_at", null).maybeSingle();
    if (data) featuredEvent = (await toCards([data as EventRowForCard]))[0];
  }
  if (!featuredEvent) {
    const { data } = await db.from("events").select(CARD_SELECT).eq("is_featured", true).eq("status", "published")
      .eq("visibility", "public").is("deleted_at", null).order("event_date", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
    if (data) featuredEvent = (await toCards([data as EventRowForCard]))[0];
  }
  featuredEvent ??= latestCards[0] ?? null;

  // Hero
  let hero: PhotoDTO[] = [];
  const mode = settings.home.heroMode;
  if ((mode === "manual" || mode === "rotating") && settings.home.heroPhotoIds.length) {
    const { data } = await db.from("photos").select(PHOTO_SELECT).in("id", settings.home.heroPhotoIds)
      .eq("status", "ready").eq("is_published", true).is("deleted_at", null);
    const dtos = await toPhotoDTOs((data ?? []) as PhotoRow[]);
    hero = settings.home.heroPhotoIds.map((id) => dtos.find((d) => d.id === id)).filter((d): d is PhotoDTO => !!d);
  }
  if (!hero.length && (mode === "featured" || mode === "rotating")) hero = featured.slice(0, mode === "rotating" ? 6 : 1);
  if (!hero.length && featuredEvent?.cover) hero = [featuredEvent.cover];
  if (!hero.length && latestCards[0]?.cover) hero = [latestCards[0].cover];
  if (!hero.length && recent[0]) hero = [recent[0]];
  if (mode !== "rotating") hero = hero.slice(0, 1);

  const archive = new Map<string, { slug: string; title: string; date: string | null; location: string; count: number }[]>();
  for (const e of archiveRows.data ?? []) {
    const y = e.event_date?.slice(0, 4) ?? "Undated";
    if (!archive.has(y)) archive.set(y, []);
    archive.get(y)!.push({ slug: e.slug, title: e.title, date: e.event_date, location: e.location, count: e.published_photo_count });
  }

  return {
    hero,
    featuredEvent,
    latestEvents: latestCards.filter((c) => c.id !== featuredEvent?.id).slice(0, 6),
    recentPhotos: recent,
    featuredPhotos: featured,
    archive: [...archive.entries()].map(([year, events]) => ({ year, events })),
  };
}

export const getHomeData = unstable_cache(_getHomeData, ["home-data"], { tags: [TAGS.gallery, TAGS.settings], ...CACHE });

export async function searchAll(q: string) {
  const query = q.trim().slice(0, 100);
  if (!query) return { events: [] as EventCard[], albums: [] as { title: string; slug: string; eventSlug: string; eventTitle: string; count: number }[] };
  const events = await listEvents({ q: query });
  const { data: albums } = await getPublicClient()
    .from("albums").select("title, slug, published_photo_count, events!inner(slug, title, visibility, status)")
    .ilike("title", `%${query.replace(/[%_]/g, "")}%`).eq("is_published", true).is("deleted_at", null)
    .eq("events.visibility", "public").limit(24);
  return {
    events,
    albums: (albums ?? []).map((a) => {
      const ev = a.events as unknown as { slug: string; title: string };
      return { title: a.title, slug: a.slug, eventSlug: ev.slug, eventTitle: ev.title, count: a.published_photo_count };
    }),
  };
}
