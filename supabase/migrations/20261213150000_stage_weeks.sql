-- Market Royale 0.11.0: weekly results per player in the stage view (they add up to the stage total).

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



grant execute on function public.race(bigint, int) to authenticated;
