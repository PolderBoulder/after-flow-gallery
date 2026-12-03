"use server";
import { z } from "zod";
import { assertRole, HttpError } from "@/lib/auth";
import { createUserClient, getAdminClient } from "@/lib/supabase/clients";
import { invalidate, TAGS } from "@/lib/cache";
import { audit } from "@/lib/audit";
import { attempt } from "@/lib/form";
import { DEFAULT_SETTINGS, parseSettings, settingsSchema, type SiteSettings } from "@/lib/settings-schema";
import { cleanText } from "@/lib/utils";
import type { ActionResult } from "@/components/ui/action-form";

async function loadRawSettings(): Promise<SiteSettings> {
  const { data } = await getAdminClient().from("site_settings").select("data").eq("id", "site").single();
  return parseSettings(data?.data);
}

/**
 * Generic settings form handler. Inputs are named "section.field"; a hidden "__sections"
 * lists the sections present so unchecked checkboxes can be read as false.
 * Types are coerced from the defaults, and the merged result is validated by the zod schema.
 */
export async function saveSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const sections = String(fd.get("__sections") ?? "").split(",").filter((s) => s in DEFAULT_SETTINGS) as (keyof SiteSettings)[];
    if (!sections.length) throw new HttpError(400, "Nothing to save");
    const current = await loadRawSettings();
    const next = structuredClone(current) as Record<string, Record<string, unknown>>;
    for (const section of sections) {
      const defaults = DEFAULT_SETTINGS[section] as Record<string, unknown>;
      for (const [field, def] of Object.entries(defaults)) {
        const key = `${section}.${field}`;
        if (typeof def === "boolean") next[section][field] = fd.get(key) === "on";
        else if (!fd.has(key) && !fd.has(`${key}[]`)) continue;
        else if (typeof def === "number") next[section][field] = Number(fd.get(key));
        else if (Array.isArray(def)) next[section][field] = fd.getAll(`${key}[]`).map((v) => cleanText(v, 200)).filter(Boolean);
        else next[section][field] = cleanText(fd.get(key), 20000);
      }
    }
    const parsed = settingsSchema.safeParse(next);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new HttpError(400, `${issue.path.join(" → ")}: ${issue.message}`);
    }
    const db = await createUserClient();
    const { error } = await db.from("site_settings").update({ data: parsed.data, updated_by: user.id }).eq("id", "site");
    if (error) throw error;
    await audit(user, "settings.updated", "settings", "site", { sections });
    invalidate(TAGS.settings, TAGS.gallery);
  }, "Settings saved — live on the website now");
}

const HeroInput = z.object({ heroPhotoIds: z.array(z.uuid()).max(12) });

export async function saveHeroPhotos(input: z.input<typeof HeroInput>): Promise<{ ok: boolean; message: string }> {
  try {
    const user = await assertRole("admin");
    const { heroPhotoIds } = HeroInput.parse(input);
    const current = await loadRawSettings();
    current.home.heroPhotoIds = heroPhotoIds;
    const db = await createUserClient();
    const { error } = await db.from("site_settings").update({ data: current, updated_by: user.id }).eq("id", "site");
    if (error) throw error;
    await audit(user, "settings.hero_updated", "settings", "site", { count: heroPhotoIds.length });
    invalidate(TAGS.settings, TAGS.gallery);
    return { ok: true, message: "Hero photographs saved" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Save failed" };
  }
}

/** Logo upload → public branding bucket. */
export async function uploadLogo(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const current = await loadRawSettings();
    const db = await createUserClient();
    if (fd.get("remove") === "1") {
      current.brand.logoUrl = "";
    } else {
      const file = fd.get("logo");
      if (!(file instanceof File) || file.size === 0) throw new HttpError(400, "Choose an image");
      if (file.size > 5 * 1024 * 1024) throw new HttpError(400, "Logo must be under 5 MB");
      if (!["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(file.type)) throw new HttpError(400, "Use PNG, JPEG, WebP or SVG");
      const ext = file.type === "image/svg+xml" ? "svg" : file.type.split("/")[1];
      const path = `logo-${Date.now()}.${ext}`;
      const { error } = await db.storage.from("branding").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
      if (error) throw error;
      current.brand.logoUrl = db.storage.from("branding").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await db.from("site_settings").update({ data: current, updated_by: user.id }).eq("id", "site");
    if (error) throw error;
    await audit(user, "settings.logo_updated", "settings", "site");
    invalidate(TAGS.settings, TAGS.gallery);
  }, "Logo updated");
}

export async function resetAppearance(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const user = await assertRole("admin");
    const section = String(fd.get("section") ?? "") as "colors" | "fonts";
    if (!["colors", "fonts"].includes(section)) throw new HttpError(400, "Invalid section");
    const current = await loadRawSettings();
    (current as Record<string, unknown>)[section] = structuredClone(DEFAULT_SETTINGS[section]);
    const db = await createUserClient();
    await db.from("site_settings").update({ data: current, updated_by: user.id }).eq("id", "site");
    await audit(user, "settings.reset", "settings", section);
    invalidate(TAGS.settings, TAGS.gallery);
  }, "Restored the brand defaults");
}
