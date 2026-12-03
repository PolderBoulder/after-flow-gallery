import "server-only";
import { unstable_cache } from "next/cache";
import { getPublicClient } from "@/lib/supabase/clients";
import { DEFAULT_SETTINGS, parseSettings, type SiteSettings } from "@/lib/settings-schema";
import { TAGS } from "@/lib/cache";

async function loadSettings(): Promise<SiteSettings> {
  try {
    const { data, error } = await getPublicClient().from("site_settings").select("data").eq("id", "site").maybeSingle();
    if (error || !data) return DEFAULT_SETTINGS;
    return parseSettings(data.data);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const getSettings = unstable_cache(loadSettings, ["site-settings"], {
  tags: [TAGS.settings],
  revalidate: 3600,
});

export { type SiteSettings };
