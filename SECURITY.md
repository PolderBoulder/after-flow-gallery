# Security & privacy

## Assets and threats

| Asset | Threat | Main controls |
|---|---|---|
| Unpublished / private / password photos | Direct URL guessing, leaked links, API scraping | Private buckets, RLS, server-side access resolution, 24 h signed URLs, 404 for locked content |
| Admin account | Credential stuffing, session theft | Supabase Auth (bcrypt), no public sign-up, HttpOnly SameSite cookies, session refresh in `proxy.ts` |
| Secret (service-role) key | Exposure in client bundle or logs | Only imported in `server-only` modules; e2e test scans every JS chunk for it |
| Gallery passwords | Brute force, DB leak | scrypt (N=16384) with per-password salt, constant-time compare, 8 attempts / 10 min / IP / event |
| Uploads | Malicious files, storage abuse | Magic-byte sniffing, size limit, decode with Sharp (pixel limit 268 MP), only staff/assigned photographers can upload, per-path storage policy |
| Visitors' privacy | Tracking, GPS in photos | Cookieless analytics (no IP), GPS + all metadata stripped from published files |
| Forms | Spam, abuse | Honeypot, rate limit (5 / 15 min / IP), length limits, stored server-side only |

## Controls in detail

**Authentication.** Supabase Auth with email + password; sign-up is disabled (`enable_signup = false`).
Accounts are created by the owner (invite) or the `create-owner` CLI. Roles live in
`auth.users.app_metadata` (writable only with the secret key) and are mirrored to `profiles`. Only the
owner can change roles or deactivate users (DB trigger `profiles_guard`). Sign-out ends the current
device's session.

**Authorisation — three layers.**
1. `proxy.ts` refreshes the session and sends anonymous visitors away from `/admin`.
2. Every admin page calls `requireRole()`, every server action and API route calls `assertRole()` /
   `canContribute()`.
3. Postgres RLS on every table + storage policies — even a bug in layer 2 cannot expose data through
   the public key. Verified by `tests/e2e/security.spec.ts` using the anon key directly.

**Gallery access.** `resolveEventAccess()` returns open / unlocked / granted / staff / locked / login /
denied / notfound. Locked galleries show only title + cover. Unlock sets an HMAC-SHA256 cookie
(`af_access_<event>`) bound to the event id and a password version, valid 30 days; changing the
password invalidates all cookies. `ACCESS_TOKEN_SECRET` signs them.

**Downloads.** `/api/download/photo/[id]` and `/api/download/zip` re-check access *and* the event's
download policy on every request, then redirect to a 60-second signed URL (single files) or stream a
ZIP (capped by `downloads.zipMaxPhotos`, 3 ZIPs / 10 min / IP).

**HTTP hardening.** CSP (self + Supabase origin; `frame-ancestors 'none'`), `X-Content-Type-Options`,
`Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS, `X-Frame-Options: DENY`,
same-origin check on state-changing JSON endpoints, server actions protected by Next's origin check.

**Secrets.** `.env*` is git-ignored (except `.env.example`). Required server secrets:
`SUPABASE_SECRET_KEY`, `ACCESS_TOKEN_SECRET`, `CRON_SECRET`. Rotate by changing the value in Vercel
and redeploying; rotating `ACCESS_TOKEN_SECRET` signs everybody out of protected galleries.

**Rate limiting.** In-memory fixed window per server instance. Behind Vercel, `x-forwarded-for` is set
by the platform. For strict global limits swap the store for Upstash Redis / Vercel KV (the interface
in `src/lib/security/rate-limit.ts` is one function).

**Audit trail.** Admin actions (events, photos, settings, users, privacy operations, uploads) are
written to `audit_logs` and shown in Admin → Privacy.

## Privacy & GDPR support

The software provides tools; compliance depends on how you operate it. **This project does not claim
GDPR compliance on your behalf.**

| Need | Feature |
|---|---|
| Lawful basis / transparency | Privacy page with editable statement (Settings → Privacy) |
| Right to erasure for people in photos | Removal request form (`/privacy#removal`, prefilled from each photo), admin queue, one-click unpublish/trash/purge |
| Data minimisation | GPS/serial numbers/all EXIF stripped from served files; only camera/lens/exposure kept in DB (can be hidden: Settings → gallery EXIF) |
| Storage limitation | Trash auto-purge (default 30 days), analytics retention (default 395 days), abandoned uploads removed after 24 h — daily cron |
| Analytics without consent banner | No cookies, no IP, no fingerprint, aggregate only; can be switched off entirely |
| Accountability | Audit log, documented processors (below) |
| Facial recognition | **Not implemented** (biometric data — explicit decision per the brief) |

Processors you will use: Supabase (database, auth, storage — choose an EU region), Vercel (hosting,
logs), your SMTP provider. Sign their DPAs. Event photography of identifiable people may need
attendee notices at the venue; consult your DPO/legal adviser.

## Reporting a vulnerability

Email the site owner (contact address in Settings → Contact). Do not open public issues for
security problems.

## Verified by tests

`tests/e2e/security.spec.ts`, `tests/e2e/roles-and-forms.spec.ts`, `tests/unit/security.test.ts`:
anon cannot read drafts, secrets, audit logs, messages, analytics, profiles; cannot write; cannot read
or list private buckets; staff RPCs refuse anon; upload/admin endpoints need a staff session;
photographer limited to assigned events and no settings; viewer never reaches the CMS and sees private
galleries only with a grant; cron needs the secret; cross-origin POST rejected; unlock rate-limited;
security headers present; secret key absent from all JS bundles; passwords stored only as hashes;
access tokens reject other events, old versions, expiry, tampering.
