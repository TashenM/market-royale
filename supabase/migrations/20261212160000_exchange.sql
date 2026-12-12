-- Market Royale 0.7.0: the Exchange leaderboard.
--  * every player gets a ticker (2 to 5 letters), chosen by them, defaulting from their name
--  * race(): everyone's earnings line over a week or a stage, for the race chart

alter table public.players add column if not exists ticker text;

create or replace function public.mr_default_ticker(p_name text, p_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare base text; t text; n int := 0;
begin
  base := left(regexp_replace(upper(coalesce(p_name, '')), '[^A-Z]', '', 'g'), 4);
  if length(base) < 2 then base := rpad(base, 2, 'X'); end if;
  t := base;
  while exists (select 1 from players where ticker = t and id <> p_id) loop
    n := n + 1;
    t := left(base, 4) || chr(64 + ((n - 1) % 26) + 1);   -- KEEG, KEEGA, KEEGB, ...
  end loop;
  return t;
end $$;

update public.players set ticker = mr_default_ticker(display_name, id) where ticker is null;

do $$ begin
  alter table public.players add constraint players_ticker_format check (ticker ~ '^[A-Z]{2,5}$');
exception when duplicate_object then null; end $$;
create unique index if not exists players_ticker_key on public.players (ticker);

create or replace function public.mr_players_ticker() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.ticker is null then new.ticker := mr_default_ticker(new.display_name, new.id); end if;
  new.ticker := upper(new.ticker);
  return new;
end $$;
drop trigger if exists players_ticker on public.players;
create trigger players_ticker before insert or update of ticker on public.players for each row execute function public.mr_players_ticker();

-- Players may only change their own name, colour and ticker (not, say, host status).
revoke update on public.players from authenticated;
grant update (display_name, color, ticker) on public.players to authenticated;

-- Race lines. p_week null = the whole stage. Values are earnings in dollars since the start of the window
-- (top-ups removed), so every line starts at $0.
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
    t1 := (st.ends_on::timestamp + time '16:00') at time zone 'America/New_York';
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
        'series', (select coalesce(jsonb_agg(jsonb_build_array(x.at, round(x.e - acc.base, 2)) order by x.at), '[]'::jsonb)
                   from pts x where x.account_id = acc.id)
      ) order by acc.eq - acc.deposits - acc.base desc), '[]'::jsonb))
  into res
  from acc join players p on p.id = acc.player_id left join prev pv on pv.account_id = acc.id;
  return res;
end $$;

revoke execute on function public.race(bigint, int), public.mr_default_ticker(text, uuid) from public, anon;
grant execute on function public.race(bigint, int) to authenticated;
