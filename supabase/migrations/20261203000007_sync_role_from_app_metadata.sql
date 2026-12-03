-- Fix: Supabase Auth writes app_metadata AFTER inserting the auth.users row, so handle_new_user()
-- always saw no role and created every API/CLI/Studio-created account as 'viewer'.
-- (Admin invites were unaffected: they set the profile role explicitly.)
-- app_metadata.role is only writable with the secret key, so it is safe to treat as the source of truth.
create or replace function public.sync_profile_role()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  requested text := new.raw_app_meta_data ->> 'role';
begin
  if requested is not null
     and requested is distinct from (old.raw_app_meta_data ->> 'role')
     and exists (select 1 from public.roles where key = requested) then
    update public.profiles set role = requested where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_role_changed on auth.users;
create trigger on_auth_user_role_changed after update of raw_app_meta_data on auth.users
  for each row execute function public.sync_profile_role();

-- Repair accounts created before this fix.
update public.profiles p set role = u.raw_app_meta_data ->> 'role'
from auth.users u
where u.id = p.id
  and u.raw_app_meta_data ->> 'role' in (select key from public.roles)
  and p.role is distinct from u.raw_app_meta_data ->> 'role';
