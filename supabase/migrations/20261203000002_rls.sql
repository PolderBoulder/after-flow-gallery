-- After-FLOW Gallery — Row Level Security
-- Principle: anon may read only published, public/unlisted, non-password content.
-- Staff (owner/admin) manage everything. Photographers manage photos of assigned events.
-- Private / password galleries are served by the Next.js server after it has authorised
-- the visitor (viewer grant or signed password-access cookie).

-- ---------------------------------------------------------------------------
-- Helper functions (security definer, fixed search_path, no recursion through RLS)
-- ---------------------------------------------------------------------------
create or replace function public.current_role_key()
returns text language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.deactivated_at is null
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_key() in ('owner', 'admin'), false)
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_key() = 'owner', false)
$$;

create or replace function public.can_contribute(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_staff() or exists (
    select 1 from public.gallery_access g
    join public.profiles pr on pr.id = g.user_id and pr.deactivated_at is null
    where g.event_id = p_event and g.user_id = auth.uid() and g.access_level = 'photographer'
      and pr.role in ('photographer', 'admin', 'owner'))
$$;

create or replace function public.has_gallery_access(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_staff() or exists (
    select 1 from public.gallery_access g
    join public.profiles pr on pr.id = g.user_id and pr.deactivated_at is null
    where g.event_id = p_event and g.user_id = auth.uid())
$$;

-- Event is readable by anyone (metadata only; password events included so the unlock page can render).
create or replace function public.event_is_listed(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e
    where e.id = p_event and e.deleted_at is null and e.status = 'published'
      and e.visibility in ('public', 'unlisted'))
$$;

-- Event photos are openly readable (no password, not private).
create or replace function public.event_is_open(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e
    where e.id = p_event and e.deleted_at is null and e.status = 'published'
      and e.visibility in ('public', 'unlisted') and not e.is_password_protected)
$$;

create or replace function public.photo_is_open(p_photo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photos p
    where p.id = p_photo and p.deleted_at is null and p.status = 'ready' and p.is_published
      and public.event_is_open(p.event_id))
$$;

-- Viewer with an explicit grant may see published photos of a private event.
create or replace function public.photo_is_granted(p_photo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photos p
    join public.events e on e.id = p.event_id
    where p.id = p_photo and p.deleted_at is null and p.status = 'ready' and p.is_published
      and e.deleted_at is null and e.status = 'published'
      and public.has_gallery_access(p.event_id))
$$;

-- Lock down: prevent privilege escalation through profile updates.
create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.role is distinct from old.role or new.deactivated_at is distinct from old.deactivated_at)
     and auth.uid() is not null and not public.is_owner() then
    raise exception 'Only the owner can change roles or deactivate users';
  end if;
  if new.email is distinct from old.email and auth.uid() is not null then
    new.email := old.email;  -- email is mirrored from auth.users, never edited here
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.roles               enable row level security;
alter table public.profiles            enable row level security;
alter table public.photographers       enable row level security;
alter table public.categories          enable row level security;
alter table public.tags                enable row level security;
alter table public.events              enable row level security;
alter table public.event_secrets       enable row level security;
alter table public.event_categories    enable row level security;
alter table public.event_tags          enable row level security;
alter table public.event_photographers enable row level security;
alter table public.gallery_access      enable row level security;
alter table public.download_policies   enable row level security;
alter table public.albums              enable row level security;
alter table public.upload_batches      enable row level security;
alter table public.photos              enable row level security;
alter table public.photo_variants      enable row level security;
alter table public.album_photos        enable row level security;
alter table public.photo_tags          enable row level security;
alter table public.processing_jobs     enable row level security;
alter table public.site_settings       enable row level security;
alter table public.analytics_events    enable row level security;
alter table public.audit_logs          enable row level security;
alter table public.removal_requests    enable row level security;
alter table public.contact_messages    enable row level security;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------
-- roles: readable by signed-in users
create policy roles_read on public.roles for select to authenticated using (true);

-- profiles
create policy profiles_self_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_owner()) with check (id = auth.uid() or public.is_owner());

