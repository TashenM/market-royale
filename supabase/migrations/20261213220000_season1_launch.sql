-- Market Royale 1.0.0: launch.
--  1. Clears everything from the test season (trades, results, feed, invites). Player accounts stay.
--  2. Sets up Season 1: four stages of three weeks, Monday 14 December 2026 to Friday 5 March 2027.
--  3. Only the host can ever invite. No new account can become host.
--  4. Replaces the background job's secret with a new random one made inside the database.

-- ───────────── 1. clear the test season ─────────────
truncate table
  public.reactions, public.awards, public.exits, public.snapshots, public.positions, public.orders,
  public.cash_events, public.week_results, public.stage_results, public.accounts, public.stages, public.seasons,
  public.invites, public.api_hits
restart identity;

delete from public.mr_meta where key = 'closed_for';
update public.players set guide = '{}'::jsonb;   -- everyone sees the welcome guide once on launch day

-- ───────────── 2. Season 1 ─────────────
-- Stage weeks run Monday to Friday. A week closes on its last trading day (from the official market calendar),
-- so the short Christmas and New Year weeks close on Thursday 24 and Thursday 31 December.
insert into public.seasons(number, name, starts_on, ends_on)
values (1, 'Season 1', date '2026-12-14', date '2027-03-05');

insert into public.stages(season_id, number, starts_on, ends_on, starting_cash, weekly_topup, points_weight)
select s.id, x.n, x.a, x.b, 1000, 100, 1
from public.seasons s,
     (values (1, date '2026-12-14', date '2027-01-01'),
             (2, date '2027-01-04', date '2027-01-22'),
             (3, date '2027-01-25', date '2027-02-12'),
             (4, date '2027-02-15', date '2027-03-05')) as x(n, a, b)
where s.number = 1;

-- ───────────── 3. one host, and only the host invites ─────────────
-- New accounts never become host. The only exception is the very first account on an empty game.
create or replace function public.on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_app_meta_data->>'invited', '') <> 'true' and exists (select 1 from players) then
    return new;   -- not invited: no player profile, so no access to the game
  end if;
  insert into players(id, display_name, is_admin)
  values (new.id,
          left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), split_part(new.email, '@', 1)), 20),
          not exists (select 1 from players))
  on conflict (id) do nothing;
  perform mr_ensure_accounts();
  return new;
end $$;

-- A second host can't be created by any route, including the database dashboard.
create or replace function public.mr_one_host() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.is_admin and exists (select 1 from players where is_admin and id <> new.id) then
    raise exception 'Market Royale has one host.';
  end if;
  return new;
end $$;
drop trigger if exists players_one_host on public.players;
create trigger players_one_host before insert or update of is_admin on public.players
  for each row execute function public.mr_one_host();
revoke execute on function public.mr_one_host() from public, anon, authenticated;

-- Players can still only change their name, colour, ticker and guide progress, never the host flag.
revoke update on public.players from authenticated;
grant update (display_name, color, ticker, guide) on public.players to authenticated;

-- ───────────── 4. new background job secret ─────────────
-- The 5-minute job sends the secret from Vault; the tick function now checks it against Vault too,
-- so the secret only ever exists inside the database.
create or replace function public.mr_check_run_token(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(length(p_token) >= 32, false)
     and exists (select 1 from vault.decrypted_secrets where name = 'run_token' and decrypted_secret = p_token)
$$;
revoke execute on function public.mr_check_run_token(text) from public, anon, authenticated;
grant execute on function public.mr_check_run_token(text) to service_role;

select vault.update_secret(id, encode(extensions.gen_random_bytes(32), 'hex'))
from vault.secrets where name = 'run_token';
