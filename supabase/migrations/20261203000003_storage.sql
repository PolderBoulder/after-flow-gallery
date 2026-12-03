-- After-FLOW Gallery — storage buckets & policies
--   originals : private, uploaded directly by staff / assigned photographers (TUS)
--   media     : private, derivatives written by the server, delivered via signed URLs
--   branding  : public, logo and brand assets uploaded by staff

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('originals', 'originals', false, 104857600,
     array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif']),
  ('media', 'media', false, 26214400, array['image/webp', 'image/avif', 'image/jpeg']),
  ('branding', 'branding', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- An original may only be written to a path that the server reserved in the prepare step
-- (photos row with status 'uploading'), by a user allowed to contribute to that event.
create or replace function public.can_upload_original(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photos p
    where p.original_path = p_path and p.status = 'uploading' and p.deleted_at is null
      and public.can_contribute(p.event_id))
$$;

create policy originals_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'originals' and public.can_upload_original(name));
-- TUS resumption needs to read/update its own in-flight object.
create policy originals_update_inflight on storage.objects for update to authenticated
  using (bucket_id = 'originals' and public.can_upload_original(name))
  with check (bucket_id = 'originals' and public.can_upload_original(name));
create policy originals_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'originals' and (public.is_staff() or public.can_upload_original(name)));
create policy originals_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'originals' and public.is_staff());

create policy media_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_staff());

create policy branding_staff_write on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.is_staff());
create policy branding_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'branding' and public.is_staff()) with check (bucket_id = 'branding' and public.is_staff());
create policy branding_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and public.is_staff());
