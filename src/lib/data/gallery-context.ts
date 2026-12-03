import "server-only";
import { getEventBySlug, type EventDetail } from "./public";
import { canSeePhotos, resolveEventAccess, type AccessKind } from "./access";

export type GalleryContext = {
  event: EventDetail;
  access: AccessKind;
  album: EventDetail["albums"][number] | null;
};

/** Resolve event (+ optional album) by slug together with the visitor's access level. */
export async function loadGalleryContext(eventSlug: string, albumSlug?: string | null): Promise<GalleryContext | null> {
  const event = await getEventBySlug(eventSlug);
  if (!event) return null;
  const access = await resolveEventAccess(event);
  if (access === "notfound") return null;
  let album: GalleryContext["album"] = null;
  if (albumSlug) {
    album = event.albums.find((a) => a.slug === albumSlug && (a.is_published || access === "staff")) ?? null;
    if (!album) return null;
  }
  return { event, access, album };
}

export { canSeePhotos };
