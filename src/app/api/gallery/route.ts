import { canSeePhotos, loadGalleryContext } from "@/lib/data/gallery-context";
import { listEventPhotos } from "@/lib/data/public";
import { getSettings } from "@/lib/settings";
import { handle, json } from "@/lib/http";
import { clampInt } from "@/lib/utils";

export const runtime = "nodejs";

/** Paginated photos for infinite scroll. Access is re-resolved on every request. */
export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  const eventSlug = url.searchParams.get("event") ?? "";
  const albumSlug = url.searchParams.get("album");
  const ctx = await loadGalleryContext(eventSlug, albumSlug);
  if (!ctx || !canSeePhotos(ctx.access)) return json({ error: "Not found" }, 404);
  const settings = await getSettings();
  const limit = clampInt(url.searchParams.get("limit"), 1, 120, settings.gallery.pageSize);
  const offset = clampInt(url.searchParams.get("offset"), 0, 1_000_000, 0);
  const page = await listEventPhotos(ctx.event.id, ctx.album?.id ?? null, offset, limit, ctx.access);
  return json(page, { headers: { "Cache-Control": ctx.access === "open" ? "public, max-age=60, s-maxage=300" : "private, no-store" } });
});
