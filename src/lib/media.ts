import "server-only";
import { getAdminClient } from "@/lib/supabase/clients";
import type { PhotoDTO } from "@/lib/types";

export const SIGNED_URL_TTL = 60 * 60 * 24; // 24h; page caches revalidate well before expiry

export type VariantRow = { kind: string; format: string; width: number; height: number; storage_path: string };
export type PhotoRow = {
  id: string;
  event_id: string;
  width: number | null;
  height: number | null;
  blur_data_url: string | null;
  dominant_color: string | null;
  title: string;
  caption: string;
  alt_text: string;
  taken_at: string | null;
  exif: unknown;
  photographer_id?: string | null;
  photo_variants: VariantRow[];
};

export const PHOTO_SELECT =
  "id, event_id, width, height, blur_data_url, dominant_color, title, caption, alt_text, taken_at, exif, photographer_id, photo_variants(kind, format, width, height, storage_path)";

/** Batch-sign every variant needed for a list of photos (one Storage API call). */
export async function signPaths(paths: string[], ttl = SIGNED_URL_TTL): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = [...new Set(paths)];
  for (let i = 0; i < unique.length; i += 500) {
    const chunk = unique.slice(i, i + 500);
    const { data, error } = await getAdminClient().storage.from("media").createSignedUrls(chunk, ttl);
    if (error || !data) continue;
    for (const item of data) if (item.signedUrl && item.path) out.set(item.path, item.signedUrl);
  }
  return out;
}

const ORDER = ["thumb", "sm", "md", "lg"];

export async function toPhotoDTOs(rows: PhotoRow[], photographerNames: Map<string, string> = new Map()): Promise<PhotoDTO[]> {
  const ready = rows.filter((r) => r.width && r.height && r.photo_variants?.length);
  const signed = await signPaths(ready.flatMap((r) => r.photo_variants.map((v) => v.storage_path)));
  return ready.map((r) => {
    const webp = r.photo_variants.filter((v) => v.format === "webp").sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    const avif = r.photo_variants.filter((v) => v.format === "avif").sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    const url = (v?: VariantRow) => (v ? signed.get(v.storage_path) ?? "" : "");
    const byKind = (k: string) => webp.find((v) => v.kind === k);
    const exif = r.exif && typeof r.exif === "object" ? (r.exif as Record<string, string | number>) : {};
    return {
      id: r.id,
      eventId: r.event_id,
      width: r.width!,
      height: r.height!,
      blur: r.blur_data_url ?? "",
      color: r.dominant_color ?? "#1c1c1c",
      title: r.title,
      caption: r.caption,
      alt: r.alt_text || r.title || r.caption || "",
      takenAt: r.taken_at,
      exif,
      photographer: r.photographer_id ? photographerNames.get(r.photographer_id) ?? null : null,
      thumb: url(byKind("thumb") ?? webp[0]),
      src: url(byKind("md") ?? webp.at(-1)),
      full: url(byKind("lg") ?? webp.at(-1)),
      srcSet: webp.filter((v) => signed.has(v.storage_path)).map((v) => `${signed.get(v.storage_path)} ${v.width}w`).join(", "),
      avifSrcSet: avif.filter((v) => signed.has(v.storage_path)).map((v) => `${signed.get(v.storage_path)} ${v.width}w`).join(", "),
    };
  });
}

export async function signedOgImage(photoId: string): Promise<string | null> {
  const db = getAdminClient();
  const { data } = await db.from("photo_variants").select("storage_path").eq("photo_id", photoId).eq("kind", "og").maybeSingle();
  if (!data) return null;
  const { data: s } = await db.storage.from("media").createSignedUrl(data.storage_path, 60 * 60 * 24 * 7);
  return s?.signedUrl ?? null;
}
