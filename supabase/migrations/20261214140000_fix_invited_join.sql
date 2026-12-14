-- Market Royale 1.0.3: invited players weren't getting a player profile.
-- Supabase creates the login first and adds the "invited" flag a moment later, so the sign-up step saw an
-- uninvited login and skipped the profile. Now it also runs when the flag is added, the join step makes sure of it,
-- and anyone already caught by this is repaired.

-- Creates the player profile (and their stage money) for an invited login. Safe to call more than once.
create or replace function public.mr_make_player(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u record;
begin
  select id, email, raw_user_meta_data, raw_app_meta_data into u from auth.users where id = p_user;
  if not found then return; end if;
  if coalesce(u.raw_app_meta_data->>'invited', '') <> 'true' and exists (select 1 from players) then return; end if;
  insert into players(id, display_name, is_admin)
  values (u.id,
          left(coalesce(nullif(trim(u.raw_user_meta_data->>'display_name'), ''), split_part(u.email, '@', 1)), 20),
          not exists (select 1 from players))
  on conflict (id) do nothing;
  perform mr_ensure_accounts();
end $$;
revoke execute on function public.mr_make_player(uuid) from public, anon, authenticated;
grant execute on function public.mr_make_player(uuid) to service_role;

create or replace function public.on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform mr_make_player(new.id);
  return new;
end $$;

-- Run again when the invited flag is added after the login was created.
drop trigger if exists on_user_invited on auth.users;
create trigger on_user_invited after update of raw_app_meta_data on auth.users
  for each row when (new.raw_app_meta_data->>'invited' = 'true'
                     and coalesce(old.raw_app_meta_data->>'invited', '') <> 'true')
  execute function public.on_new_user();

-- Repair: invited logins with no profile get one now.
select public.mr_make_player(u.id)
from auth.users u
where u.raw_app_meta_data->>'invited' = 'true'
  and not exists (select 1 from public.players p where p.id = u.id);

-- ...and the code each of them claimed (claimed within two minutes before the login) is marked as used.
update public.invites i set used_by = u.id, used_at = u.created_at
from auth.users u
where i.used_at is null and i.claimed_at is not null
  and u.raw_app_meta_data->>'invited' = 'true'
  and i.claimed_at between u.created_at - interval '2 minutes' and u.created_at
  and not exists (select 1 from public.invites x where x.used_by = u.id);
