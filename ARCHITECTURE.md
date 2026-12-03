# After-FLOW Gallery — Architecture

> The moment ends. The memories flow.

This document records the architecture and the decisions behind it (lightweight ADRs). It is
kept in sync with the code; see `IMPLEMENTATION_STATUS.md` for what is built and verified.

## 1. System overview

```
                         ┌───────────────────────────── Vercel (or any Node host) ─────────────────────────────┐
 Visitor (mobile/desktop)│  Next.js 16 App Router                                                              │
 ───────────────────────►│   • Public site  (SSR + tag cache)      src/app/(public)/…                          │
                         │   • Admin CMS    (SSR, auth required)   src/app/admin/…                             │
 Admin / Photographer    │   • Route handlers  /api/uploads/* /api/gallery /api/download/* /api/track …        │
 ───────────────────────►│   • proxy.ts  (session refresh + /admin guard)                                      │
                         │   • Sharp image pipeline (server)                                                   │
                         └───────────────┬───────────────────────────────┬─────────────────────────────────────┘
                                         │ PostgREST / Auth (RLS)          │ Storage API (signed URLs, TUS)
                                         ▼                                 ▼
                         ┌───────────────────────────── Supabase ───────────────────────────────────────────────┐
                         │ Postgres 17 (schema + RLS)   Auth (email/password, invite)   Storage buckets:         │
                         │                                                               • originals (private)  │
                         │                                                               • media     (private)  │
                         │                                                               • branding  (public)   │
                         └───────────────────────────────────────────────────────────────────────────────────────┘
```

Browsers upload **directly to Supabase Storage** (resumable TUS protocol, 6 MB chunks) using the
signed-in user's JWT; Storage RLS only allows staff/assigned photographers to write into
`originals/`. The Next.js server never receives the original bytes in a request body, so
Vercel's 4.5 MB body limit does not apply and the browser never holds a whole batch in memory
(files are read one at a time, only while they are being hashed/uploaded).

## 2. Upload & processing pipeline

```
Browser queue (N parallel, default 3)
  1. hash  (SHA-256, Web Crypto, one file at a time)
  2. POST /api/uploads/prepare  ──► validates role, type, size; duplicate check by hash;
                                    creates photos row (status=uploading) + upload_batches row
  3. TUS upload → storage originals/{eventId}/{photoId}.{ext}   (resumable; auto-retry w/ backoff)
  4. POST /api/uploads/complete ──► server: download original, (HEIC→JPEG), rotate per EXIF,
                                    read EXIF (camera/lens/exposure/date; GPS discarded),
                                    generate variants  thumb 480 / sm 960 / md 1600 / lg 2400 (WebP,
                                    optional AVIF) + og 1200 JPEG + 24px blur placeholder,
                                    strip all metadata from derivatives, upload to media/,
                                    write photo_variants, status=ready, publish per mode,
                                    bump counters, revalidate cache tags.
  5. failures → processing_jobs.status=failed, visible in Upload Manager; retry button
                (re-runs step 4 only; the original is already stored).
```

Invariants that make interrupted uploads safe:

* Public queries only ever return `photos.status = 'ready' AND is_published AND deleted_at IS NULL`.
  A half-uploaded photo is never visible.
* `photos.content_hash` has a partial unique index, so the same file cannot be imported twice
  (the prepare step reports it as a duplicate instead).
* Rows stuck in `uploading` for > 24 h are cleaned by `/api/cron/cleanup` (Vercel Cron) together
  with their storage objects.
* Re-running `complete` is idempotent (variants are upserted).

## 3. Rendering & caching

* `cacheComponents` is **disabled** (ADR-3). Public data is read through a cookieless Supabase
  client wrapped in `unstable_cache` with tags (`gallery`, `event:{id}`, `settings`). Every admin
  mutation and every processed upload calls `revalidateTag(tag, { expire: 0 })`, so new photos
  appear on the next request — **no redeploy**.
* Images are not passed through Next/Image (no per-image billing). The pipeline already produces
  responsive variants; galleries render `<img srcset sizes>` with `loading="lazy"`, intrinsic
  `width/height` (no layout shift) and a blurred placeholder background.
* Image URLs are **signed Supabase Storage URLs** (24 h) created in batch (`createSignedUrls`, one
  request per page of photos) after the server has authorised access. Public page caches revalidate
  well inside the signature lifetime.

## 4. Access model

| Gallery state                          | Listing | Page                    | Images                         |
|----------------------------------------|---------|-------------------------|--------------------------------|
| draft / archived                       | no      | 404                     | never signed                   |
| published + public                     | yes     | yes                     | signed by server               |
| published + unlisted                   | no      | yes (by URL)            | signed by server               |
| published + password                   | yes/no  | unlock form             | signed only with valid access cookie |
| published + private                    | no      | signed-in viewer grant  | signed only for granted users  |
| photo not ready / unpublished / deleted| no      | 404                     | never signed                   |

Password access: scrypt hash in `event_secrets` (staff-only table). A correct password sets an
HMAC-signed, httpOnly cookie bound to `eventId` + `password_version`; changing the password
invalidates all existing access cookies.

Downloads go through `/api/download/*`, which re-checks access **and** the event's download policy
on the server before issuing a short-lived signed URL. ZIPs are streamed (no compression, JPEG
already compressed) with a configurable photo/bytes cap.

## 5. Security layers

