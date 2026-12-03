-- After-FLOW Gallery — core schema
-- Tables, constraints, indexes, triggers. RLS lives in 20261203000002_rls.sql,
-- storage buckets/policies in 20261203000003_storage.sql.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Users, roles, profiles
-- ---------------------------------------------------------------------------
create table public.roles (
  key         text primary key check (key ~ '^[a-z_]+$'),
  name        text not null,
  description text not null default '',
  rank        int  not null unique          -- higher = more privileges
);

insert into public.roles (key, name, description, rank) values
  ('owner',        'Owner',        'Full platform access, user management, destructive operations.', 100),
  ('admin',        'Administrator','Website, event, album and photograph management.',              80),
  ('photographer', 'Photographer', 'Upload and manage photographs for assigned events.',             40),
  ('viewer',       'Viewer',       'Access to assigned private galleries.',                           10);

create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text not null,
  display_name   text not null default '',
  role           text not null default 'viewer' references public.roles (key) on update cascade,
  deactivated_at timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile for every auth user. The role can only come from app_metadata,
-- which is writable exclusively with the secret (service-role) key.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  requested text := coalesce(new.raw_app_meta_data ->> 'role', 'viewer');
begin
  if not exists (select 1 from public.roles where key = requested) then
    requested := 'viewer';
  end if;
  insert into public.profiles (id, email, display_name, role)
  values (new.id, coalesce(new.email, ''),
          coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1)),
          requested)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Taxonomies & people
-- ---------------------------------------------------------------------------
create table public.photographers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  bio         text not null default '',
  website     text,
  instagram   text,
  profile_id  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index photographers_name_trgm on public.photographers using gin (name extensions.gin_trgm_ops);
create trigger photographers_updated_at before update on public.photographers
  for each row execute function public.set_updated_at();

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 80),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  position    int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

create table public.tags (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 60),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tags_name_trgm on public.tags using gin (name extensions.gin_trgm_ops);
create trigger tags_updated_at before update on public.tags
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Events & albums
-- ---------------------------------------------------------------------------
create table public.events (
  id                    uuid primary key default gen_random_uuid(),
  title                 text not null check (length(title) between 1 and 160),
  slug                  text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  event_date            date,
  end_date              date,
  location              text not null default '',
  description           text not null default '',
  credits               text not null default '',          -- free-text photographer credits
  cover_photo_id        uuid,                                -- FK added after photos table
  status                text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  visibility            text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  is_password_protected boolean not null default false,
  is_featured           boolean not null default false,
  publishing_mode       text not null default 'inherit' check (publishing_mode in ('inherit', 'auto', 'manual')),
  gallery_layout        text check (gallery_layout in ('masonry', 'justified', 'grid', 'editorial')),
  seo_title             text not null default '',
  seo_description       text not null default '',
  photo_count           int  not null default 0,            -- ready, not deleted
  published_photo_count int  not null default 0,            -- ready, published, not deleted
  translations          jsonb not null default '{}'::jsonb, -- reserved: per-language overrides
  is_sample             boolean not null default false,     -- development sample content
  published_at          timestamptz,
  created_by            uuid references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz,
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(location, '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'C')
  ) stored,
  constraint events_dates_chk check (end_date is null or event_date is null or end_date >= event_date)
);
create unique index events_slug_uniq on public.events (slug) where deleted_at is null;
create index events_public_idx on public.events (status, visibility, event_date desc) where deleted_at is null;
create index events_featured_idx on public.events (is_featured) where is_featured and deleted_at is null;
create index events_search_idx on public.events using gin (search_vector);
create index events_title_trgm on public.events using gin (title extensions.gin_trgm_ops);
create index events_location_trgm on public.events using gin (location extensions.gin_trgm_ops);
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

-- Secrets are split from events so that public read policies can never expose them.
create table public.event_secrets (
  event_id         uuid primary key references public.events (id) on delete cascade,
  password_hash    text,
  password_version int not null default 1,
  updated_at       timestamptz not null default now()
);
create trigger event_secrets_updated_at before update on public.event_secrets
  for each row execute function public.set_updated_at();

