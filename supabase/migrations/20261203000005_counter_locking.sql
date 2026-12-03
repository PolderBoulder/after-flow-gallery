-- Fix: counter refreshes raced under parallel photo processing (found by the 500-photo load test:
-- 500 ready photos, photo_count = 498). Under READ COMMITTED, two transactions computed their counts
-- before waiting on the parent row lock and the later one wrote a stale value.
-- Now each refresh first locks the parent row (FOR NO KEY UPDATE, which does not conflict with the
-- KEY SHARE locks that photo inserts take through their foreign key — FOR UPDATE deadlocked); the counting UPDATE runs as a new statement, so its
-- snapshot is taken after the lock is granted and includes every previously committed change.

create or replace function public.refresh_event_counts(p_event uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.events where id = p_event for no key update;
  update public.events e set
    photo_count = (select count(*) from public.photos p
                   where p.event_id = p_event and p.deleted_at is null and p.status = 'ready'),
    published_photo_count = (select count(*) from public.photos p
                   where p.event_id = p_event and p.deleted_at is null and p.status = 'ready' and p.is_published)
  where e.id = p_event;
end $$;

create or replace function public.refresh_album_counts(p_album uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.albums where id = p_album for no key update;
  update public.albums a set
    photo_count = (select count(*) from public.album_photos ap join public.photos p on p.id = ap.photo_id
                   where ap.album_id = p_album and p.deleted_at is null and p.status = 'ready'),
    published_photo_count = (select count(*) from public.album_photos ap join public.photos p on p.id = ap.photo_id
                   where ap.album_id = p_album and p.deleted_at is null and p.status = 'ready' and p.is_published)
  where a.id = p_album;
end $$;

create or replace function public.refresh_batch_counts(p_batch uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.upload_batches where id = p_batch for no key update;
  update public.upload_batches b set
    uploaded  = (select count(*) from public.photos p where p.upload_batch_id = p_batch and p.status <> 'uploading'),
    processed = (select count(*) from public.photos p where p.upload_batch_id = p_batch and p.status = 'ready'),
    failed    = (select count(*) from public.photos p where p.upload_batch_id = p_batch and p.status = 'failed'),
    status    = case when b.status = 'open'
                      and (select count(*) from public.photos p where p.upload_batch_id = p_batch and p.status in ('ready', 'failed'))
                          + b.duplicates >= b.total_files
                     then 'completed' else b.status end,
    completed_at = case when b.completed_at is null
                      and (select count(*) from public.photos p where p.upload_batch_id = p_batch and p.status in ('ready', 'failed'))
                          + b.duplicates >= b.total_files
                     then now() else b.completed_at end
  where b.id = p_batch;
end $$;
revoke execute on function public.refresh_batch_counts(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_event_counts(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_album_counts(uuid) from public, anon, authenticated;

-- Repair any counters written by the old functions.
select public.refresh_event_counts(id) from public.events;
select public.refresh_album_counts(id) from public.albums;
