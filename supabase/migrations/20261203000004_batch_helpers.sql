-- Upload batch counters are derived from the photos that belong to the batch,
-- so parallel uploads never race on read-modify-write.
create or replace function public.refresh_batch_counts(p_batch uuid)
returns void language sql security definer set search_path = '' as $$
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
$$;
revoke execute on function public.refresh_batch_counts(uuid) from public, anon, authenticated;
