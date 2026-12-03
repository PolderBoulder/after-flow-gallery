import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Images, QrCode, Upload } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/clients";
import { getSettings } from "@/lib/settings";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Checkbox, Field, Input, LinkButton, PageHeader, Section, Select, Textarea, statusTone, buttonClass } from "@/components/ui/primitives";
import { CopyButton } from "@/components/ui/copy-button";
import { EventForm } from "@/components/admin/event-form";
import {
  createAlbum, deleteAlbum, deleteEvent, grantGalleryAccess, revokeGalleryAccess, setEventPassword,
  setEventPublication, updateAlbum, updateDownloadPolicy, updateEvent,
} from "@/app/admin/actions/events";
import { isUuid } from "@/lib/utils";

export const metadata = { title: "Edit event" };

function TriSelect({ name, value, inherited }: { name: string; value: boolean | null | undefined; inherited: boolean }) {
  return (
    <Select name={name} defaultValue={value === true ? "true" : value === false ? "false" : ""}>
      <option value="">Site default ({inherited ? "on" : "off"})</option>
      <option value="true">On</option>
      <option value="false">Off</option>
    </Select>
  );
}

export default async function EditEventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const db = await createUserClient();
  const settings = await getSettings();
  const [{ data: e }, { data: categories }, { data: photographers }, { data: access }] = await Promise.all([
    db.from("events").select(`*, albums(id, title, slug, description, position, is_published, photo_count, published_photo_count, deleted_at),
      event_categories(category_id), event_photographers(photographer_id), event_tags(tags(name)),
      download_policies(allow_downloads, allow_web, allow_original, allow_album_zip, allow_event_zip)`).eq("id", id).is("deleted_at", null).maybeSingle(),
    db.from("categories").select("id, name").order("position"),
    db.from("photographers").select("id, name").order("name"),
    db.from("gallery_access").select("user_id, access_level, profiles!gallery_access_user_id_fkey(email, display_name)").eq("event_id", id),
  ]);
  if (!e) notFound();
  const albums = (e.albums ?? []).filter((a) => !a.deleted_at).sort((a, b) => a.position - b.position);
  const dp = Array.isArray(e.download_policies) ? e.download_policies[0] : e.download_policies;
  const d = settings.downloads;
  const publicPath = `/events/${e.slug}`;

  return (
    <div className="max-w-5xl space-y-8">
      <PageHeader eyebrow="Event" title={e.title}
        actions={<>
          <LinkButton href={`/admin/upload?event=${e.id}`} variant="primary"><Upload className="size-4" />Upload photos</LinkButton>
          <LinkButton href={`/admin/photos?event=${e.id}`}><Images className="size-4" />Photos ({e.photo_count})</LinkButton>
          <Link href={publicPath} target="_blank" className={buttonClass("ghost")}><ExternalLink className="size-4" />{e.status === "published" ? "View" : "Preview"}</Link>
        </>}>
        <span className="inline-flex flex-wrap items-center gap-2">
          <Badge tone={statusTone(e.status)}>{e.status}</Badge><Badge>{e.visibility}</Badge>
          {e.is_password_protected && <Badge tone="amber">password</Badge>}
          <span>{e.published_photo_count} published of {e.photo_count} processed photos</span>
        </span>
      </PageHeader>
      {sp.created && <p className="text-sm text-emerald-300">Event created as a draft. Next: upload photos, then publish.</p>}

      <Section id="publish" title="Publish & share" description="Publishing makes the gallery live immediately — no rebuild needed.">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
          <ActionForm action={setEventPublication} className="space-y-4">
            <input type="hidden" name="id" value={e.id} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Status">
                <Select name="status" defaultValue={e.status} data-testid="event-status">
                  <option value="draft">Draft (hidden)</option><option value="published">Published</option><option value="archived">Archived (hidden)</option>
                </Select>
              </Field>
              <Field label="Visibility">
                <Select name="visibility" defaultValue={e.visibility} data-testid="event-visibility">
                  <option value="public">Public — listed on the site</option>
                  <option value="unlisted">Unlisted — only with the link</option>
                  <option value="private">Private — invited accounts only</option>
                </Select>
              </Field>
            </div>
            <Checkbox name="publish_photos" label="Also publish photos that are waiting for approval" defaultChecked={false} />
            <SubmitButton data-testid="save-publication">Save publication</SubmitButton>
          </ActionForm>
          <div className="space-y-3 lg:w-64">
            <p className="break-all font-mono text-xs text-muted">{publicPath}</p>
            <div className="flex flex-wrap gap-2">
              <CopyButton value={publicPath} />
              <a className={buttonClass("secondary")} href={`/api/qr?path=${encodeURIComponent(publicPath)}&theme=light&download=1`}><QrCode className="size-4" />QR</a>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/qr?path=${encodeURIComponent(publicPath)}&theme=light`} alt={`QR code for ${e.title}`} className="size-32 bg-white p-1" />
          </div>
        </div>
      </Section>

      <Section title="Event details">
        <EventForm action={updateEvent} categories={categories ?? []} photographers={photographers ?? []} submitLabel="Save event"
          values={{
            ...e,
            categories: (e.event_categories ?? []).map((c) => c.category_id),
            photographers: (e.event_photographers ?? []).map((p) => p.photographer_id),
            tags: (e.event_tags ?? []).map((t) => t.tags?.name).filter(Boolean).join(", "),
          }} />
      </Section>

      <Section title="Albums" description="Optional groups inside the event (e.g. Main Stage, Backstage). Each album gets its own URL.">
        <div className="space-y-3">
          {albums.map((a) => (
            <details key={a.id} className="border border-line">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="font-medium">{a.title} <span className="text-xs text-muted">/{a.slug}</span></span>
                <span className="text-xs text-muted">{a.published_photo_count}/{a.photo_count} photos {a.is_published ? "" : "· hidden"}</span>
              </summary>
              <div className="grid gap-4 border-t border-line p-4 md:grid-cols-[1fr_auto]">
                <ActionForm action={updateAlbum} className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="id" value={a.id} />
                  <Field label="Title"><Input name="title" defaultValue={a.title} required /></Field>
                  <Field label="Slug"><Input name="slug" defaultValue={a.slug} /></Field>
                  <Field label="Description" className="sm:col-span-2"><Textarea name="description" rows={2} defaultValue={a.description} /></Field>
                  <Field label="Order"><Input type="number" name="position" defaultValue={a.position} /></Field>
                  <div className="pt-6"><Checkbox name="is_published" label="Visible on the website" defaultChecked={a.is_published} /></div>
                  <div className="flex gap-2 sm:col-span-2">
                    <SubmitButton>Save album</SubmitButton>
                    <LinkButton href={`/admin/photos?event=${e.id}&album=${a.id}`} variant="ghost">Manage photos</LinkButton>
                    <LinkButton href={`/admin/upload?event=${e.id}&album=${a.id}`} variant="ghost">Upload</LinkButton>
                  </div>
                </ActionForm>
                <ActionForm action={deleteAlbum} confirm="Remove this album? Its photos stay in the event.">
                  <input type="hidden" name="id" value={a.id} />
                  <SubmitButton variant="danger" pendingText="Removing…">Remove album</SubmitButton>
                </ActionForm>
              </div>
            </details>
          ))}
          <ActionForm action={createAlbum} resetOnSuccess className="flex flex-wrap items-end gap-3 border border-dashed border-line p-4">
            <input type="hidden" name="event_id" value={e.id} />
            <Field label="New album" className="min-w-56 flex-1"><Input name="title" placeholder="Main Stage" required data-testid="album-title" /></Field>
            <SubmitButton data-testid="create-album">Add album</SubmitButton>
          </ActionForm>
        </div>
      </Section>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Password protection" description="Visitors must enter the password before photos are shown. Stored as a secure hash.">
          <ActionForm action={setEventPassword} resetOnSuccess className="space-y-3">
            <input type="hidden" name="id" value={e.id} />
            <Field label={e.is_password_protected ? "New password" : "Password"}><Input type="text" name="password" minLength={4} autoComplete="off" data-testid="event-password" /></Field>
            <SubmitButton data-testid="save-password">{e.is_password_protected ? "Change password" : "Protect with password"}</SubmitButton>
          </ActionForm>
          {e.is_password_protected && (
            <ActionForm action={setEventPassword} className="mt-4">
              <input type="hidden" name="id" value={e.id} /><input type="hidden" name="remove" value="1" />
              <SubmitButton variant="ghost">Remove password</SubmitButton>
            </ActionForm>
          )}
        </Section>

        <Section title="Downloads" description="Enforced on the server. Defaults come from Settings → Website Appearance.">
          <ActionForm action={updateDownloadPolicy} className="grid gap-3">
            <input type="hidden" name="id" value={e.id} />
            <Field label="Allow downloads"><TriSelect name="allow_downloads" value={dp?.allow_downloads} inherited={d.allowDownloads} /></Field>
            <Field label="Web-resolution photos"><TriSelect name="allow_web" value={dp?.allow_web} inherited={d.allowWeb} /></Field>
            <Field label="Original files"><TriSelect name="allow_original" value={dp?.allow_original} inherited={d.allowOriginal} /></Field>
            <Field label="Album ZIP"><TriSelect name="allow_album_zip" value={dp?.allow_album_zip} inherited={d.allowAlbumZip} /></Field>
            <Field label="Event ZIP"><TriSelect name="allow_event_zip" value={dp?.allow_event_zip} inherited={d.allowEventZip} /></Field>
            <SubmitButton>Save downloads</SubmitButton>
          </ActionForm>
        </Section>
      </div>

      <Section title="People with access" description="Viewers can open this gallery when it is Private. Photographers can upload to it.">
        <ul className="mb-4 divide-y divide-line text-sm">
          {(access ?? []).map((a) => {
            const p = a.profiles as unknown as { email: string; display_name: string } | null;
            return (
              <li key={a.user_id} className="flex items-center justify-between gap-3 py-2">
                <span>{p?.display_name} <span className="text-muted">· {p?.email}</span> <Badge>{a.access_level}</Badge></span>
                <ActionForm action={revokeGalleryAccess}>
                  <input type="hidden" name="id" value={e.id} /><input type="hidden" name="user_id" value={a.user_id} />
                  <SubmitButton variant="ghost" pendingText="…">Remove</SubmitButton>
                </ActionForm>
              </li>
            );
          })}
          {!access?.length && <li className="py-2 text-muted">Nobody has been granted access yet.</li>}
        </ul>
        <ActionForm action={grantGalleryAccess} resetOnSuccess className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={e.id} />
          <Field label="User email" className="min-w-56 flex-1"><Input type="email" name="email" required /></Field>
          <Field label="As"><Select name="access_level"><option value="viewer">Viewer</option><option value="photographer">Photographer</option></Select></Field>
          <SubmitButton>Grant access</SubmitButton>
        </ActionForm>
      </Section>

      <Section title="Danger zone">
        <ActionForm action={deleteEvent} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={e.id} />
          <Field label="Type DELETE to delete this event" hint={`Photos move to the trash and are permanently removed after ${settings.privacy.trashRetentionDays} days.`}>
            <Input name="confirm" autoComplete="off" />
          </Field>
          <SubmitButton variant="danger" pendingText="Deleting…">Delete event</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}