-- public taxonomies
create policy photographers_read on public.photographers for select using (true);
create policy photographers_staff on public.photographers for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy categories_read on public.categories for select using (true);
create policy categories_staff on public.categories for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy tags_read on public.tags for select using (true);
create policy tags_staff on public.tags for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- events
create policy events_public_read on public.events for select
  using (deleted_at is null and status = 'published' and visibility in ('public', 'unlisted'));
create policy events_member_read on public.events for select to authenticated
  using (public.has_gallery_access(id));
create policy events_staff on public.events for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- secrets: staff only
create policy event_secrets_staff on public.event_secrets for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- event link tables
create policy event_categories_read on public.event_categories for select using (public.event_is_listed(event_id) or public.has_gallery_access(event_id));
create policy event_categories_staff on public.event_categories for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy event_tags_read on public.event_tags for select using (public.event_is_listed(event_id) or public.has_gallery_access(event_id));
create policy event_tags_staff on public.event_tags for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy event_photographers_read on public.event_photographers for select using (public.event_is_listed(event_id) or public.has_gallery_access(event_id));
create policy event_photographers_staff on public.event_photographers for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- gallery access
create policy gallery_access_self on public.gallery_access for select to authenticated
  using (user_id = auth.uid() or public.is_staff());
create policy gallery_access_staff on public.gallery_access for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- download policies
create policy download_policies_read on public.download_policies for select using (public.event_is_listed(event_id) or public.has_gallery_access(event_id));
create policy download_policies_staff on public.download_policies for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- albums
create policy albums_public_read on public.albums for select
  using (deleted_at is null and is_published and public.event_is_listed(event_id));
create policy albums_member_read on public.albums for select to authenticated
  using (deleted_at is null and public.has_gallery_access(event_id));
create policy albums_staff on public.albums for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- upload batches
create policy upload_batches_own on public.upload_batches for select to authenticated
  using (created_by = auth.uid() or public.is_staff());
create policy upload_batches_staff on public.upload_batches for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy upload_batches_contrib_insert on public.upload_batches for insert to authenticated
  with check (created_by = auth.uid() and public.can_contribute(event_id));
create policy upload_batches_contrib_update on public.upload_batches for update to authenticated
  using (created_by = auth.uid() and public.can_contribute(event_id))
  with check (created_by = auth.uid() and public.can_contribute(event_id));

-- photos
create policy photos_public_read on public.photos for select
  using (deleted_at is null and status = 'ready' and is_published and public.event_is_open(event_id));
create policy photos_viewer_read on public.photos for select to authenticated
  using (public.photo_is_granted(id));
create policy photos_staff on public.photos for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy photos_contrib_read on public.photos for select to authenticated
  using (public.can_contribute(event_id));
create policy photos_contrib_write on public.photos for update to authenticated
  using (public.can_contribute(event_id)) with check (public.can_contribute(event_id));

-- variants
create policy photo_variants_read on public.photo_variants for select
  using (public.photo_is_open(photo_id) or public.photo_is_granted(photo_id));
create policy photo_variants_staff on public.photo_variants for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- album membership
create policy album_photos_read on public.album_photos for select
  using (public.photo_is_open(photo_id) or public.photo_is_granted(photo_id));
create policy album_photos_staff on public.album_photos for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy photo_tags_read on public.photo_tags for select
  using (public.photo_is_open(photo_id) or public.photo_is_granted(photo_id));
create policy photo_tags_staff on public.photo_tags for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- processing jobs
create policy processing_jobs_staff on public.processing_jobs for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- settings: everyone may read (contains public-safe data only), staff write
create policy site_settings_read on public.site_settings for select using (true);
create policy site_settings_staff on public.site_settings for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- analytics: written by the server (secret key), read by staff
create policy analytics_staff_read on public.analytics_events for select to authenticated using (public.is_staff());
create policy analytics_owner_delete on public.analytics_events for delete to authenticated using (public.is_owner());

