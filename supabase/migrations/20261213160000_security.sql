-- Market Royale 0.13.0: security fixes from the 13 Dec sweep.

-- 1. Invite-only on the server: only accounts created through an invite (a flag only the server can set),
--    or the very first account (the host), get a player profile.
create or replace function public.on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_app_meta_data->>'invited', '') <> 'true' and exists (select 1 from players) then
    return new;   -- not invited: no player profile, so no access to the game
  end if;
  insert into players(id, display_name, is_admin)
  values (new.id,
          left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), split_part(new.email, '@', 1)), 20),
          not exists (select 1 from players where is_admin))
  on conflict (id) do nothing;
  perform mr_ensure_accounts();
  return new;
end $$;

create or replace function public.mr_is_player() returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from players where id = auth.uid()) $$;
revoke execute on function public.mr_is_player() from public, anon;
grant execute on function public.mr_is_player() to authenticated;

-- Shared tables: readable by players only, not by any signed-in account.
do $$ declare t text; begin
  foreach t in array array['assets','awards','market_clock','market_days','players','prices','seasons','stage_results','stages','week_results'] loop
    execute format('drop policy if exists r on public.%I', t);
    execute format('create policy r on public.%I for select to authenticated using (public.mr_is_player())', t);
  end loop;
end $$;

-- Player-facing functions: wrap each one so it refuses anyone who isn't a player.
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'mr_group_feed_inner') then
    alter function public.group_feed(timestamptz, int) rename to mr_group_feed_inner;
    alter function public.race(bigint, int) rename to mr_race_inner;
    alter function public.season_table(bigint) rename to mr_season_table_inner;
    alter function public.stage_ladder(bigint) rename to mr_stage_ladder_inner;
  end if;
end $$;
revoke execute on function public.mr_group_feed_inner(timestamptz, int), public.mr_race_inner(bigint, int),
  public.mr_season_table_inner(bigint), public.mr_stage_ladder_inner(bigint) from public, anon, authenticated;

create or replace function public.mr_require_player() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not mr_is_player() then raise exception 'This game is invite only.' using errcode = '42501'; end if;
end $$;
revoke execute on function public.mr_require_player() from public, anon, authenticated;

create or replace function public.group_feed(p_before timestamptz default null, p_limit int default 60) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin perform mr_require_player(); return mr_group_feed_inner(p_before, p_limit); end $$;
create or replace function public.race(p_stage bigint default null, p_week int default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin perform mr_require_player(); return mr_race_inner(p_stage, p_week); end $$;
create or replace function public.season_table(p_season bigint default null)
returns table(player_id uuid, display_name text, color text, points numeric, earnings numeric, stages_played bigint, rank bigint, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
begin perform mr_require_player(); return query select * from mr_season_table_inner(p_season); end $$;
create or replace function public.stage_ladder(p_stage bigint default null)
returns table(player_id uuid, display_name text, color text, earnings numeric, equity numeric, rank bigint,
              earnings_prev numeric, is_me boolean, week_earnings numeric)
language plpgsql stable security definer set search_path = public as $$
begin perform mr_require_player(); return query select * from mr_stage_ladder_inner(p_stage); end $$;

-- 2. Nothing is callable without signing in.
revoke execute on function public.group_feed(timestamptz, int), public.race(bigint, int), public.season_table(bigint),
  public.stage_ladder(bigint) from public, anon;
grant execute on function public.group_feed(timestamptz, int), public.race(bigint, int), public.season_table(bigint),
  public.stage_ladder(bigint) to authenticated;

-- 3 and 4. Limits on what players can edit.
update public.players set color = '#5b5bff' where color is not null and color !~ '^#[0-9a-fA-F]{6}$';
do $$ begin
  alter table public.players add constraint players_color_format check (color is null or color ~ '^#[0-9a-fA-F]{6}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.players add constraint players_name_length check (char_length(display_name) between 1 and 20);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.players add constraint players_guide_size check (pg_column_size(guide) <= 2048);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.reactions add constraint reactions_key_format check (event_key ~ '^[owsja]:[A-Za-z0-9:-]{1,60}$');
exception when duplicate_object then null; end $$;

create or replace function public.react(p_key text, p_emoji text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform mr_require_player();
  if p_key !~ '^[owsja]:[A-Za-z0-9:-]{1,60}$' then raise exception 'That item can''t be reacted to.'; end if;
  delete from reactions where event_key = p_key and player_id = auth.uid() and emoji = p_emoji;
  if found then return false; end if;
  insert into reactions(event_key, player_id, emoji) values (p_key, auth.uid(), p_emoji);
  return true;
end $$;

-- 7. Advisor warnings: fixed search paths; the ticker trigger isn't callable on its own.
alter function public.mr_feed_delay() set search_path = public;
alter function public.mr_new_code() set search_path = public, extensions;
alter function public.mr_ny_today() set search_path = public;
alter function public.mr_points_for(int) set search_path = public;
alter function public.mr_week_of(stages, date) set search_path = public;
revoke execute on function public.mr_players_ticker() from public, anon, authenticated;

-- 8. A light per-player rate limit for the trading API (checked by the server).
create table if not exists public.api_hits (
  player_id uuid not null,
  minute timestamptz not null,
  hits int not null default 0,
  primary key (player_id, minute)
);
alter table public.api_hits enable row level security;
grant all on public.api_hits to service_role;
create or replace function public.mr_api_hit(p_player uuid) returns int
language sql security definer set search_path = public as $$
  with x as (
    insert into api_hits(player_id, minute, hits) values (p_player, date_trunc('minute', now()), 1)
    on conflict (player_id, minute) do update set hits = api_hits.hits + 1 returning hits),
  tidy as (delete from api_hits where minute < now() - interval '1 hour')
  select hits from x
$$;
revoke execute on function public.mr_api_hit(uuid) from public, anon, authenticated;
grant execute on function public.mr_api_hit(uuid) to service_role;
