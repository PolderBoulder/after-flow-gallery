# Test plan

## Levels

| Level | Tool | Location | Runs against |
|---|---|---|---|
| Unit | Vitest | `tests/unit` | pure functions + the real Sharp pipeline |
| End-to-end | Playwright (Chromium desktop + Pixel 7 emulation) | `tests/e2e` | production build (`next start`) + local Supabase — **no mocks** |
| Security / permissions | Playwright + supabase-js with the *anon* key | `tests/e2e/security.spec.ts`, `roles-and-forms.spec.ts` | local Supabase |
| Load | `scripts/load-test.ts` | — | running app + local Supabase, real upload API, Storage, processing |
| Manual | browser | — | visual checks (homepage, gallery, viewer) |

## How to run

```bash
npm run db:start
```

```bash
npm run build && npm start
```

One-time: create the test owner (credentials go in the git-ignored `.env.test.local`, see `.env.example`):

```bash
npm run create-owner -- --email owner@after-flow.test --password "<random>"
```

```bash
npm run seed:sample
```

```bash
npm test
```

```bash
npm run test:e2e
```

```bash
npm run test:load -- --count 500
```

```bash
npm run test:load -- --count 1000 --concurrency 8
```

The e2e suite removes its own `e2e-*` events at the start of each run. Load tests create a private
`load-test-*` event and delete it (and its storage objects) afterwards unless `--keep` is passed.

## Fixtures

Generated with Sharp at test time (`scripts/lib/images.ts`): abstract gradients labelled SAMPLE/E2E/
LOAD with camera EXIF **and GPS coordinates**, so GPS stripping is actually proven. No real people,
no stock photos. Seeds are unique per run so library-wide duplicate detection does not interfere.

## Acceptance tests (brief §22)

| # | Scenario | Automated test |
|---|---|---|
| AT-01 | Administrator can securely log in | `auth.setup.ts` (wrong password rejected, then sign-in), `security.spec` (anon → /login) |
| AT-02 | Create an event | `admin-workflow` › create event |
| AT-03 | Create an album | `admin-workflow` › create event → album |
| AT-04 | Upload multiple photographs | `admin-workflow` › bulk upload (12 via UI), `acceptance` AT-13 (60 via API) |
| AT-05 | Photographs stored persistently | DB rows + Storage objects asserted; survive restart (AT-24) |
| AT-06 | Thumbnails generated automatically | unit `processImage`; load test (5 variants × N in DB) |
| AT-07 | Responsive variants generated | same as AT-06 (480/960/1600/2400 + OG) |
| AT-08 | Correct orientation | unit › EXIF orientation 6 → portrait |
| AT-09 | Duplicates detected | `admin-workflow` (re-upload 3 → 0 new rows), load test (50/50) |
| AT-10 | Failed uploads can be retried | `acceptance` AT-10 (simulated processing outage → Retry → all ready) |
| AT-11 | Publish an event | `admin-workflow` › publish |
| AT-12 | Published photos appear publicly | `admin-workflow` › publish → 12 tiles for anonymous visitor |
| AT-13 | New photos appear without redeploy | `acceptance` AT-13 (upload into live event → visible on reload) |
| AT-14 | Unpublished photos inaccessible | `admin-workflow` (draft 404), `acceptance` AT-14 (deep link, download, API) |
| AT-15 | Private galleries reject unauthorised access | `admin-workflow` › private; `roles-and-forms` › viewer without grant |
| AT-16 | Password galleries enforce restrictions | `admin-workflow` › password (API + download denied until unlocked) |
| AT-17 | Fullscreen viewer | `admin-workflow` › viewer, keyboard, URL, Escape |
| AT-18 | Mobile swipe | `mobile.spec` › swipe |
| AT-19 | Share galleries | `acceptance` AT-19 |
| AT-20 | Download permissions enforced | `admin-workflow` › downloads (403 → policy on → 302; originals still 403; ZIP) |
| AT-21 | Delete photographs | `acceptance` AT-21 (trash via library), `admin-workflow` › delete event |
| AT-22 | Manage website appearance | `admin-workflow` › appearance |
| AT-23 | Data after refresh and logout | `acceptance` AT-23 |
| AT-24 | Data after redeployment | manual: app rebuilt and restarted repeatedly during testing; sample + test data intact (data lives only in Supabase) |
| AT-25 | Pagination / lazy loading | `acceptance` AT-25 (48 first page → 60 after scroll; lazy images) |
| AT-26 | Upload interruption handled | `acceptance` AT-26 (offline 4 s mid-upload → all 8 ready, no orphans) |
| AT-27 | DB + storage permissions tested | `security.spec`, `roles-and-forms` |
| AT-28 | No secrets in frontend | `security.spec` › secret key never in JS bundles |
| AT-29 | Production build succeeds | `npm run build` |
| AT-30 | Limitations documented | IMPLEMENTATION_STATUS.md › Known limitations |

## Not automated (manual or future)

Drag-and-drop and folder selection (OS file dialogs), real HEIC files, AVIF variant output in the
browser, password-reset/invite emails (need SMTP; local Mailpit can be used), visual regression,
cross-browser (Safari/Firefox) runs, accessibility audit with a screen reader, lighthouse scores.