create table public.event_categories (
  event_id    uuid not null references public.events (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (event_id, category_id)
);
create index event_categories_category_idx on public.event_categories (category_id);

create table public.event_tags (
  event_id uuid not null references public.events (id) on delete cascade,
  tag_id   uuid not null references public.tags (id) on delete cascade,
  primary key (event_id, tag_id)
);
create index event_tags_tag_idx on public.event_tags (tag_id);

create table public.event_photographers (
  event_id        uuid not null references public.events (id) on delete cascade,
  photographer_id uuid not null references public.photographers (id) on delete cascade,
  primary key (event_id, photographer_id)
);
create index event_photographers_photographer_idx on public.event_photographers (photographer_id);

-- Per-user gallery access: viewers of private galleries, photographers assigned to events.
create table public.gallery_access (
  event_id     uuid not null references public.events (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  access_level text not null default 'viewer' check (access_level in ('viewer', 'photographer')),
  granted_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index gallery_access_user_idx on public.gallery_access (user_id);

-- Download policy per event. NULL = inherit the site-wide default from site_settings.
create table public.download_policies (
  event_id          uuid primary key references public.events (id) on delete cascade,
  allow_downloads   boolean,
  allow_web         boolean,
  allow_original    boolean,
  allow_album_zip   boolean,
  allow_event_zip   boolean,
  updated_at        timestamptz not null default now()
);
create trigger download_policies_updated_at before update on public.download_policies
  for each row execute function public.set_updated_at();

create table public.albums (
  id                    uuid primary key default gen_random_uuid(),
  event_id              uuid not null references public.events (id) on delete cascade,
  title                 text not null check (length(title) between 1 and 120),
  slug                  text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description           text not null default '',
  cover_photo_id        uuid,
  position              int  not null default 0,
  is_published          boolean not null default true,
  photo_count           int  not null default 0,
  published_photo_count int  not null default 0,
  translations          jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz
);
create unique index albums_event_slug_uniq on public.albums (event_id, slug) where deleted_at is null;
create index albums_event_idx on public.albums (event_id, position);
create trigger albums_updated_at before update on public.albums
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Uploads & photos
-- ---------------------------------------------------------------------------
create table public.upload_batches (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  album_id     uuid references public.albums (id) on delete set null,
  created_by   uuid references public.profiles (id) on delete set null,
  total_files  int not null default 0 check (total_files >= 0),
  uploaded     int not null default 0,
  processed    int not null default 0,
  failed       int not null default 0,
  duplicates   int not null default 0,
  status       text not null default 'open' check (status in ('open', 'completed', 'cancelled')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  completed_at timestamptz
);
create index upload_batches_created_idx on public.upload_batches (created_at desc);
create trigger upload_batches_updated_at before update on public.upload_batches
  for each row execute function public.set_updated_at();

create table public.photos (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references public.events (id) on delete cascade,
  photographer_id   uuid references public.photographers (id) on delete set null,
  uploaded_by       uuid references public.profiles (id) on delete set null,
  upload_batch_id   uuid references public.upload_batches (id) on delete set null,
  original_path     text not null unique,
  original_filename text not null default '',
  mime_type         text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif')),
  file_size         bigint not null check (file_size > 0),
  content_hash      text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  width             int check (width > 0),
  height            int check (height > 0),
  blur_data_url     text,
  dominant_color    text check (dominant_color is null or dominant_color ~ '^#[0-9a-f]{6}$'),
  taken_at          timestamptz,
  exif              jsonb not null default '{}'::jsonb,   -- sanitised: camera/lens/exposure only, never GPS
  title             text not null default '',
  caption           text not null default '',
  alt_text          text not null default '',
  status            text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'failed')),
  is_published      boolean not null default false,
  published_at      timestamptz,
  is_featured       boolean not null default false,
  position          int not null default 0,
  is_sample         boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz
);
-- One live copy of a file in the library (duplicate detection by SHA-256).
create unique index photos_hash_uniq on public.photos (content_hash) where deleted_at is null;
create index photos_event_gallery_idx on public.photos (event_id, position, taken_at, created_at)
  where deleted_at is null and status = 'ready';
create index photos_event_status_idx on public.photos (event_id, status) where deleted_at is null;
create index photos_created_idx on public.photos (created_at desc) where deleted_at is null;
create index photos_featured_idx on public.photos (is_featured) where is_featured and deleted_at is null;
create index photos_photographer_idx on public.photos (photographer_id);
create index photos_batch_idx on public.photos (upload_batch_id);
create index photos_deleted_idx on public.photos (deleted_at) where deleted_at is not null;
create index photos_filename_trgm on public.photos using gin (original_filename extensions.gin_trgm_ops);
create trigger photos_updated_at before update on public.photos
  for each row execute function public.set_updated_at();

alter table public.events
  add constraint events_cover_photo_fk foreign key (cover_photo_id) references public.photos (id) on delete set null;
alter table public.albums
  add constraint albums_cover_photo_fk foreign key (cover_photo_id) references public.photos (id) on delete set null;

create table public.photo_variants (
  id           uuid primary key default gen_random_uuid(),
  photo_id     uuid not null references public.photos (id) on delete cascade,
  kind         text not null check (kind in ('thumb', 'sm', 'md', 'lg', 'og')),
  format       text not null check (format in ('webp', 'avif', 'jpeg')),
  width        int  not null check (width > 0),
  height       int  not null check (height > 0),
  bytes        int  not null check (bytes > 0),
  storage_path text not null unique,
  created_at   timestamptz not null default now(),
  unique (photo_id, kind, format)
);

-- Album membership: a photo can appear in several albums without duplicating files.
create table public.album_photos (
  album_id uuid not null references public.albums (id) on delete cascade,
  photo_id uuid not null references public.photos (id) on delete cascade,
  position int  not null default 0,
  added_at timestamptz not null default now(),
  primary key (album_id, photo_id)
);
create index album_photos_photo_idx on public.album_photos (photo_id);
create index album_photos_order_idx on public.album_photos (album_id, position, added_at);

create table public.photo_tags (
  photo_id uuid not null references public.photos (id) on delete cascade,
  tag_id   uuid not null references public.tags (id) on delete cascade,
  primary key (photo_id, tag_id)
);
create index photo_tags_tag_idx on public.photo_tags (tag_id);

create table public.processing_jobs (
  id          uuid primary key default gen_random_uuid(),
  photo_id    uuid not null unique references public.photos (id) on delete cascade,
  status      text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed')),
  attempts    int  not null default 0,
  last_error  text,
  started_at  timestamptz,
  finished_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index processing_jobs_status_idx on public.processing_jobs (status, updated_at desc);
create trigger processing_jobs_updated_at before update on public.processing_jobs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Settings, analytics, audit, privacy
-- ---------------------------------------------------------------------------
create table public.site_settings (
  id         text primary key default 'site' check (id = 'site'),
  data       jsonb not null default '{}'::jsonb,   -- public-safe settings only, never secrets
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger site_settings_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();
insert into public.site_settings (id, data) values ('site', '{}'::jsonb);

create table public.analytics_events (
  id            bigint generated always as identity primary key,
  kind          text not null check (kind in ('page_view', 'event_view', 'photo_view', 'download', 'zip_download', 'share')),
  event_id      uuid references public.events (id) on delete set null,
  album_id      uuid references public.albums (id) on delete set null,
  photo_id      uuid references public.photos (id) on delete set null,
  path          text not null default '',
  referrer_host text not null default '',
  device        text not null default '' check (device in ('', 'mobile', 'tablet', 'desktop')),
  created_at    timestamptz not null default now()
);
create index analytics_kind_time_idx on public.analytics_events (kind, created_at desc);
create index analytics_event_idx on public.analytics_events (event_id, created_at desc);
create index analytics_photo_idx on public.analytics_events (photo_id) where photo_id is not null;

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  actor_email text not null default '',
  action      text not null,
  entity_type text not null default '',
  entity_id   text not null default '',
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_time_idx on public.audit_logs (created_at desc);

create table public.removal_requests (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(name) between 1 and 120),
  email           text not null check (length(email) between 3 and 254),
  photo_reference text not null check (length(photo_reference) between 1 and 2000),
  reason          text not null default '' check (length(reason) <= 4000),
  status          text not null default 'new' check (status in ('new', 'in_progress', 'resolved', 'rejected')),
  handled_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz
);
create index removal_requests_status_idx on public.removal_requests (status, created_at desc);

create table public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 120),
  email      text not null check (length(email) between 3 and 254),
  subject    text not null default '' check (length(subject) <= 200),
  message    text not null check (length(message) between 1 and 5000),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index contact_messages_time_idx on public.contact_messages (created_at desc);

-- ---------------------------------------------------------------------------
-- Counters (kept in sync by triggers; cheap with the partial indexes above)
-- ---------------------------------------------------------------------------
create or replace function public.refresh_event_counts(p_event uuid)
returns void language sql security definer set search_path = '' as $$
  update public.events e set
    photo_count = (select count(*) from public.photos p
                   where p.event_id = p_event and p.deleted_at is null and p.status = 'ready'),
    published_photo_count = (select count(*) from public.photos p
                   where p.event_id = p_event and p.deleted_at is null and p.status = 'ready' and p.is_published)
  where e.id = p_event;
$$;

create or replace function public.refresh_album_counts(p_album uuid)
returns void language sql security definer set search_path = '' as $$
  update public.albums a set
    photo_count = (select count(*) from public.album_photos ap join public.photos p on p.id = ap.photo_id
                   where ap.album_id = p_album and p.deleted_at is null and p.status = 'ready'),
    published_photo_count = (select count(*) from public.album_photos ap join public.photos p on p.id = ap.photo_id
                   where ap.album_id = p_album and p.deleted_at is null and p.status = 'ready' and p.is_published)
  where a.id = p_album;
$$;

create or replace function public.photos_counts_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if tg_op = 'DELETE' then
    perform public.refresh_event_counts(old.event_id);
    return old;
  end if;
  if tg_op = 'UPDATE' and
     new.status is not distinct from old.status and
     new.is_published is not distinct from old.is_published and
     new.deleted_at is not distinct from old.deleted_at and
     new.event_id = old.event_id then
    return new;
  end if;
  perform public.refresh_event_counts(new.event_id);
  if tg_op = 'UPDATE' then
    if new.event_id <> old.event_id then
      perform public.refresh_event_counts(old.event_id);
    end if;
    for r in select album_id from public.album_photos where photo_id = new.id loop
      perform public.refresh_album_counts(r.album_id);
    end loop;
  end if;
  return new;
end $$;

create trigger photos_counts after insert or update or delete on public.photos
  for each row execute function public.photos_counts_trigger();

create or replace function public.album_photos_counts_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_album_counts(old.album_id);
    return old;
  end if;
  perform public.refresh_album_counts(new.album_id);
  return new;
end $$;

create trigger album_photos_counts after insert or delete on public.album_photos
  for each row execute function public.album_photos_counts_trigger();
