# Database schema

Postgres 17 (Supabase). All schema changes are SQL migrations in `supabase/migrations/`, applied in
order by `supabase db push` (production) or `supabase db reset` / `migration up` (local).
TypeScript types are generated into `src/lib/supabase/database.types.ts` (`npm run db:types`).

| Migration | Purpose |
|---|---|
| `…01_core_schema.sql` | Tables, indexes, triggers (updated_at, counters, new-user profile) |
| `…02_rls.sql` | Helper functions, Row Level Security policies (49), staff RPCs |
| `…03_storage.sql` | Buckets `originals` (private), `media` (private), `branding` (public) + storage policies |
| `…04_batch_helpers.sql` | Upload-batch counters derived from photos |
| `…05_counter_locking.sql` | Race-free counters (row lock before counting) — see ARCHITECTURE ADR-11 |
| `…06_slideshow_layout.sql` | Allows `slideshow` as gallery layout |
| `…07_sync_role_from_app_metadata.sql` | Keeps `profiles.role` in sync with `auth.users.app_metadata.role` |

`supabase/seed.sql` inserts five base categories (Festival, Concert, Sport, Corporate, Nightlife).

## Entity overview

```
auth.users ─1:1─ profiles ── role → roles
                    │
events ──< albums ──< album_photos >── photos ──< photo_variants
  │  │                                   │  └──< photo_tags >── tags
  │  ├──< event_categories >── categories│
  │  ├──< event_tags >── tags            └── processing_jobs (1:1)
  │  ├──< event_photographers >── photographers ─┘ (photo credit)
  │  ├── event_secrets (1:1, password hash)
  │  ├── download_policies (1:1, nullable overrides)
  │  ├──< gallery_access >── profiles (viewer / photographer grants)
  │  └──< upload_batches ──< photos
site_settings (single row 'site', jsonb)
analytics_events · audit_logs · removal_requests · contact_messages
```

## Tables

| Table | Key columns | Notes |
|---|---|---|
| `roles` | key, rank | owner 100, admin 80, photographer 50, viewer 10 |
| `profiles` | id (= auth user), email, display_name, role, deactivated_at | created by trigger; role changes owner-only (guard trigger) |
| `photographers` | name, slug, website, instagram, profile_id | credit entities; optionally linked to a login |
| `categories`, `tags` | name, slug | trigram indexes for search |
| `events` | title, slug, event_date, end_date, location, description, credits, cover_photo_id, status, visibility, is_password_protected, is_featured, publishing_mode, gallery_layout, seo_*, photo_count, published_photo_count, translations, is_sample, deleted_at, search_vector | slug unique among live events |
| `event_secrets` | event_id, password_hash, password_version | scrypt; never readable by clients |
| `download_policies` | allow_downloads, allow_web, allow_original, allow_album_zip, allow_event_zip | `null` = inherit site setting |
| `gallery_access` | event_id, user_id, access_level | viewer or photographer |
| `albums` | event_id, title, slug, cover_photo_id, position, is_published, counts | slug unique per event |
| `upload_batches` | event_id, album_id, created_by, total_files, uploaded, processed, failed, duplicates, status | upload history |
| `photos` | event_id, original_path, original_filename, mime_type, file_size, content_hash, width, height, status (uploading/processing/ready/failed), is_published, is_featured, position, taken_at, exif, blur_data_url, dominant_color, title, caption, alt_text, photographer_id, upload_batch_id, is_sample, deleted_at | `content_hash` unique among live photos → duplicate detection |
| `photo_variants` | photo_id, kind (thumb/sm/md/lg/og), format (webp/avif/jpeg), width, height, bytes, storage_path | |
| `album_photos` | album_id, photo_id, position | a photo can be in several albums of its event |
| `processing_jobs` | photo_id, status, attempts, last_error | shaped for a future background worker |
| `site_settings` | id = 'site', data jsonb | validated by `src/lib/settings-schema.ts` (zod); invalid sections fall back to defaults |
| `analytics_events` | kind, event_id, album_id, photo_id, path, referrer_host, device | no IP, no user id, no cookies |
| `audit_logs` | actor_id, action, entity, entity_id, details | admin actions |
| `removal_requests`, `contact_messages` | name, email, … status | inserted server-side only |

## Access model (RLS)

Helper functions (all `security definer`, `search_path = ''`):
`current_role_key()`, `is_staff()` (admin/owner), `is_owner()`, `can_contribute(event)`,
`has_gallery_access(event)`, `event_is_listed(event)` (published + public/unlisted),
`event_is_open(event)` (listed + no password), `photo_is_open(photo)`, `photo_is_granted(photo)`.

| Who | Can read | Can write |
|---|---|---|
| anon | published, public/unlisted, non-protected events, their published albums/photos/variants, taxonomies, settings | nothing (forms go through server actions) |
| viewer | + private events they are granted | own profile display name |
| photographer | + events they are assigned to | upload originals into assigned events (storage policy `can_upload_original`) |
| admin / owner | everything | everything; only owner changes roles |

Password-protected events are never readable through the anon key; the server checks the signed
access cookie and then reads with the secret key. The secret key is only used in `server-only` modules.

## Counters

`photo_count` / `published_photo_count` on events and albums and the batch counters are recomputed
by triggers after every relevant change (never incremented), with a parent-row lock — exact under
parallel processing (verified with 1,000 concurrent uploads).

## RPCs

`storage_stats()`, `analytics_summary(days)`, `analytics_daily(days)`, `popular_events(days, limit)`
— staff only. `search_events(query)` — invoker rights (respects RLS).

## Storage layout

```
originals/<event_id>/<photo_id>.<ext>          private, never served publicly
media/<event_id>/<photo_id>/<kind>.<webp|avif|jpg>   private, served via signed URLs
branding/logo-<timestamp>.<ext>                  public
```
