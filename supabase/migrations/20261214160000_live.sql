-- Market Royale 1.1.0: live updates every minute, the Today race, a watchlist, easier browsing.

-- ───────────── every minute while the market is open, every 5 minutes otherwise ─────────────
-- The job only calls the server when there's something to do, so quiet hours cost nothing extra.
select cron.unschedule('mr-tick') where exists (select 1 from cron.job where jobname = 'mr-tick');
select cron.schedule('mr-tick', '* * * * *', $job$
  select net.http_post(
    url := 'https://bnmyjjpryfjyfvebtfje.supabase.co/functions/v1/tick',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-run-token', (select decrypted_secret from vault.decrypted_secrets where name = 'run_token')),
    body := '{}'::jsonb, timeout_milliseconds := 55000)
  where coalesce((select is_open from public.market_clock where id = 1), false)
     or extract(minute from now())::int % 5 = 0
$job$);

-- A run that's still going makes the next one skip, so two never overlap.
create or replace function public.mr_tick_lock() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into mr_meta(key, value, updated_at) values ('tick_lock', '1', now())
  on conflict (key) do update set value = '1', updated_at = now()
    where mr_meta.value <> '1' or mr_meta.updated_at < now() - interval '90 seconds';
  return found;
end $$;
create or replace function public.mr_tick_unlock() returns void
language sql security definer set search_path = public as $$
  update mr_meta set value = '0', updated_at = now() where key = 'tick_lock'
$$;
revoke execute on function public.mr_tick_lock(), public.mr_tick_unlock() from public, anon, authenticated;
grant execute on function public.mr_tick_lock(), public.mr_tick_unlock() to service_role;

-- ───────────── live push ─────────────
-- Each run updates the one market_clock row; the app listens for that single change (one message a minute per
-- player) and then refreshes what's on screen. Players can already read market_clock.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'market_clock') then
    alter publication supabase_realtime add table public.market_clock;
  end if;
end $$;

-- ───────────── lighter week chart ─────────────
create or replace function public.mr_race_inner(p_stage bigint default null, p_week int default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare st stages; t0 timestamptz; t1 timestamptz; today0 timestamptz; res jsonb;
begin
  select * into st from stages where id = coalesce(p_stage, (mr_active_stage()).id,
                                                    (select id from stages order by starts_on desc limit 1));
  if st.id is null then return null; end if;
  if p_week is not null then
    t0 := ((st.starts_on + (p_week - 1) * 7)::timestamp + time '09:30') at time zone 'America/New_York';
    t1 := mr_week_close(st, p_week);
  else
    t0 := (st.starts_on::timestamp + time '09:30') at time zone 'America/New_York';
    t1 := mr_week_close(st, 3);
  end if;
  today0 := (mr_ny_today()::timestamp) at time zone 'America/New_York';

  with acc as (
    select a.id, a.player_id, a.deposits,
           case when p_week is null then 0 else mr_week_base(a.id, p_week) end as base,
           mr_equity(a.id) as eq
    from accounts a where a.stage_id = st.id
  ),
  pts as (   -- one point per 15 minutes in a week; one per hour across a stage (the Today view has every minute)
    select distinct on (s.account_id, date_bin(case when p_week is null then interval '1 hour' else interval '15 minutes' end, s.at, timestamptz '2000-01-01'))
           s.account_id, s.at, s.equity - s.deposits as e
    from snapshots s join acc on acc.id = s.account_id
    where s.at > t0 and s.at <= t1
    order by s.account_id, date_bin(case when p_week is null then interval '1 hour' else interval '15 minutes' end, s.at, timestamptz '2000-01-01'), s.at desc
  ),
  prev as (  -- the last value before today, for today's move and rank change
    select distinct on (s.account_id) s.account_id, s.equity, s.deposits
    from snapshots s join acc on acc.id = s.account_id
    where s.at < today0 order by s.account_id, s.at desc
  )
  select jsonb_build_object(
    'stage', jsonb_build_object('id', st.id, 'number', st.number, 'status', st.status),
    'week', p_week, 'week_now', case when st.status = 'active' then mr_week_of(st, mr_ny_today()) end, 'starts_at', t0, 'ends_at', t1, 'today', today0,
    'players', coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.display_name, 'color', p.color, 'ticker', p.ticker, 'me', p.id = auth.uid(),
        'now', round(acc.eq - acc.deposits - acc.base, 2),
        'prev', case when pv.account_id is not null then round(pv.equity - pv.deposits - acc.base, 2) end,
        'today_pct', case when pv.equity > 0 then round(((acc.eq - acc.deposits) - (pv.equity - pv.deposits)) / pv.equity * 100, 2) end,
        -- stage view: each week's result (null until that week starts), adding up to the stage total
        'weeks', case when p_week is null then (
          select jsonb_agg(case when st.starts_on + (w - 1) * 7 > mr_ny_today() then null
                 else round(case when w < 3 and st.starts_on + w * 7 <= mr_ny_today() then mr_week_base(acc.id, w + 1)
                                 else acc.eq - acc.deposits end - mr_week_base(acc.id, w), 2) end order by w)
          from generate_series(1, 3) w) end,
        'trophies', (select jsonb_build_object('day', count(*) filter (where aw.kind = 'day'), 'swing', count(*) filter (where aw.kind = 'swing'))
                     from awards aw where aw.player_id = p.id),
        'series', (select coalesce(jsonb_agg(jsonb_build_array(x.at, round(x.e - acc.base, 2)) order by x.at), '[]'::jsonb)
                   from pts x where x.account_id = acc.id)
      ) order by acc.eq - acc.deposits - acc.base desc), '[]'::jsonb))
  into res
  from acc join players p on p.id = acc.player_id left join prev pv on pv.account_id = acc.id;
  return res;
