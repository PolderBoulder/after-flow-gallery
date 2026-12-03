import { z } from "zod";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour like #D4FF00");
const url = z.union([z.literal(""), z.url()]).default("");

export const FONT_OPTIONS = ["space-grotesk", "montserrat", "inter"] as const;
export const HERO_MODES = ["latest_event", "manual", "featured", "rotating"] as const;
export const GALLERY_LAYOUTS = ["justified", "masonry", "grid", "editorial", "slideshow"] as const;
export const LOCALES = ["en", "nl"] as const;

export const settingsSchema = z.object({
  brand: z.object({
    name: z.string().min(1).max(80).default("After-FLOW Gallery"),
    logoText: z.string().min(1).max(40).default("AFTER-FLOW"),
    logoUrl: z.string().default(""),
    tagline: z.string().max(140).default("The moment ends. The memories flow."),
    secondaryTagline: z.string().max(140).default("Upload. Publish. Relive."),
  }).prefault({}),
  colors: z.object({
    background: hex.default("#101010"),
    surface: hex.default("#1C1C1C"),
    text: hex.default("#F5F5F5"),
    muted: hex.default("#A0A0A0"),
    accent: hex.default("#D4FF00"),
  }).prefault({}),
  fonts: z.object({
    display: z.enum(FONT_OPTIONS).default("space-grotesk"),
    body: z.enum(FONT_OPTIONS).default("inter"),
  }).prefault({}),
  home: z.object({
    heroMode: z.enum(HERO_MODES).default("latest_event"),
    heroPhotoIds: z.array(z.uuid()).max(12).default([]),
    featuredEventId: z.union([z.uuid(), z.literal("")]).default(""),
    showFeaturedEvent: z.boolean().default(true),
    showLatestEvents: z.boolean().default(true),
    showRecentPhotos: z.boolean().default(true),
    showFeaturedPhotos: z.boolean().default(true),
    showArchive: z.boolean().default(true),
  }).prefault({}),
  gallery: z.object({
    defaultLayout: z.enum(GALLERY_LAYOUTS).default("justified"),
    pageSize: z.number().int().min(12).max(120).default(48),
    showExif: z.boolean().default(true),
  }).prefault({}),
  social: z.object({
    instagram: url, facebook: url, tiktok: url, youtube: url, x: url, linkedin: url,
  }).prefault({}),
  contact: z.object({
    email: z.union([z.literal(""), z.email()]).default(""),
    phone: z.string().max(40).default(""),
    address: z.string().max(300).default(""),
    intro: z.string().max(1000).default("Questions, bookings or a photo you want removed? Get in touch."),
  }).prefault({}),
  footer: z.object({
    text: z.string().max(500).default("A premium digital after-event experience."),
    copyright: z.string().max(200).default("After-FLOW Gallery"),
  }).prefault({}),
  about: z.object({
    title: z.string().max(160).default("Relive every moment."),
    body: z.string().max(8000).default(
      "After-FLOW Gallery is the place where events live on. Every photograph is carefully processed and published so you can relive the night, find yourself in the crowd and share the moment with the people who were there.\n\nThe moment ends. The memories flow.",
    ),
  }).prefault({}),
  downloads: z.object({
    allowDownloads: z.boolean().default(false),
    allowWeb: z.boolean().default(true),
    allowOriginal: z.boolean().default(false),
    allowAlbumZip: z.boolean().default(false),
    allowEventZip: z.boolean().default(false),
    zipMaxPhotos: z.number().int().min(1).max(2000).default(500),
  }).prefault({}),
  publishing: z.object({
    mode: z.enum(["auto", "manual"]).default("auto"),
  }).prefault({}),
  images: z.object({
    quality: z.number().int().min(50).max(95).default(82),
    avif: z.boolean().default(false),
    largeSize: z.number().int().min(1600).max(4096).default(2400),
  }).prefault({}),
  uploads: z.object({
    concurrency: z.number().int().min(1).max(8).default(3),
    maxFileMb: z.number().int().min(1).max(100).default(100),
  }).prefault({}),
  privacy: z.object({
    analyticsEnabled: z.boolean().default(true),
    trashRetentionDays: z.number().int().min(1).max(365).default(30),
    analyticsRetentionDays: z.number().int().min(30).max(1095).default(395),
    policyText: z.string().max(20000).default(""),
  }).prefault({}),
  i18n: z.object({
    defaultLocale: z.enum(LOCALES).default("en"),
    enabledLocales: z.array(z.enum(LOCALES)).min(1).default(["en", "nl"]),
  }).prefault({}),
});

export type SiteSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: SiteSettings = settingsSchema.parse({});

/** Parse stored JSON leniently: invalid sections fall back to defaults instead of breaking the site. */
export function parseSettings(raw: unknown): SiteSettings {
  const parsed = settingsSchema.safeParse(raw ?? {});
  if (parsed.success) return parsed.data;
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(settingsSchema.shape)) {
    const section = settingsSchema.shape[key as keyof typeof settingsSchema.shape];
    const r = section.safeParse(obj[key] ?? {});
    out[key] = r.success ? r.data : section.parse({});
  }
  return out as SiteSettings;
}
