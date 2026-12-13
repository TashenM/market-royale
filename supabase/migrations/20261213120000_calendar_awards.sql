-- Market Royale 0.10.0
--  * the official trading calendar (holidays, early closes), synced daily by the game clock
--  * weeks and stages end at the close of their last real trading day
--  * awards: Day trader of the day and Swing trader of the week (bragging rights, no points)

create table if not exists public.market_days (
  day date primary key,
  open_at timestamptz not null,
  close_at timestamptz not null,
  early boolean not null default false
);
alter table public.market_days enable row level security;
grant select on public.market_days to authenticated;
grant all on public.market_days to service_role;
drop policy if exists r on public.market_days;
create policy r on public.market_days for select to authenticated using (true);

-- The close of a week's last trading day. Falls back to Friday 4 pm New York if the calendar hasn't synced.
create or replace function public.mr_week_close(p_stage stages, p_week int) returns timestamptz
language sql stable set search_path = public as $$
  select coalesce(
    (select close_at from market_days
      where day between p_stage.starts_on + (p_week - 1) * 7 and p_stage.starts_on + (p_week - 1) * 7 + 4
      order by day desc limit 1),
    ((p_stage.starts_on + (p_week - 1) * 7 + 4)::timestamp + time '16:00') at time zone 'America/New_York')
$$;
create or replace function public.mr_close_day(p_stage stages, p_week int) returns date
language sql stable set search_path = public as $$ select (mr_week_close(p_stage, p_week) at time zone 'America/New_York')::date $$;

-- Round trips: a position opened from nothing and (maybe) sold back to nothing. Forced stage-end sales aren't orders,
-- so a position still open when a stage ends never counts as closed.
create or replace function public.mr_trips(p_stage bigint)
returns table (account_id bigint, player_id uuid, symbol text, opened_at timestamptz, closed_at timestamptz, closed boolean, profit numeric)
language sql stable security definer set search_path = public as $$
  with f as (
    select o.id, o.account_id, a.player_id, o.symbol, o.filled_at, o.side, coalesce(o.realized, 0) as realized,
           case when o.side = 'buy' then o.fill_qty else -o.fill_qty end as dq
    from orders o join accounts a on a.id = o.account_id
    where a.stage_id = p_stage and o.status = 'filled'
  ), g as (
    select *, sum(dq) over w as after_qty, sum(dq) over w - dq as before_qty
    from f window w as (partition by account_id, symbol order by filled_at, id)
  ), h as (
    select *, sum(case when side = 'buy' and before_qty < 0.000001 then 1 else 0 end)
                over (partition by account_id, symbol order by filled_at, id) as trip,
           row_number() over (partition by account_id, symbol order by filled_at desc, id desc) as from_end
    from g
  ), t as (
    select account_id, player_id, symbol, trip, min(filled_at) as opened_at, max(filled_at) as closed_at,
           sum(realized) filter (where side = 'sell') as profit,
           bool_or(side = 'sell' and after_qty < 0.000001
                   and filled_at = (select max(h2.filled_at) from h h2 where h2.account_id = h.account_id and h2.symbol = h.symbol and h2.trip = h.trip)) as closed
    from h where trip > 0
    group by account_id, player_id, symbol, trip
  )
  select account_id, player_id, symbol, opened_at, closed_at, coalesce(closed, false), coalesce(profit, 0) from t
$$;

create table if not exists public.awards (
  kind text not null check (kind in ('day', 'swing')),
  period date not null,                 -- the trading day, or the Monday of the week
  stage_id bigint references public.stages(id) on delete cascade,
  player_id uuid references public.players(id) on delete cascade,
  amount numeric(14,2),
  awarded_at timestamptz not null default now(),
  primary key (kind, period)
);
alter table public.awards enable row level security;
grant select on public.awards to authenticated;
grant all on public.awards to service_role;
drop policy if exists r on public.awards;
create policy r on public.awards for select to authenticated using (true);

