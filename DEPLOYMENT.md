# Deployment

Target: **Supabase** (database, auth, storage) + **Vercel** (Next.js hosting + daily cron).
Nothing has been deployed yet — the steps below need your accounts. Costs: see OPERATING_COSTS.md.

## 1. Supabase project

1. Create a project at supabase.com (pick an **EU region**, e.g. Frankfurt; save the DB password in
   your password manager).
2. Link and push the schema from this repository:

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <your-project-ref>
```

```bash
npx supabase db push
```

   This applies every migration in `supabase/migrations/` (tables, RLS, buckets, storage policies).
   Seed categories (optional): run `supabase/seed.sql` in the SQL editor.
3. **Auth settings** (Dashboard → Authentication):
   - Sign-ups: **disable** "Allow new users to sign up".
   - URL configuration: Site URL `https://your-domain`; Redirect URLs add `https://your-domain/auth/confirm`.
   - SMTP: configure your own provider (built-in mail is rate-limited and for testing only).
   - Email templates (invite, recovery): the link must point to
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite` (or `type=recovery`).
4. **Storage**: buckets are created by the migration. Check Storage → Settings → global file size
   limit (Free plan max 50 MB) and match Admin → Settings → Uploads → max file size.
5. **API keys** (Project Settings → API Keys): copy the *publishable* key and create/copy a *secret* key.

## 2. Vercel project

1. Import the Git repository in Vercel (framework: Next.js; defaults are correct).
2. Environment variables (Production + Preview):

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://your-domain` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` (mark as sensitive) |
| `ACCESS_TOKEN_SECRET` | 32+ random characters |
| `CRON_SECRET` | random string — Vercel Cron sends it automatically |

3. Deploy. `vercel.json` schedules `/api/cron/cleanup` daily at 03:00 UTC (trash purge, abandoned
   uploads, analytics retention). Hobby allows one daily cron — that is all this needs.
4. Function limits: the processing route declares `maxDuration = 60`; ZIP and cron declare 300 s.
   If your plan rejects a value, lower it in the route file.

## 3. Domain

Vercel → Project → Domains → add `your-domain` (and `www`). Create the DNS records Vercel shows at
your registrar. HTTPS is automatic. Then update `NEXT_PUBLIC_SITE_URL` and the Supabase Site URL.

## 4. First owner account

With the production variables in a local, untracked `.env.production.local` (never commit it):

```bash
ENV_FILE=.env.production.local npm run create-owner -- --email you@example.com
```

Delete `.env.production.local` afterwards. Sign in at `https://your-domain/login`, change the
password under Account, then fill in Settings → Contact / Privacy and Website Appearance.

## 5. Go-live checklist

- [ ] Sample content removed (Admin → Privacy → Remove sample content)
- [ ] Privacy statement written; contact email set
- [ ] Test invite email arrives (SMTP)
- [ ] Upload a real batch from your camera (including HEIC from an iPhone if you use them)
- [ ] Password gallery + private gallery checked in a private browser window
- [ ] `https://your-domain/sitemap.xml` and an event share preview (e.g. WhatsApp) look right

## Updating

Push to the main branch → Vercel builds and deploys. Schema changes: add a new migration file and run
`npx supabase db push` **before** deploying code that needs it. All content lives in Supabase, so
deployments never touch photos or settings (verified locally: four rebuilds/restarts, data intact).

## Backup & restore

**Database.** Supabase Pro takes daily backups (7 days; point-in-time recovery is an add-on). On Free
there are no managed backups — take your own:

```bash
npx supabase db dump --linked -f backup-schema.sql
```

```bash
npx supabase db dump --linked --data-only -f backup-data.sql
```

Restore into a new project: `npx supabase db push` (schema), then run `backup-data.sql` with `psql`
against the new connection string.

**Photos.** Storage is S3-compatible (Project Settings → Storage → S3 access keys). Mirror both
private buckets with any S3 tool, e.g. `rclone sync supabase:originals ./backup/originals`.
Originals are the source of truth; `media` variants can be regenerated (Admin → Photo Library →
select → Retry processing) but backing them up avoids reprocessing.

Recommended: weekly DB dump + storage sync to a separate provider, plus a restore drill twice a year.

## Local development reference

`npm run db:start` (Docker) — API 55321, DB 55322, Studio 55323, Mailpit 55324. `npm run db:reset`
recreates the database from migrations (deletes local data). Then `npm run dev`.