end $$;

-- ───────────── the Today race ─────────────
-- One trading day, a point every minute, everyone measured from where they stood before the open.
-- Shows the latest day that has opened in the stage; before the first open, the next day.
create or replace function public.mr_race_day_inner(p_stage bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare st stages; d market_days; res jsonb;
begin
  select * into st from stages where id = coalesce(p_stage, (mr_active_stage()).id,
                                                    (select id from stages where status <> 'upcoming' order by starts_on desc limit 1));
  if st.id is null then return null; end if;
  select * into d from market_days where day between st.starts_on and st.ends_on and open_at <= now() order by day desc limit 1;
  if d.day is null then
    select * into d from market_days where day between greatest(st.starts_on, mr_ny_today()) and st.ends_on order by day limit 1;
  end if;
  if d.day is null then return null; end if;

  with acc as (
    select a.id, a.player_id, a.deposits, mr_equity(a.id) as eq from accounts a where a.stage_id = st.id
  ),
  base as (   -- where each player stood before the open
    select distinct on (s.account_id) s.account_id, s.equity, s.equity - s.deposits as b
    from snapshots s join acc on acc.id = s.account_id where s.at < d.open_at order by s.account_id, s.at desc
  ),
  pts as (
    select s.account_id, s.at, s.equity - s.deposits as e
    from snapshots s join acc on acc.id = s.account_id where s.at >= d.open_at and s.at <= d.close_at
  )
  select jsonb_build_object(
    'stage', jsonb_build_object('id', st.id, 'number', st.number, 'status', st.status),
    'week', null, 'day', d.day, 'early', d.early,
    'week_now', case when st.status = 'active' then mr_week_of(st, mr_ny_today()) end,
    'starts_at', d.open_at, 'ends_at', d.close_at, 'today', d.open_at,
    'players', coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.display_name, 'color', p.color, 'ticker', p.ticker, 'me', p.id = auth.uid(),
        'now', round(acc.eq - acc.deposits - coalesce(bs.b, 0), 2),
        'prev', null,
        'today_pct', case when coalesce(bs.equity, acc.deposits) > 0
                          then round((acc.eq - acc.deposits - coalesce(bs.b, 0)) / coalesce(bs.equity, acc.deposits) * 100, 2) end,
        'weeks', null,
        'trophies', (select jsonb_build_object('day', count(*) filter (where aw.kind = 'day'), 'swing', count(*) filter (where aw.kind = 'swing'))
                     from awards aw where aw.player_id = p.id),
        'series', (select coalesce(jsonb_agg(jsonb_build_array(x.at, round(x.e - coalesce(bs.b, 0), 2)) order by x.at), '[]'::jsonb)
                   from pts x where x.account_id = acc.id)
      ) order by acc.eq - acc.deposits - coalesce(bs.b, 0) desc), '[]'::jsonb))
  into res
  from acc join players p on p.id = acc.player_id left join base bs on bs.account_id = acc.id;
  return res;
end $$;
revoke execute on function public.mr_race_day_inner(bigint) from public, anon, authenticated;

create or replace function public.race_day(p_stage bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin perform mr_require_player(); return mr_race_day_inner(p_stage); end $$;
revoke execute on function public.race_day(bigint) from public, anon;
grant execute on function public.race_day(bigint) to authenticated;

-- Industry from the company profile (saved with the logo), shown for stocks outside the catalog.
alter table public.assets add column if not exists industry text;

-- ───────────── watchlist (starred stocks) ─────────────
create table if not exists public.watchlist (
  player_id uuid not null default auth.uid() references public.players(id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z.\-]{1,10}$'),
  added_at timestamptz not null default now(),
  primary key (player_id, symbol)
);
alter table public.watchlist enable row level security;
grant select, insert, delete on public.watchlist to authenticated;
grant all on public.watchlist to service_role;
drop policy if exists own_read on public.watchlist;
drop policy if exists own_add on public.watchlist;
drop policy if exists own_remove on public.watchlist;
create policy own_read on public.watchlist for select to authenticated using (player_id = auth.uid());
create policy own_add on public.watchlist for insert to authenticated
  with check (player_id = auth.uid() and mr_is_player() and (select count(*) from public.watchlist w where w.player_id = auth.uid()) < 60);
create policy own_remove on public.watchlist for delete to authenticated using (player_id = auth.uid());