1. `proxy.ts` refreshes the Supabase session and redirects anonymous users away from `/admin`.
2. Every admin page, server action and route handler calls `requireRole()` (server-side).
3. Postgres RLS on every table; the anon role can only read published public data.
4. Storage policies: buckets are private; uploads into `originals` require staff/assigned
   photographer; `media` is written only by the server (secret key).
5. The secret (service-role) key is only imported from modules marked `server-only`.

## 6. Architecture decisions (ADR log)

**ADR-1 Next.js + Supabase.** Matches the brief; one managed Postgres/Auth/Storage provider with a
free tier, open-source and self-hostable (limits lock-in). Storage is S3-compatible.

**ADR-2 Own Sharp pipeline instead of Supabase Image Transformations / Next Image.** Transformations
need the Supabase Pro plan and bill per origin image; Next/Image bills per optimisation on Vercel.
Pre-generated variants cost one processing pass per photo and are served straight from the CDN.

**ADR-3 Cache Components off.** Next 16.5 enables Cache Components by default. Nearly every page here
depends on request data (cookies for access sessions, search params for filters). Classic dynamic
rendering + tagged data cache gives the same "instant update after publish" with far less risk.
Can be revisited later.

**ADR-4 Private buckets + signed URLs for every photo.** Guarantees unpublished/private photos are
unreachable even if a URL leaks after unpublishing (signatures expire within 24 h). Trade-off: one
batch signing call per gallery page. A public bucket for "public" galleries is a possible future
optimisation.

**ADR-5 Resumable TUS uploads direct to Storage.** Handles 1,000-photo batches and flaky mobile
connections; resumes after network drops; keeps large bodies off the Node server.

**ADR-6 Synchronous processing in a route handler (per photo) rather than a queue service.** Free,
simple, parallelised by the browser queue, and retried by the client. Each call processes exactly
one photo (~1–4 s), well within serverless limits. For very high volume, the `processing_jobs`
table is already shaped for a worker (e.g. a Supabase Edge Function / Inngest / a container).

**ADR-7 Hand-built UI primitives instead of shadcn/ui.** The public site is editorial and should not
look like a component kit; the admin needs ~10 primitives (button, input, select, dialog, table,
toast). This keeps dependencies and JS small. Lucide supplies icons.

**ADR-8 CSS transitions instead of a motion library.** Subtle fades/slides are pure CSS; avoids ~40 KB
of JS on every public page. `prefers-reduced-motion` is respected.

**ADR-9 Cookieless analytics.** Counts page/photo views, shares and downloads with no cookies, no IP
storage and no fingerprinting; can be switched off in Settings. No consent banner is required for
this setup in most EU interpretations — verify with your DPO (see SECURITY.md).

**ADR-10 i18n via message dictionaries.** `src/i18n/` holds `en` and `nl` dictionaries for interface
text; the default language is a setting. Content (event titles etc.) is single-language for now; the
schema reserves `translations jsonb` columns for per-language overrides.

**ADR-11 Counter columns maintained by triggers with parent-row locking.** `photo_count` /
`published_photo_count` on events and albums, and upload-batch counters, are recomputed by triggers.
The 500-photo load test exposed a READ COMMITTED race (500 ready, counter 498). Each refresh now takes
`FOR NO KEY UPDATE` on the parent row before counting (migration `…05_counter_locking.sql`).
`FOR UPDATE` was tried first and deadlocked against the `KEY SHARE` locks that photo inserts take
through their foreign key. Verified afterwards with 500 and 1,000 parallel uploads (exact counts).

**ADR-12 Explicit FK hints for photos → events embeds.** `events.cover_photo_id` and `photos.event_id`
create two relationships between the tables, so PostgREST embeds must name
`events!photos_event_id_fkey(...)`. (Found by the e2e download test.)

**ADR-13 Sign-out ends only the current device's session** (`scope: "local"`), so signing out on a
phone does not sign the owner out of the laptop that is mid-upload.

**ADR-14 Slideshow is both a gallery layout and a viewer mode.** The layout shows one photo at a time
in its natural proportions with a thumbnail strip; the fullscreen viewer has its own autoplay.

## 7. Folder structure

```
src/
  app/
    (public)/            public site (home, events, event, album, photo, search, about, contact, privacy)
    admin/               CMS (overview, events, albums, photos, upload, featured, taxonomies, analytics,
                         users, appearance, settings, storage, privacy)
    login/               sign-in
    api/                 uploads, gallery pagination, downloads, zip, qr, track, cron, unlock
  components/
    public/              header, footer, hero, gallery engine, lightbox, share
    admin/               shell, forms, upload manager, photo library
    ui/                  primitives
  lib/
    supabase/            clients (browser, server, admin, public)
    data/                data-access layer (public + admin queries)
    images/              sharp pipeline, variant definitions
    auth/                role checks
    security/            password hashing, access tokens, rate limiting
    layout/              justified/masonry layout maths (pure, unit-tested)
  i18n/                  dictionaries
supabase/
  migrations/            SQL migrations (schema, RLS, storage)
  seed.sql               reference data (roles, base categories)
scripts/                 create-owner, seed-sample, remove-sample, load-test (Node ESM, run with tsx)
tests/unit               vitest (layout maths, security, formats, settings, Sharp pipeline)
tests/e2e                playwright (admin workflow, acceptance scenarios, RLS/security, mobile)
reports/                 load-test + e2e JSON evidence
```
