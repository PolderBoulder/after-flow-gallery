# AFTER-FLOW.

**After-FLOW Gallery** — *The moment ends. The memories flow.* · Upload. Publish. Relive.

A production-ready event photography platform. Everything is managed from the admin CMS — no code
changes or redeploys to publish an event:

```
CREATE EVENT → UPLOAD PHOTOS → PUBLISH → SHARE
```

Next.js 16 (App Router, TypeScript, Tailwind v4) · Supabase (Postgres + Auth + Storage, RLS on every
table) · Sharp image pipeline · resumable TUS uploads straight to storage.

## Quick start (local)

Requirements: Node 20.12+ (tested on 24), Docker Desktop running.

```bash
npm install
```

```bash
npm run db:start
```

Copy `.env.example` to `.env.local` and paste the URL + publishable + secret keys that `db:start`
printed. Generate `ACCESS_TOKEN_SECRET` and `CRON_SECRET` with the command shown in the file.
Then create your owner account (public sign-up is disabled):

```bash
npm run create-owner -- --email you@example.com
```

```bash
npm run dev
```

Open http://localhost:3000/admin and sign in. Local Supabase Studio: http://127.0.0.1:55323 ·
local mail inbox (invites, password resets): http://127.0.0.1:55324.

> Ports are moved to 553xx because 54321 is often taken on macOS (e.g. by CleanMyMac).

### Optional: sample content

```bash
npm run seed:sample
```

Creates three events titled **"Sample — …"** with generated abstract images (no real people),
through the real upload API. Every sample row is flagged `is_sample`. Remove it with
**Admin → Privacy → Remove sample content** or `npm run remove:sample`.
`seed:sample` needs the app running and `E2E_OWNER_EMAIL` / `E2E_OWNER_PASSWORD` in `.env.test.local`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev server / production build / production server |
| `npm run typecheck` / `lint` | TypeScript and ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright, real server + local Supabase) |
| `npm run test:load -- --count 500` | Bulk upload load test through the real API (`--count 1000` also verified) |
| `npm run create-owner -- --email …` | Create or promote the owner account |
| `npm run seed:sample` / `remove:sample` | Add / remove clearly-labelled sample content |
| `npm run db:start` / `db:stop` / `db:reset` / `db:types` | Local Supabase stack, reset, regenerate types |

## Documentation

| File | Contents |
|---|---|
| [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | What is implemented / tested / verified / needs external setup — **start here** |
| [ADMIN_USER_GUIDE.md](ADMIN_USER_GUIDE.md) | Daily use of the CMS |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Supabase + Vercel production setup, domain, SMTP, backups & restore |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design and decision log (ADRs) |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Tables, RLS model, functions |
| [SECURITY.md](SECURITY.md) | Threat model, controls, privacy/GDPR features |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Colours, type, layout and component rules |
| [TEST_PLAN.md](TEST_PLAN.md) / [TEST_RESULTS.md](TEST_RESULTS.md) | Strategy, 30 acceptance tests, results |
| [OPERATING_COSTS.md](OPERATING_COSTS.md) | Free-tier limits, paid tiers, scaling |
| [PROJECT_PLAN.md](PROJECT_PLAN.md) · [ROADMAP.md](ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md) | Plan, future work, history |

## Notes

- `node_modules` lives inside a OneDrive-synced folder on the development machine. That works, but
  for speed consider excluding it from sync or moving the repo out of OneDrive.
- Next.js 16 renames middleware to `src/proxy.ts`.
