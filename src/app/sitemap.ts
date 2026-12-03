import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { getPublicClient } from "@/lib/supabase/clients";

export const revalidate = 3600;

/** Only public, published, non-password events and their published albums are listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicEnv.siteUrl;
  const { data } = await getPublicClient().from("events")
    .select("slug, updated_at, albums(slug, is_published, deleted_at)")
    .eq("status", "published").eq("visibility", "public").eq("is_password_protected", false).is("deleted_at", null).limit(5000);
  const statics = ["", "/events", "/about", "/contact", "/privacy"].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const }));
  const events = (data ?? []).flatMap((e) => [
    { url: `${base}/events/${e.slug}`, lastModified: e.updated_at },
    ...(e.albums ?? []).filter((a) => a.is_published && !a.deleted_at).map((a) => ({ url: `${base}/events/${e.slug}/${a.slug}`, lastModified: e.updated_at })),
  ]);
  return [...statics, ...events];
}
