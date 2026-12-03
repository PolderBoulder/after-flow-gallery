# Roadmap

The schema and code already leave room for these; none are required for launch.

## Next (small, high value)
- Setting: discard originals after processing (cut storage ~85 %).
- Editable per-language event/album titles and descriptions (`translations` columns exist).
- Email notification to the owner for new contact messages and removal requests (needs SMTP).
- Public bucket or CDN caching for public galleries to reduce signing work at high traffic (ADR-4).
- Distributed rate limiting (Upstash Redis / Vercel KV).
- Background processing worker using the existing `processing_jobs` table (for very large batches
  or heavier processing).

## Later (from the brief's future list)
- Video and other media types (variants table is format-agnostic).
- Client-specific galleries and external photographer accounts (roles + gallery_access exist).
- Personal favourites and visitor photo collections (requires visitor accounts).
- Watermarking of web variants (pipeline step + setting).
- Photo licensing / commercial services / white-label galleries.
- AI-assisted tagging via an optional provider writing to `photo_tags` — opt-in, documented costs.
  **No facial recognition by default.**
- Cold-storage tiering for old years.
- Visual regression + cross-browser test runs in CI; accessibility audit.
