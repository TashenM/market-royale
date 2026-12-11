-- Market Royale 0.4.1: the group feed shows trade amounts and results but hides the stock.

create or replace function public.group_feed(p_before timestamptz default null, p_limit int default 60)
returns jsonb language sql stable security definer set search_path = public as $$
  with ev as (
    -- filled trades: amount and result, never which stock (or share count, which would give the price away)
    select 'o:' || o.id as key, coalesce(o.filled_at, o.created_at) as at, 'trade' as kind, a.player_id,
           jsonb_build_object('side', o.side,
             'amount', o.fill_value,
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
