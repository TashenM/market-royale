-- Market Royale 0.3.0: the week becomes the main race. Live weekly earnings for everyone.

-- Earnings (top-ups excluded) an account had banked when week p_week began.
create or replace function public.mr_week_base(p_account bigint, p_week int) returns numeric
language sql stable security definer set search_path = public as $$
  select case when p_week <= 1 then 0 else coalesce(
    -- from the closed result of the week before
    (select w.equity_end - (select coalesce(sum(c.amount), 0) from cash_events c
                            where c.account_id = a.id and (c.kind = 'start' or (c.kind = 'topup' and c.week < p_week)))
       from week_results w where w.stage_id = a.stage_id and w.player_id = a.player_id and w.week = p_week - 1),
    -- or the last snapshot before that week started
    (select sn.equity - sn.deposits from snapshots sn
       where sn.account_id = a.id
         and sn.at < ((s.starts_on + (p_week - 1) * 7)::timestamp at time zone 'America/New_York')
       order by sn.at desc limit 1),
    0) end
  from accounts a join stages s on s.id = a.stage_id where a.id = p_account
$$;

-- When the current week's race closes (Friday 4 pm New York).
create or replace function public.mr_week_close(p_stage stages, p_week int) returns timestamptz
language sql immutable as
$$ select ((p_stage.starts_on + (p_week - 1) * 7 + 4)::timestamp + time '16:00') at time zone 'America/New_York' $$;

drop function if exists public.stage_ladder(bigint);
create function public.stage_ladder(p_stage bigint default null)
returns table(player_id uuid, display_name text, color text, earnings numeric, equity numeric, rank bigint,
              earnings_prev numeric, is_me boolean, week_earnings numeric)
language sql stable security definer set search_path = public as $$
  with st as (select s.* from stages s where s.id = coalesce(p_stage,
                (select id from stages where status = 'active' order by starts_on desc limit 1),
                (select id from stages order by starts_on desc limit 1))),
  wk as (select mr_week_of(st, mr_ny_today()) as n from st),
  cur as (
    select a.id, a.player_id, a.deposits,
           case when st.status = 'finished' then a.cash else mr_equity(a.id) end as eq, st.status
    from accounts a join st on st.id = a.stage_id
  ),
  prev as (
    select distinct on (sn.account_id) sn.account_id, sn.equity - sn.deposits as e
    from snapshots sn join cur on cur.id = sn.account_id
    where sn.at <= now() - interval '20 hours'
    order by sn.account_id, sn.at desc
  )
  select c.player_id, p.display_name, p.color, round(c.eq - c.deposits, 2), round(c.eq, 2),
         rank() over (order by c.eq - c.deposits desc), prev.e, c.player_id = auth.uid(),
         case when c.status = 'active' then round(c.eq - c.deposits - mr_week_base(c.id, (select n from wk)), 2) end
  from cur c join players p on p.id = c.player_id left join prev on prev.account_id = c.id
  order by 6, 2
$$;
grant execute on function public.stage_ladder(bigint) to authenticated;

create or replace function public.my_home() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st stages; acc accounts; res jsonb; wk int; base numeric;
begin
  st := mr_active_stage();
  if st.id is null then
    return jsonb_build_object('stage', null, 'clock', (select to_jsonb(m) from market_clock m),
                              'me', (select to_jsonb(p) from players p where p.id = auth.uid()));
  end if;
  wk := mr_week_of(st, mr_ny_today());
  select * into acc from accounts where stage_id = st.id and player_id = auth.uid();
  base := case when acc.id is null then 0 else mr_week_base(acc.id, wk) end;
  select jsonb_build_object(
    'stage', to_jsonb(st) || jsonb_build_object('week', wk,
                                                 'season', (select to_jsonb(s) from seasons s where s.id = st.season_id)),
    'week', jsonb_build_object('n', wk, 'starts_at', ((st.starts_on + (wk - 1) * 7)::timestamp at time zone 'America/New_York'),
                               'ends_at', mr_week_close(st, wk), 'base', base,
                               'earnings', case when acc.id is null then null else round(mr_equity(acc.id) - acc.deposits - base, 2) end,
                               'next_topup', case when wk < 3 then jsonb_build_object('amount', st.weekly_topup,
                                   'at', ((st.starts_on + wk * 7)::timestamp + time '09:30') at time zone 'America/New_York') end),
    'clock', (select to_jsonb(m) from market_clock m),
    'me', (select to_jsonb(p) from players p where p.id = auth.uid()),
    'account', case when acc.id is null then null else jsonb_build_object(
        'cash', acc.cash, 'deposits', acc.deposits, 'equity', mr_equity(acc.id),
        'earnings', round(mr_equity(acc.id) - acc.deposits, 2),
        'reserved', (select coalesce(sum(amount),0) from orders where account_id = acc.id and status = 'queued' and side = 'buy')) end,
    'positions', coalesce((select jsonb_agg(jsonb_build_object(
        'symbol', ps.symbol, 'name', a.name, 'qty', ps.qty, 'cost', ps.cost,
        'price', mr_price(ps.symbol), 'prev_close', pr.prev_close, 'price_at', pr.last_at,
        'value', round(ps.qty * coalesce(mr_price(ps.symbol),0), 2)) order by ps.qty * coalesce(mr_price(ps.symbol),0) desc)
      from positions ps left join assets a on a.symbol = ps.symbol left join prices pr on pr.symbol = ps.symbol
      where ps.account_id = acc.id), '[]'::jsonb),
    'queued', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at) from orders o where o.account_id = acc.id and o.status = 'queued'), '[]'::jsonb),
    'curve', coalesce((select jsonb_agg(jsonb_build_array(sn.at, sn.equity - sn.deposits) order by sn.at) from snapshots sn where sn.account_id = acc.id), '[]'::jsonb)
  ) into res;
  return res;
end $$;

revoke execute on function public.mr_week_base(bigint, int), public.mr_week_close(stages, int) from public, anon, authenticated;
