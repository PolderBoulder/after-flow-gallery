# Admin user guide

Everything is done in the browser at **/admin**. Nothing ever needs a developer or a redeploy.

## The everyday workflow: CREATE EVENT → UPLOAD → PUBLISH → SHARE

### 1. Create the event
**Events → New event.** Fill in the name (the web address is generated from it), date, location and
an optional description and photographer credit. Optional: categories, tags, gallery layout, and
whether new photos appear automatically or wait for your approval. Click **Create event**.

Albums (optional): on the event page, under **Albums**, type a name ("Main Stage") → **Add album**.
Each album gets its own page and share link.

### 2. Upload photos
On the event page click **Upload photos** (or **Upload Manager** in the menu) and pick the event (and
album). Then drag photos or a whole folder onto the drop zone, or click to choose files. JPEG, PNG,
WebP, AVIF and iPhone HEIC are accepted.

- Each file shows its own progress; the top bar shows total progress, speed and time left.
- You can keep working in another tab; don't close this tab until the bar says *finished*.
- **Duplicates** are recognised automatically (even with a different filename) and skipped.
- If your connection drops, uploads resume. Anything that failed shows **Retry failed** — click it.
- **Cancel all** stops the remaining files (or cancel a single file with its ×).
- Processing (thumbnails, sizes for every screen, removing GPS location) happens automatically.

### 3. Publish
On the event page, section **Publication**: set **Status = Published** and choose **Visibility**:

| Visibility | Who can see it |
|---|---|
| Public | Everyone; listed on the website and in search engines |
| Unlisted | Anyone with the link; not listed, not indexed |
| Private | Only signed-in people you grant access (section *Access*) |

Want a password instead? Section **Password** → enter one → *Protect with password*. Visitors see the
title and cover and must enter the password. Changing it signs everybody out of that gallery.

If the event uses *manual approval*, tick *Also publish photos that are waiting for approval* — or
publish selected photos in the Photo Library.

While unpublished you can still preview the gallery: staff see it with a yellow *Preview* banner.

### 4. Share
Open the public page (**View** on the event) → **Share**: copy link, WhatsApp, Facebook, email, or
download a **QR code** (great for screens and flyers at the venue). Every single photo also has its
own link.

## Managing photos — Photo Library

Filter by event, album, status or search by filename. Click tiles (or *Select all*) to select, then:
Publish / Unpublish · Feature · Set as event or album cover · Move to another event · Add to / remove
from album · Set photographer credit · Delete (moves to **Trash**).
Trash keeps photos for the retention period (default 30 days, Settings → Privacy), then removes them
for good. In the Trash view you can **Restore** or **Delete permanently**.
*Reorder* mode lets you drag photos into a custom order. Click a photo to edit its title, caption,
alt text (for screen readers), tags and credit.

## Downloads

Per event (section *Downloads*), each option can follow the site default or be On/Off: allow
downloads, web-size, original files, album ZIP, event ZIP. Site defaults are in Settings → Downloads.
Downloads are off by default.

## Website appearance (no code)

**Website Appearance**: brand name, logo text or uploaded logo, taglines, colours (background,
surface, text, muted, accent), fonts, homepage (hero mode, which sections show), default gallery
layout. **Featured Content** shows what's on the homepage. Changes are live on save; *Reset* restores
the original After-FLOW look.

## People

**User Management** (owner/admin): invite by email with a role.

| Role | Can do |
|---|---|
| Owner | Everything, including roles and deactivating users |
| Admin | Everything except changing roles |
| Photographer | Upload to and manage photos of events they are assigned to |
| Viewer | See private galleries they are granted; no CMS |

Assign a photographer or viewer to an event on the event page → *Access*.
**Photographers** (menu) are the names shown as credits; they don't need a login.

## Settings

Contact details and socials (footer + contact page), downloads, publishing default (auto/manual),
image quality / AVIF / largest size, upload limits and parallel uploads, privacy (analytics on/off,
retention days, privacy text), languages (English/Dutch, default language).

## Analytics

Real numbers only: page views, gallery views, photo views, downloads, shares, popular events,
devices, referrers. Cookieless — no consent banner needed for it (see SECURITY.md). Empty until
visitors arrive. Switch off in Settings → Privacy.

## Privacy centre

**Privacy**: photo removal requests (from the form on every photo's privacy link) with status
tracking, contact messages, the audit trail of admin actions, maintenance (run cleanup now, empty
trash, delete analytics) and **Remove sample content**.

## Storage

Shows number of photos and space used per bucket and per event — useful to watch the free-tier limit.

## Tips

- Upload over Wi-Fi/wired for big batches; 500–1,000 photos per batch is fine.
- Set a cover photo for every event: it's the share preview image.
- Use Unlisted for client previews, Private for staff-only, Password for guests.
