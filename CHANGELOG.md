# Changelog

## 0.1.0 — 2026-12-03 — first complete release (local)

### Added
- Admin CMS: events, albums, photo library with bulk actions and reorder, upload manager (TUS,
  resumable, parallel, duplicate detection, retry, cancel, history), featured content, categories,
  tags, photographers, analytics, users and roles, website appearance, settings, storage, privacy
  centre, account.
- Image pipeline: magic-byte validation, HEIC conversion, orientation, WebP variants (480–2400) +
  OG JPEG, optional AVIF, blur placeholder, dominant colour, GPS/metadata stripping.
- Public site: home (hero modes), events overview with filters and year archive, event/album/photo
  pages, gallery layouts (justified, masonry, grid, editorial, slideshow), fullscreen viewer, sharing
  (link, native, WhatsApp, Facebook, email, QR, OG), downloads + streaming ZIP, search, about,
  contact, privacy + removal requests, English/Dutch, sitemap/robots.
- Security: RLS on all tables, private buckets + signed URLs, password and private galleries,
  rate limits, CSP and security headers, audit log, cookieless analytics, retention cron.
- Tooling: create-owner, seed/remove sample content, load test, unit + e2e suites, docs.

### Fixed (found by tests)
- Counter race under parallel processing; FK-lock deadlock in the first fix (migration 05).
- Ambiguous photos→events embeds breaking downloads and homepage photo lists.
- Roles from `app_metadata` not applied to new accounts (migration 07).
