# Project plan

Goal: a production-ready event photography platform where the owner's whole workflow is
**CREATE EVENT → UPLOAD PHOTOS → PUBLISH → SHARE**, managed entirely from the CMS.

## Phases and outcome

| Phase | Scope | Status |
|---|---|---|
| 0. Environment | Inspect machine (Node 24, Docker), choose stack, local Supabase on ports 553xx | ✅ done |
| 1. Architecture | Data model, access model, upload/processing pipeline, caching, ADRs (ARCHITECTURE.md) | ✅ done |
| 2. Database | 7 SQL migrations: schema, RLS (49 policies), storage buckets/policies, counters, role sync | ✅ done |
| 3. Core libraries | Auth/roles, settings (zod), image pipeline (Sharp, HEIC, EXIF/GPS), signing, access tokens, rate limiting, audit, analytics | ✅ done |
| 4. Admin CMS | 19 pages: events, albums, photo library, upload manager, featured, taxonomies, photographers, analytics, users, appearance, settings, storage, privacy, account | ✅ done |
| 5. Public site | Home, events overview, event/album/photo pages, 5 gallery layouts, viewer, share, downloads, search, about, contact, privacy, 404, SEO | ✅ done |
| 6. Quality | Unit, e2e, security, mobile, load (500 + 1,000) tests; defects fixed | ✅ done (see TEST_RESULTS.md) |
| 7. Documentation | 15 documents incl. status, deployment, admin guide, costs | ✅ done |
| 8. Production launch | Supabase + Vercel accounts, domain, SMTP, owner account | ⏳ needs the owner (IMPLEMENTATION_STATUS.md → Requires external configuration) |

## Key decisions (details in ARCHITECTURE.md)

- Supabase for Postgres + Auth + Storage; RLS as the last line of defence.
- Uploads go straight from the browser to Storage with resumable TUS; the app server never carries
  file bytes. One processing call per photo keeps every step inside serverless limits.
- All photos in private buckets, delivered via signed URLs — nothing unpublished is reachable.
- Own Sharp pipeline (no per-image billing), cookieless analytics, no paid services required.
- Settings stored as validated JSON so appearance/behaviour change instantly without deploys.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Storage costs grow with originals | Cost model in OPERATING_COSTS.md; option to drop originals on the roadmap |
| Very large batches on weak connections | Resumable uploads, per-file retry, duplicate-safe re-upload |
| Serverless time limits | Per-photo processing (~1 s), ZIPs streamed and capped |
| Privacy complaints from people in photos | Removal form on every photo, fast unpublish/trash, GPS stripping, audit trail |
| Vendor lock-in | Standard Postgres + S3-compatible storage; migrations in the repo |
