# Test results

Run date: 2026-12-03 · macOS (Apple Silicon), Node 24.22, Next.js 16.5.0 production build, local
Supabase (Postgres 17.12) in Docker, Chromium headless shell (Playwright 1.65).
Raw evidence: `reports/e2e.json`, `reports/load-500.json`, `reports/load-1000.json`.

## Summary

| Check | Result |
|---|---|
| `npm run build` | ✅ success (all app routes compiled) |
| `npm run typecheck` | ✅ 0 errors |
| `npx eslint .` (src, scripts, tests) | ✅ 0 problems |
| Unit tests (Vitest) | ✅ **26 / 26 passed** (4 files, 2.3 s) |
| End-to-end (Playwright) | ✅ **39 / 39 passed** (46 s) |
| Load: 500 photos | ✅ PASS |
| Load: 1,000 photos | ✅ PASS |
| Acceptance tests AT-01…AT-30 | ✅ 30 / 30 (AT-24 verified manually, AT-30 by documentation) |

## Unit tests (26)

- Layout maths: justified rows fill width, order and aspect preserved, last row not stretched, zero
  width; masonry places every item once with balanced columns; column counts per width.
- Security: scrypt hash/verify (salted, no plaintext); access tokens reject other event, bumped
  version, expiry, tampering, wrong secret; cookie name; rate limiter window + reset; forwarded IP.
- Formats/utils/settings: MIME resolution (HEIC without type, SVG/PDF rejected), magic-byte sniffing
  (HTML disguised as image rejected), slugify, clamp, UUID, text cleaning, brand defaults, per-section
  settings fallback, device classification.
- Sharp pipeline (real images): all 5 variants created; camera EXIF kept in DB fields; **GPS proven
  present in the input and absent from every output**; orientation 6 → portrait; no upscaling;
  non-images rejected; 24 MP (6000×4000) synthetic JPEG processed in **0.78 s**.

## End-to-end tests (39)

| Spec | Tests | Covers |
|---|---|---|
| `auth.setup.ts` | 2 | cleanup; wrong password rejected; owner sign-in |
| `admin-workflow.spec.ts` | 9 | create event/album; draft 404; 12-file UI upload (TUS) + duplicates + no GPS in DB; publish → public gallery, viewer, keyboard, per-photo URL, deep link, OG tag, search; downloads 403 → enabled → 302, originals 403, ZIP streamed (`PK`); password gallery (hash only stored, API/download denied, wrong/right password); private → sign-in prompt, unlisted hidden from overview; appearance live + persisted; delete event |
| `acceptance.spec.ts` | 6 | AT-10 retry; AT-26 network drop; AT-13/25 live upload + pagination; AT-14/21 unpublish + trash; AT-19 sharing; AT-23 sign-out/in persistence |
| `roles-and-forms.spec.ts` | 7 | photographer (403 without grant, 200 with grant, no settings/users); viewer (no CMS, private gallery only with grant); contact + removal forms stored, honeypot; Dutch UI; cookieless analytics without IPs; cron with secret; all 20 CMS pages render without errors |
| `security.spec.ts` | 12 | anon RLS reads/writes, private buckets, staff RPCs, endpoint auth, cron secret, cross-origin, unlock rate limit, headers/CSP, secret not in bundles, admin redirect |
| `mobile.spec.ts` (Pixel 7) | 3 | swipe in viewer; no horizontal overflow on 7 pages; slideshow layout |

## Load tests (real API → Storage → Sharp → DB)

Generated 1600×1067 JPEGs with EXIF + GPS, uploaded via the same protocol as the Upload Manager
(prepare + dedupe → direct storage upload with the user's JWT → processing call), all on one laptop.

| Batch | Concurrency | Data | Duration | Throughput | Per photo p50 / p95 / max | Ready in DB | Event counter | Variants | Duplicates re-detected | GPS stripped |
|---|---|---|---|---|---|---|---|---|---|---|
| 500 | 6 | 19.8 MB | 61.3 s | 8.16 photos/s | 728 / 805 / 1275 ms | 500 | 500 | 2,500 | 50 / 50 | ✅ |
| 1,000 | 8 | 39.6 MB | 119.7 s | 8.36 photos/s | 952 / 1087 / 1211 ms | 1,000 | 1,000 | 5,000 | 50 / 50 | ✅ |

Interpretation: processing is CPU-bound on the local machine (~8 photos/s). Files were small;
real camera files add upload time (bandwidth) and ~1–3 s processing each. On Vercel each processing
call runs in its own function instance, so parallelism scales with the browser's worker count.

## Defects found by testing and fixed

| # | Found by | Defect | Fix |
|---|---|---|---|
| 1 | Load test 500 | Event counter 498 for 500 ready photos (READ COMMITTED race in trigger) | Row lock before counting (migration 05). First attempt with `FOR UPDATE` deadlocked against FK `KEY SHARE` locks (found by the re-run) → `FOR NO KEY UPDATE`. Re-run 500 + 1,000: exact. |
| 2 | E2E downloads | `photos → events` embed ambiguous (two FKs) → download route and homepage photo lists failed | Explicit `events!photos_event_id_fkey` hint in 7 queries |
| 3 | E2E roles | Accounts created via API/CLI/Studio always got role *viewer* (GoTrue sets app_metadata after insert) | Sync trigger on `auth.users` app_metadata (migration 07) + repair of existing rows |
| 4 | Lint | `setState` in effects (header, share, gallery), impure render in analytics page | Refactored to derived state / `useSyncExternalStore` / lazy initial state |
| 5 | Review | Brand icons removed from lucide-react; slideshow missing as a layout; "1 photos" | Text social links; slideshow layout added (migration 06); singular label |

Test-side corrections during development (not product defects): Playwright contexts inheriting the
owner session, ambiguous label selectors, rate-limit buckets shared across repeated runs, fixed
fixture seeds colliding with library-wide duplicate detection.

## Not executed

Real HEIC files; Safari/Firefox; drag-and-drop/folder dialogs; invite and reset emails; production
deployment (not authorised); real-network upload of large camera files; screen-reader audit.
None of these are reported as passed.
