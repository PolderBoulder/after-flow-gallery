# Operating costs

No paid service was signed up for or used during development (everything ran on a local Supabase
stack). Prices below are list prices as known at the time of writing (USD, excl. VAT) — **check the
providers' pricing pages before deciding**; they change.

## What uses resources

| Resource | Driver | Per photo (estimate) |
|---|---|---|
| Storage — originals | camera file kept as source of truth | 5–25 MB (typical 8–12 MB JPEG) |
| Storage — variants | thumb 480, sm 960, md 1600, lg 2400 WebP + OG JPEG | ≈ 1–2 MB together |
| Egress (bandwidth) | visitors viewing / downloading | thumbs ≈ 30–60 KB, viewer image ≈ 0.3–0.8 MB |
| Database | rows + metadata | ≈ 2–4 KB per photo incl. variants & analytics |
| Compute | one processing call per photo | ≈ 1–3 s for real camera files |

Rule of thumb: **≈ 10–12 MB of storage per photo** with originals kept.

## Free tier (development / very small use)

| Provider | Plan | Limits that matter | Cost |
|---|---|---|---|
| Supabase | Free | 500 MB DB, **1 GB file storage**, 5 GB egress / month, 50 MB max file, project pauses after a week without activity, no backups | $0 |
| Vercel | Hobby | **non-commercial use only**, 1 daily cron, function time limits | $0 |

1 GB of storage holds only **~100 photos** with originals. The free tier is fine for testing and a
demo, not for running events.

## Realistic production setup

| Provider | Plan | Included | Overage | Monthly |
|---|---|---|---|---|
| Supabase | Pro | 8 GB DB, 100 GB storage, 250 GB egress, daily backups (7 days) | storage ≈ $0.021/GB, egress ≈ $0.09/GB | **$25** + usage |
| Vercel | Pro (needed for commercial use) | 1 TB data transfer, longer functions | usage-based | **$20** per member |
| SMTP (invites/password resets) | e.g. Resend / Postmark free tier | a few thousand mails | — | $0–15 |
| Domain | registrar | — | — | ≈ $1–2 (≈ $10–20 / year) |

**Baseline ≈ $45–60 per month.**

### Scaling examples (Supabase Pro, originals kept)

| Library size | Storage | Storage overage | Typical egress | Est. Supabase total |
|---|---|---|---|---|
| 5,000 photos | ≈ 55 GB | $0 | < 250 GB | $25 |
| 20,000 photos | ≈ 220 GB | ≈ $2.50 | 250–500 GB → up to ≈ $22 | ≈ $30–50 |
| 100,000 photos | ≈ 1.1 TB | ≈ $21 | 1 TB → ≈ $68 | ≈ $115 |

Egress is driven by visitors: one gallery visit with scrolling and a few full-screen views is
≈ 5–15 MB. 250 GB ≈ 20,000–50,000 visits per month.

## Ways to reduce cost

- Keep originals off-platform (future setting: "discard originals after processing") — saves ~85 %
  of storage; downloads of originals would then be unavailable.
- Lower the largest variant (Settings → Images → 1600/2048 px) and quality.
- Leave AVIF off (doubles the variant count; only a modest bandwidth win).
- Move cold years to cheaper object storage (S3 Glacier / Backblaze B2) — future enhancement.

## Services deliberately avoided

Supabase Image Transformations and Vercel Image Optimization (billed per image), paid AI tagging,
paid analytics, paid queues. The architecture leaves room for them later (ROADMAP.md).