-- Hands out awards for finished days and weeks of a stage. Each goes to the most profitable round trip, in dollars;
-- a period with no profitable qualifying trade gets no award.
create or replace function public.mr_awards(p_stage stages, p_today date, p_after_close boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d date; w int; mon date; cd date; best record;
begin
  -- Day trader of the day: bought and fully sold the same trading day, starting from nothing
  for d in select day from market_days
           where day between p_stage.starts_on and least(p_stage.ends_on, p_today)
             and (day < p_today or p_after_close)
             and not exists (select 1 from awards where kind = 'day' and period = day) loop
    select * into best from mr_trips(p_stage.id) t
    where t.closed and t.profit > 0
      and (t.opened_at at time zone 'America/New_York')::date = d
      and (t.closed_at at time zone 'America/New_York')::date = d
    order by t.profit desc, t.closed_at limit 1;
    if best.player_id is not null then
      insert into awards(kind, period, stage_id, player_id, amount, awarded_at)
      values ('day', d, p_stage.id, best.player_id, round(best.profit, 2),
              (select close_at from market_days where day = d) + interval '6 minutes')
      on conflict do nothing;
    end if;
  end loop;
  -- Swing trader of the week: bought and sold within the week, held across at least 2 overnight closes
  for w in 1..3 loop
    mon := p_stage.starts_on + (w - 1) * 7;
    cd := mr_close_day(p_stage, w);
    continue when cd > p_today or (cd = p_today and not p_after_close);
    continue when exists (select 1 from awards where kind = 'swing' and period = mon);
    select * into best from mr_trips(p_stage.id) t
    where t.closed and t.profit > 0
      and (t.opened_at at time zone 'America/New_York')::date between mon and mon + 4
      and (t.closed_at at time zone 'America/New_York')::date between mon and mon + 4
      and (select count(*) from market_days m
           where m.day >= (t.opened_at at time zone 'America/New_York')::date
             and m.day < (t.closed_at at time zone 'America/New_York')::date) >= 2
    order by t.profit desc, t.closed_at limit 1;
    if best.player_id is not null then
      insert into awards(kind, period, stage_id, player_id, amount, awarded_at)
      values ('swing', mon, p_stage.id, best.player_id, round(best.profit, 2), mr_week_close(p_stage, w) + interval '6 minutes')
      on conflict do nothing;
    end if;
  end loop;
end $$;

create or replace function public.mr_advance(p_after_close boolean) returns text
language plpgsql security definer set search_path = public as $$
declare st stages; today date := mr_ny_today(); msg text := ''; wk int; d date;
begin
  st := mr_active_stage();
  if st.id is not null then
    wk := mr_week_of(st, today);
    perform mr_awards(st, today, p_after_close);
    -- close finished weeks: a week ends at the close of its last trading day (usually Friday, earlier around holidays)
    for w in 1..3 loop
      d := mr_close_day(st, w);
      if d < today or (d = today and p_after_close) then
        if w < 3 then perform mr_close_week(st.id, w); end if;
      end if;
    end loop;
    d := mr_close_day(st, 3);
    if d < today or (d = today and p_after_close) then
      perform mr_close_stage(st.id);
      msg := msg || 'closed stage ' || st.id || '; ';
    end if;
  end if;
  if mr_active_stage() is null then
    update stages set status = 'active'
    where id = (select id from stages where status = 'upcoming' and starts_on <= today and ends_on >= today order by starts_on limit 1)
    returning * into st;
    if st.id is not null then
      update seasons set status = 'active' where id = st.season_id and status = 'upcoming';
      msg := msg || 'opened stage ' || st.id || '; ';
    end if;
  end if;
  update seasons s set status = 'finished'
  where status = 'active' and not exists (select 1 from stages x where x.season_id = s.id and x.status <> 'finished');
  perform mr_ensure_accounts();
  perform mr_weekly_topups();
  return msg;
end $$;


create or replace function public.group_feed(p_before timestamptz default null, p_limit int default 60)
returns jsonb language sql stable security definer set search_path = public as $$
  with ev as (
    -- filled trades: amount and result, never which stock (or share count, which would give the price away)
    select 'o:' || o.id as key, coalesce(o.filled_at, o.created_at) as at, 'trade' as kind, a.player_id,
           jsonb_build_object('side', o.side,
             'amount', o.fill_value,
             'via', case when o.fill_source in ('stop', 'target') then o.fill_source end,
             'result', case when o.side = 'sell' then o.realized end,
             'result_pct', case when o.side = 'sell' and o.realized is not null and o.fill_value - o.realized > 0
                        then round(o.realized / (o.fill_value - o.realized) * 100, 1) end,
             'all', o.side = 'sell' and not exists (select 1 from positions p where p.account_id = o.account_id and p.symbol = o.symbol)) as data
    from orders o join accounts a on a.id = o.account_id
    where o.status = 'filled' and o.filled_at <= now() - mr_feed_delay()
    union all
    select 'w:' || w.stage_id || ':' || w.week, mr_week_close(s, w.week), 'week_win', w.player_id,
           jsonb_build_object('week', w.week, 'stage', s.number, 'earnings', w.earnings)
    from week_results w join stages s on s.id = w.stage_id where w.rank = 1
    union all
    select 's:' || r.stage_id, mr_week_close(s, 3), 'stage_win', r.player_id,
           jsonb_build_object('stage', s.number, 'earnings', r.earnings, 'points', r.points)
    from stage_results r join stages s on s.id = r.stage_id where r.rank = 1
    union all
    select 'a:' || aw.kind || ':' || aw.period, aw.awarded_at, 'award', aw.player_id,
           jsonb_build_object('award', aw.kind, 'amount', aw.amount, 'period', aw.period)
    from awards aw where aw.player_id is not null
    union all
    select 'j:' || p.id, p.created_at, 'joined', p.id, '{}'::jsonb from players p
  )
  select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) from (
    select ev.key, ev.at, ev.kind, ev.data,
           jsonb_build_object('id', p.id, 'name', p.display_name, 'color', p.color, 'me', p.id = auth.uid()) as who,
           coalesce((select jsonb_object_agg(r.emoji, jsonb_build_object('n', r.n, 'mine', r.mine))
                     from (select emoji, count(*) n, bool_or(player_id = auth.uid()) mine from reactions
                           where event_key = ev.key group by emoji) r), '{}'::jsonb) as reactions
    from ev join players p on p.id = ev.player_id
    where p_before is null or ev.at < p_before
    order by ev.at desc limit least(p_limit, 100)
  ) x