-- audit log: read by staff; append-only (inserted by server)
create policy audit_staff_read on public.audit_logs for select to authenticated using (public.is_staff());

-- privacy inbox: written by the server (rate limited), handled by staff
create policy removal_requests_staff on public.removal_requests for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy contact_messages_staff on public.contact_messages for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- Staff-only RPCs (checked inside, so they are safe to grant to authenticated)
-- ---------------------------------------------------------------------------
create or replace function public.storage_stats()
returns table (originals_bytes bigint, variants_bytes bigint, photo_count bigint, variant_count bigint, trashed_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  return query select
    (select coalesce(sum(file_size), 0)::bigint from public.photos),
    (select coalesce(sum(bytes), 0)::bigint from public.photo_variants),
    (select count(*)::bigint from public.photos where deleted_at is null),
    (select count(*)::bigint from public.photo_variants),
    (select count(*)::bigint from public.photos where deleted_at is not null);
end $$;

create or replace function public.analytics_summary(p_days int default 30)
returns table (kind text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  return query select a.kind, count(*)::bigint from public.analytics_events a
    where a.created_at > now() - make_interval(days => greatest(p_days, 1))
    group by a.kind;
end $$;

create or replace function public.analytics_daily(p_days int default 30)
returns table (day date, kind text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  return query select (a.created_at at time zone 'utc')::date, a.kind, count(*)::bigint
    from public.analytics_events a
    where a.created_at > now() - make_interval(days => greatest(p_days, 1))
    group by 1, 2 order by 1;
end $$;

create or replace function public.popular_events(p_days int default 30, p_limit int default 8)
returns table (event_id uuid, title text, slug text, views bigint, downloads bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  return query select e.id, e.title, e.slug,
      count(*) filter (where a.kind in ('event_view', 'photo_view'))::bigint,
      count(*) filter (where a.kind in ('download', 'zip_download'))::bigint
    from public.analytics_events a join public.events e on e.id = a.event_id
    where a.created_at > now() - make_interval(days => greatest(p_days, 1))
    group by e.id, e.title, e.slug
    order by 4 desc
    limit greatest(p_limit, 1);
end $$;

-- Public search: runs with the caller's rights, so RLS limits results to visible events.
create or replace function public.search_events(p_query text)
returns setof public.events
language sql stable security invoker set search_path = '' as $$
  with q as (select trim(coalesce(p_query, '')) as t)
  select e.* from public.events e, q
  where q.t <> '' and (
       e.search_vector @@ websearch_to_tsquery('simple'::regconfig, q.t)
    or e.title ilike '%' || q.t || '%'
    or e.location ilike '%' || q.t || '%'
    or exists (select 1 from public.event_categories ec join public.categories c on c.id = ec.category_id
               where ec.event_id = e.id and c.name ilike '%' || q.t || '%')
    or exists (select 1 from public.event_tags et join public.tags t on t.id = et.tag_id
               where et.event_id = e.id and t.name ilike '%' || q.t || '%')
    or exists (select 1 from public.event_photographers ep join public.photographers ph on ph.id = ep.photographer_id
               where ep.event_id = e.id and ph.name ilike '%' || q.t || '%')
    or exists (select 1 from public.albums a
               where a.event_id = e.id and a.deleted_at is null and a.is_published and a.title ilike '%' || q.t || '%')
    or to_char(e.event_date, 'YYYY') = q.t
  )
  order by ts_rank(e.search_vector, websearch_to_tsquery('simple'::regconfig, q.t)) desc, e.event_date desc nulls last
  limit 60;
$$;

-- Function privileges: helpers used inside policies must be executable by anon/authenticated.
revoke execute on function public.refresh_event_counts(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_album_counts(uuid) from public, anon, authenticated;
revoke execute on function public.storage_stats() from public, anon;
revoke execute on function public.analytics_summary(int) from public, anon;
revoke execute on function public.analytics_daily(int) from public, anon;
revoke execute on function public.popular_events(int, int) from public, anon;
