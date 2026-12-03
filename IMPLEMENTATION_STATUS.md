# Implementation status

Last updated: 2026-12-03. Environment: macOS, Node 24, Next.js 16.5 production build (`next start`),
local Supabase stack (Docker, Postgres 17). **Nothing has been deployed publicly** (not authorised).

## Legend

| Status | Meaning |
|---|---|
| **Verified** | Exercised end-to-end against the real local stack: automated test passes *and/or* observed working in a browser |
| **Tested** | Covered by a passing automated test at unit/API level, not exercised through the full UI |
| **Implemented** | Code exists and is reachable, but has no automated test yet |
| **Requires external config** | Code complete; needs an account/credential/DNS the owner must provide |
| **Blocked** | Cannot be completed in this environment |
| **Future** | Deliberately not built in this release (see ROADMAP.md) |

## Summary

- Production build: ✅ succeeds. TypeScript: ✅ 0 errors. ESLint (src, scripts, tests): ✅ 0 problems.
- Unit tests: **26/26 pass**. End-to-end tests: **39/39 pass** (see TEST_RESULTS.md for the final run).
- Load tests through the real upload API: **500 photos ✅ (61 s)**, **1,000 photos ✅ (120 s)**.
- 30/30 acceptance scenarios executed and passing locally (AT-24 by rebuild + restart, AT-30 by these docs).
- Three real defects were found by the tests and fixed (counter race, ambiguous FK embed, role sync).

## Feature matrix

### Admin / CMS

| Feature | Status | Evidence |
|---|---|---|
| Secure login (Supabase Auth, password), password reset email | Verified (login) / Implemented (reset email) | `auth.setup.ts`; reset needs SMTP in prod |
| Public sign-up disabled; owner created via CLI | Verified | `create-owner` used for test owner |
| Roles owner/admin/photographer/viewer, enforced in UI, API and RLS | Verified | `roles-and-forms.spec.ts` |
| Invite users by email, change role, deactivate, delete | Implemented | Admin → Users; invite email needs SMTP in prod |
| Create / edit / delete events (slug, dates, location, description, credits, tags, categories, photographers, SEO, layout, publishing mode, featured) | Verified | `admin-workflow.spec.ts` |
| Publication status draft/published/archived; visibility public/unlisted/private | Verified | admin-workflow |
| Password-protected galleries (scrypt hash, rate-limited unlock, signed access cookie) | Verified | admin-workflow, security.spec |
| Per-user gallery access grants (viewer / photographer) | Verified | roles-and-forms |
| Albums: create, edit, order, publish/hide, delete, cover | Verified (create) / Implemented (rest) | admin-workflow |
| Photo library: filters, search, pagination, bulk publish/unpublish/feature/move/album/cover/credit/trash/restore/purge | Verified (unpublish, trash) / Implemented (others) | acceptance AT-14/21 |
| Photo editor (title, caption, alt text, tags, photographer, featured) | Implemented | Admin → Photo Library → photo |
| Reorder photos (drag in reorder mode) | Implemented | |
| Trash with retention (default 30 days) and permanent delete | Verified (trash) / Tested (cron) | AT-21, cron test |
| Featured content, hero picker (manual / featured / rotating / latest event) | Implemented | Admin → Featured, Appearance |
| Categories, tags, photographers management | Implemented | smoke-tested pages render |
| Website appearance: brand texts, logo upload, colours, fonts, homepage sections, gallery defaults — live, no redeploy | Verified | AT-22 |
| Settings: downloads, publishing mode, image quality/AVIF/size, upload limits, privacy, languages | Implemented (rendering smoke-tested) | |
| Analytics dashboard (real data only, no fabricated numbers; empty state when none) | Tested (recording) / Implemented (dashboard) | roles-and-forms analytics test |
| Storage overview (counts, bytes per bucket/event) | Implemented | smoke |
| Privacy centre: removal requests, contact inbox, audit trail, maintenance, delete analytics, remove sample content | Verified (forms) / Implemented (admin actions) | roles-and-forms |
| Audit log of admin actions | Implemented | `audit_logs`, visible under Privacy |

### Upload engine

| Feature | Status | Evidence |
|---|---|---|
| Single / multiple / bulk selection | Verified | admin-workflow (12 files), acceptance (60) |
| Drag-and-drop, folder upload (`webkitdirectory`) | Implemented | not automatable reliably in headless Chromium |
| Direct-to-storage resumable TUS uploads (6 MB chunks), never through the app server | Verified | admin-workflow, AT-26 |
| Per-file + overall progress, speed/ETA, queue, parallel workers (configurable) | Verified (UI) | |
| SHA-256 duplicate detection across the whole library (and within a batch) | Verified | admin-workflow, load test (50/50) |
| Retry failed items (individually or all) | Verified | AT-10 |
| Network interruption → resume or clean failure + retry | Verified | AT-26 |
| Cancel (releases reserved slots) | Implemented | |
| Upload history (batches with counts and status) | Implemented | |
| 500-photo batch | Verified | `reports/load-500.json` |
| 1,000-photo batch | Verified | `reports/load-1000.json` |
| Abandoned uploads cleaned after 24 h (cron) | Tested | cron test runs cleanup |

### Processing pipeline