$$;


revoke execute on function public.group_feed(timestamptz, int) from public, anon;
grant execute on function public.group_feed(timestamptz, int) to authenticated;

create or replace function public.race(p_stage bigint default null, p_week int default null)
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
  pts as (   -- one point per snapshot in a week; one per hour across a stage
    select distinct on (s.account_id, case when p_week is null then date_trunc('hour', s.at) else s.at end)
           s.account_id, s.at, s.equity - s.deposits as e
    from snapshots s join acc on acc.id = s.account_id
    where s.at > t0 and s.at <= t1
    order by s.account_id, case when p_week is null then date_trunc('hour', s.at) else s.at end, s.at desc
  ),
  prev as (  -- the last value before today, for today's move and rank change
    select distinct on (s.account_id) s.account_id, s.equity, s.deposits
    from snapshots s join acc on acc.id = s.account_id
    where s.at < today0 order by s.account_id, s.at desc
  )
  select jsonb_build_object(
    'stage', jsonb_build_object('id', st.id, 'number', st.number, 'status', st.status),
    'week', p_week, 'starts_at', t0, 'ends_at', t1, 'today', today0,
    'players', coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.display_name, 'color', p.color, 'ticker', p.ticker, 'me', p.id = auth.uid(),
        'now', round(acc.eq - acc.deposits - acc.base, 2),
        'prev', case when pv.account_id is not null then round(pv.equity - pv.deposits - acc.base, 2) end,
        'today_pct', case when pv.equity > 0 then round(((acc.eq - acc.deposits) - (pv.equity - pv.deposits)) / pv.equity * 100, 2) end,
        'trophies', (select jsonb_build_object('day', count(*) filter (where aw.kind = 'day'), 'swing', count(*) filter (where aw.kind = 'swing'))
                     from awards aw where aw.player_id = p.id),
        'series', (select coalesce(jsonb_agg(jsonb_build_array(x.at, round(x.e - acc.base, 2)) order by x.at), '[]'::jsonb)
                   from pts x where x.account_id = acc.id)
      ) order by acc.eq - acc.deposits - acc.base desc), '[]'::jsonb))
  into res
  from acc join players p on p.id = acc.player_id left join prev pv on pv.account_id = acc.id;
  return res;
end $$;


revoke execute on function public.mr_trips(bigint), public.mr_awards(stages, date, boolean), public.mr_close_day(stages, int) from public, anon, authenticated;
grant execute on function public.race(bigint, int) to authenticated;

-- Loads trading days from the official calendar (date, open "HH:MM", close "HH:MM", New York time).
create or replace function public.mr_set_market_days(p_days jsonb) returns int
language sql security definer set search_path = public as $$
  with x as (
    insert into market_days(day, open_at, close_at, early)
    select (d->>'date')::date,
           ((d->>'date')::date + (d->>'open')::time) at time zone 'America/New_York',
           ((d->>'date')::date + (d->>'close')::time) at time zone 'America/New_York',
           (d->>'close')::time < time '16:00'
    from jsonb_array_elements(p_days) d
    on conflict (day) do update set open_at = excluded.open_at, close_at = excluded.close_at, early = excluded.early
    returning 1)
  select count(*)::int from x
$$;
revoke execute on function public.mr_set_market_days(jsonb) from public, anon, authenticated;
grant execute on function public.mr_set_market_days(jsonb) to service_role;
