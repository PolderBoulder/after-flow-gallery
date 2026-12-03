import "server-only";
import { getAdminClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";

type Kind = "page_view" | "event_view" | "photo_view" | "download" | "zip_download" | "share";

export function deviceFromUA(ua: string | null): "" | "mobile" | "tablet" | "desktop" {
  if (!ua) return "";
  if (/ipad|tablet/i.test(ua)) return "tablet";
  if (/mobi|android|iphone/i.test(ua)) return "mobile";
  return "desktop";
}

/** Cookieless, IP-less event counting. No-op when analytics is disabled in Settings. */
export async function track(kind: Kind, opts: { eventId?: string | null; albumId?: string | null; photoId?: string | null; path?: string; referrer?: string | null; ua?: string | null }) {
  try {
    const settings = await getSettings();
    if (!settings.privacy.analyticsEnabled) return;
    let referrerHost = "";
    try { referrerHost = opts.referrer ? new URL(opts.referrer).host.slice(0, 120) : ""; } catch { /* ignore */ }
    await getAdminClient().from("analytics_events").insert({
      kind,
      event_id: opts.eventId ?? null,
      album_id: opts.albumId ?? null,
      photo_id: opts.photoId ?? null,
      path: (opts.path ?? "").slice(0, 300),
      referrer_host: referrerHost,
      device: deviceFromUA(opts.ua ?? null),
    });
  } catch (e) {
    console.error("analytics", e);
  }
}