| Feature | Status | Evidence |
|---|---|---|
| Magic-byte validation (never trust extension/MIME) | Tested | unit |
| JPEG, PNG, WebP, AVIF input | Tested (JPEG/PNG) / Implemented (WebP/AVIF input) | unit |
| HEIC/HEIF input (converted with heic-convert) | Implemented | **no real HEIC fixture available — not tested** |
| EXIF orientation applied | Tested | unit |
| Variants thumb 480 / sm 960 / md 1600 / lg 2400 (configurable) WebP + OG 1200 JPEG, optional AVIF | Tested (WebP/JPEG) / Implemented (AVIF) | unit, load test (5 variants/photo) |
| GPS and all metadata stripped from published files; safe camera EXIF kept in DB | Verified | unit + load test inspection |
| Blur placeholder + dominant colour | Tested | unit |
| Auto vs manual publishing (global + per event) | Verified (auto) / Implemented (manual) | |
| Processing time | Measured | ≈0.7–1 s per photo locally; 24 MP synthetic image 0.8 s |

### Public website

| Feature | Status | Evidence |
|---|---|---|
| Home (hero modes, featured event, latest events, featured & recent photos, archive, empty state) | Verified (browser) | screenshot check |
| All events: search, year/month/category/location/photographer filters, sort, grouped by year | Verified (search) / Implemented (filters) | |
| Event gallery, album pages, photo deep-link pages | Verified | admin-workflow |
| Layouts: justified, masonry, grid, editorial, slideshow | Verified (justified, slideshow) / Implemented (others) | mobile.spec |
| Infinite scroll + load-more fallback, lazy images, blur-up | Verified | AT-25 |
| Fullscreen viewer: keyboard, swipe, zoom, counter, slideshow, share, download, EXIF panel, URL per photo, back button, scroll preserved | Verified (keys, swipe, counter, URL, EXIF) / Implemented (zoom) | |
| Sharing: copy link, native share, WhatsApp, Facebook, email, QR code, OG/Twitter cards | Verified | AT-19 |
| Downloads: web / original per policy, album & event ZIP (streaming), all enforced server-side | Verified | admin-workflow |
| Search page (events + albums) | Verified | |
| About, Contact (stored + honeypot + rate limit), Privacy + removal request form | Verified | roles-and-forms |
| English + Dutch interface, language switch persisted | Verified | roles-and-forms |
| SEO: metadata, canonical, OG image route, sitemap.xml, robots.txt, noindex for private/protected | Implemented | |
| Responsive (no horizontal overflow on phone width) | Verified | mobile.spec |
| Reduced-motion support, skip link, focus states, alt text | Implemented | |

### Security & privacy

| Feature | Status | Evidence |
|---|---|---|
| RLS on every table; anon reads only published public data | Verified | security.spec |
| Private storage buckets, short-lived signed URLs | Verified | security.spec |
| Secret key never in the browser bundle | Verified | security.spec |
| Same-origin checks, rate limits (unlock, forms, downloads, ZIP), security headers + CSP | Verified | security.spec |
| Cron endpoint protected by secret | Verified | security.spec, roles-and-forms |
| Cookieless analytics (no IP, no tracking cookies), can be switched off | Verified | roles-and-forms |
| Retention: trash purge, abandoned uploads, analytics retention | Tested | cron |
| Facial recognition | Not implemented by design | brief requirement |

## Requires external configuration (consolidated owner actions)

These cannot be done without your accounts or authorisation. Everything else is complete.

1. **Create a Supabase project** (free tier is enough to start; region EU, e.g. Frankfurt).
   Link it and push the migrations: `npx supabase link --project-ref <ref>` → `npx supabase db push`.
2. **Create a Vercel project** from this repository (Hobby plan is free but *non-commercial*;
   use Pro if the site is a business — see OPERATING_COSTS.md).
3. **Set environment variables** in Vercel: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ACCESS_TOKEN_SECRET`, `CRON_SECRET`.
4. **Supabase Auth URLs**: Site URL = your domain; add `https://<domain>/auth/confirm` to redirect URLs.
5. **SMTP for auth emails** (invites, password reset): Supabase's built-in sender is rate-limited and
   meant for testing. Configure e.g. Resend/Postmark/your mail provider in Supabase → Auth → SMTP.
6. **Domain + DNS** in Vercel (A/CNAME records at your registrar).
7. **Create your owner account** against production:
   `npm run create-owner -- --email you@…` with production env vars loaded.
8. **Storage file-size limit**: on Supabase Free the global upload limit is 50 MB/file; raise it
   (Pro) if you upload larger originals, and match Settings → Uploads → max size.
9. **Write your privacy statement** (Admin → Settings → Privacy) and review SECURITY.md §GDPR with
   whoever is responsible for data protection. The software supports GDPR processes; it does not by
   itself make you compliant.
10. **Remove sample content** before launch (Admin → Privacy) if you seeded any.

## Blocked

- Public deployment, DNS, SMTP and production keys — need the owner's accounts (see above).

## Known limitations

- Rate limiting is in-memory per server instance; on multi-instance serverless deployments limits are
  per instance (good enough against casual brute force; use Upstash/Vercel KV for strict limits).
  `x-forwarded-for` is trusted — correct behind Vercel, not if exposed directly.
- HEIC decoding is implemented but untested with real iPhone files (no fixture in this environment).
- Load tests used generated 1600×1067 JPEGs (~40 KB). Real 10–25 MB camera files take longer to
  upload (bandwidth-bound) and ~1–3 s to process each; the design (direct TUS + per-photo processing)
  is unchanged, but throughput numbers will be lower on real files and real networks.
- Signed image URLs (24 h) are regenerated per page render; very high traffic would benefit from a
  public bucket for public galleries (ADR-4).
- Content translations (event titles in multiple languages) are reserved in the schema, not yet editable.
- Processing runs in the upload request (one photo per call, ≤60 s). A background worker is a future option.
