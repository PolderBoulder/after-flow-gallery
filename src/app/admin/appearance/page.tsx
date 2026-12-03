import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { PageHeader, Section } from "@/components/ui/primitives";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { BoolSetting, ColorSetting, SelectSetting, SettingsForm, TextSetting } from "@/components/admin/settings-fields";
import { resetAppearance, uploadLogo } from "@/app/admin/actions/settings";
import { Logo } from "@/components/brand/logo";

export const metadata = { title: "Website Appearance" };

const FONTS: [string, string][] = [["space-grotesk", "Space Grotesk"], ["montserrat", "Montserrat"], ["inter", "Inter"]];

export default async function AppearancePage() {
  await requireRole("admin");
  const s = await getSettings();
  const db = await createUserClient();
  const { data: events } = await db.from("events").select("id, title").eq("status", "published").is("deleted_at", null).order("event_date", { ascending: false }).limit(200);

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader eyebrow="Brand" title="Website Appearance">Changes go live immediately — no redeploy.</PageHeader>

      <Section title="Brand">
        <div className="mb-6 flex items-center gap-6 border border-line bg-bg p-6">
          <Logo text={s.brand.logoText} imageUrl={s.brand.logoUrl || undefined} className="text-4xl" />
          <span className="text-sm text-muted">{s.brand.tagline}</span>
        </div>
        <SettingsForm sections={["brand"]}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextSetting name="brand.name" label="Brand name" value={s.brand.name} />
            <TextSetting name="brand.logoText" label="Logo text" value={s.brand.logoText} hint="Rendered as a typographic logo with an accent full stop." />
            <TextSetting name="brand.tagline" label="Primary tagline" value={s.brand.tagline} />
            <TextSetting name="brand.secondaryTagline" label="Secondary tagline" value={s.brand.secondaryTagline} />
            <input type="hidden" name="brand.logoUrl" value={s.brand.logoUrl} />
          </div>
        </SettingsForm>
        <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-line pt-6">
          <ActionForm action={uploadLogo} className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">Logo image (optional)</span>
              <input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="text-sm" />
            </label>
            <SubmitButton variant="secondary" pendingText="Uploading…">Upload logo</SubmitButton>
          </ActionForm>
          {s.brand.logoUrl && (
            <ActionForm action={uploadLogo}><input type="hidden" name="remove" value="1" /><SubmitButton variant="ghost">Use text logo</SubmitButton></ActionForm>
          )}
        </div>
      </Section>

      <Section title="Colours & fonts" actions={
        <div className="flex gap-2">
          <ActionForm action={resetAppearance}><input type="hidden" name="section" value="colors" /><SubmitButton variant="ghost" pendingText="…">Reset colours</SubmitButton></ActionForm>
          <ActionForm action={resetAppearance}><input type="hidden" name="section" value="fonts" /><SubmitButton variant="ghost" pendingText="…">Reset fonts</SubmitButton></ActionForm>
        </div>
      }>
        <SettingsForm sections={["colors", "fonts"]}>
          <div className="grid gap-4 sm:grid-cols-3">
            <ColorSetting name="colors.background" label="Background" value={s.colors.background} />
            <ColorSetting name="colors.surface" label="Surface" value={s.colors.surface} />
            <ColorSetting name="colors.text" label="Text" value={s.colors.text} />
            <ColorSetting name="colors.muted" label="Secondary text" value={s.colors.muted} />
            <ColorSetting name="colors.accent" label="Accent" value={s.colors.accent} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectSetting name="fonts.display" label="Headline font" value={s.fonts.display} options={FONTS} />
            <SelectSetting name="fonts.body" label="Body font" value={s.fonts.body} options={FONTS} />
          </div>
          <p className="text-xs text-muted">Keep enough contrast between text and background (WCAG AA: 4.5:1 for body text).</p>
        </SettingsForm>
      </Section>

      <Section title="Homepage" description="Hero photographs can be chosen on the Featured Content page.">
        <SettingsForm sections={["home"]}>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectSetting name="home.heroMode" label="Hero" value={s.home.heroMode} options={[
              ["latest_event", "Latest / featured event cover"], ["manual", "Manually selected photo"],
              ["featured", "Automatically from featured photos"], ["rotating", "Rotating slideshow"],
            ]} />
            <SelectSetting name="home.featuredEventId" label="Featured event" value={s.home.featuredEventId} options={[["", "Automatic (featured flag / latest)"], ...(events ?? []).map((e) => [e.id, e.title] as [string, string])]} />
          </div>
          <div className="grid gap-1 sm:grid-cols-2">
            <BoolSetting name="home.showFeaturedEvent" label="Show featured event" value={s.home.showFeaturedEvent} />
            <BoolSetting name="home.showLatestEvents" label="Show latest events" value={s.home.showLatestEvents} />
            <BoolSetting name="home.showRecentPhotos" label="Show recently uploaded photos" value={s.home.showRecentPhotos} />
            <BoolSetting name="home.showFeaturedPhotos" label="Show featured photographs" value={s.home.showFeaturedPhotos} />
            <BoolSetting name="home.showArchive" label="Show event archive" value={s.home.showArchive} />
          </div>
        </SettingsForm>
      </Section>

      <Section title="Galleries & downloads" description="Defaults for every event; each event can override them.">
        <SettingsForm sections={["gallery", "downloads"]}>
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectSetting name="gallery.defaultLayout" label="Default layout" value={s.gallery.defaultLayout} options={[["justified", "Justified rows"], ["masonry", "Masonry"], ["grid", "Classic grid"], ["editorial", "Full-width editorial"], ["slideshow", "Slideshow"]]} />
            <TextSetting name="gallery.pageSize" label="Photos per page" type="number" value={s.gallery.pageSize} />
            <TextSetting name="downloads.zipMaxPhotos" label="Max photos per ZIP" type="number" value={s.downloads.zipMaxPhotos} />
          </div>
          <BoolSetting name="gallery.showExif" label="Show camera info (EXIF) in the viewer" value={s.gallery.showExif} />
          <div className="grid gap-1 sm:grid-cols-2">
            <BoolSetting name="downloads.allowDownloads" label="Allow downloads" value={s.downloads.allowDownloads} />
            <BoolSetting name="downloads.allowWeb" label="Web-resolution downloads" value={s.downloads.allowWeb} />
            <BoolSetting name="downloads.allowOriginal" label="Original-resolution downloads" value={s.downloads.allowOriginal} />
            <BoolSetting name="downloads.allowAlbumZip" label="Complete album downloads (ZIP)" value={s.downloads.allowAlbumZip} />
            <BoolSetting name="downloads.allowEventZip" label="Complete event downloads (ZIP)" value={s.downloads.allowEventZip} />
          </div>
        </SettingsForm>
      </Section>

      <Section title="Social media">
        <SettingsForm sections={["social"]}>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["instagram", "facebook", "tiktok", "youtube", "x", "linkedin"] as const).map((k) => (
              <TextSetting key={k} name={`social.${k}`} label={k === "x" ? "X / Twitter" : k[0].toUpperCase() + k.slice(1)} value={s.social[k]} type="url" />
            ))}
          </div>
        </SettingsForm>
      </Section>

      <Section title="Contact, about & footer">
        <SettingsForm sections={["contact", "about", "footer"]}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextSetting name="contact.email" label="Contact email" type="email" value={s.contact.email} />
            <TextSetting name="contact.phone" label="Phone" value={s.contact.phone} />
            <TextSetting name="contact.address" label="Address" value={s.contact.address} />
            <TextSetting name="contact.intro" label="Contact page intro" value={s.contact.intro} />
            <TextSetting name="about.title" label="About headline" value={s.about.title} />
            <TextSetting name="footer.copyright" label="Copyright holder" value={s.footer.copyright} />
          </div>
          <TextSetting name="about.body" label="About text" value={s.about.body} long hint="Blank lines start new paragraphs." />
          <TextSetting name="footer.text" label="Footer text" value={s.footer.text} />
        </SettingsForm>
      </Section>
    </div>
  );
}
