import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PageHeader, Section } from "@/components/ui/primitives";
import { BoolSetting, SelectSetting, SettingsForm, TextSetting } from "@/components/admin/settings-fields";
import { Checkbox } from "@/components/ui/primitives";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireRole("admin");
  const s = await getSettings();
  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader eyebrow="System" title="Settings" />

      <Section title="Publishing" description="Each event can override this.">
        <SettingsForm sections={["publishing"]}>
          <SelectSetting name="publishing.mode" label="New photographs" value={s.publishing.mode} options={[
            ["auto", "Mode A — publish automatically after processing"], ["manual", "Mode B — wait for manual approval"],
          ]} />
        </SettingsForm>
      </Section>

      <Section title="Uploads & image processing" description="Applies to photos processed from now on.">
        <SettingsForm sections={["uploads", "images"]}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextSetting name="uploads.concurrency" label="Parallel uploads per browser (1–8)" type="number" value={s.uploads.concurrency} />
            <TextSetting name="uploads.maxFileMb" label="Max file size (MB, ≤ 100)" type="number" value={s.uploads.maxFileMb} />
            <TextSetting name="images.quality" label="Compression quality (50–95)" type="number" value={s.images.quality} />
            <TextSetting name="images.largeSize" label="Largest web size, long edge (px)" type="number" value={s.images.largeSize} />
          </div>
          <BoolSetting name="images.avif" label="Also generate AVIF variants" hint="Smaller files for modern browsers; roughly doubles processing time." value={s.images.avif} />
          <p className="text-xs text-muted">Originals are always kept untouched (private) for administrators and authorised original downloads.</p>
        </SettingsForm>
      </Section>

      <Section title="Language">
        <SettingsForm sections={["i18n"]}>
          <SelectSetting name="i18n.defaultLocale" label="Default website language" value={s.i18n.defaultLocale} options={[["en", "English"], ["nl", "Nederlands"]]} />
          <fieldset>
            <legend className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Languages visitors can choose</legend>
            <Checkbox name="i18n.enabledLocales[]" value="en" label="English" defaultChecked={s.i18n.enabledLocales.includes("en")} />
            <Checkbox name="i18n.enabledLocales[]" value="nl" label="Nederlands" defaultChecked={s.i18n.enabledLocales.includes("nl")} />
          </fieldset>
        </SettingsForm>
      </Section>

      <Section title="Privacy & retention">
        <SettingsForm sections={["privacy"]}>
          <BoolSetting name="privacy.analyticsEnabled" label="Cookieless visitor analytics" hint="Counts views, shares and downloads. No cookies, no IP addresses stored." value={s.privacy.analyticsEnabled} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextSetting name="privacy.trashRetentionDays" label="Keep deleted photos in trash (days)" type="number" value={s.privacy.trashRetentionDays} />
            <TextSetting name="privacy.analyticsRetentionDays" label="Keep analytics (days)" type="number" value={s.privacy.analyticsRetentionDays} />
          </div>
          <TextSetting name="privacy.policyText" label="Privacy policy text" long value={s.privacy.policyText}
            hint="Leave empty to show the built-in template (review it with your legal adviser). Blank lines start new paragraphs; lines starting with ## become headings." />
        </SettingsForm>
      </Section>
    </div>
  );
}
