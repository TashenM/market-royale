-- 1.3.0: the Positions screen and Insights on the stock page.

-- Insights are cached per stock so each source is asked at most every few minutes (volume), 15 minutes (news)
-- or 6 hours (everything else), and only for stocks someone actually opens. Only the server reads or writes it.
create table if not exists public.insights_cache (
  symbol text primary key,
  daily jsonb, daily_at timestamptz,
  volume jsonb, volume_at timestamptz,
  news jsonb, news_at timestamptz
);
alter table public.insights_cache enable row level security;
revoke all on public.insights_cache from anon, authenticated;

-- Positions: when each one was opened ("held for 4 days").
create or replace function public.my_home() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st stages; acc accounts; res jsonb; wk int; base numeric; cbase numeric; cnow numeric;
begin
  st := mr_active_stage();
  if st.id is null then
    return jsonb_build_object('stage', null, 'clock', (select to_jsonb(m) from market_clock m),
                              'me', (select to_jsonb(p) from players p where p.id = auth.uid()));
  end if;
  wk := mr_week_of(st, mr_sa_today());
  select * into acc from accounts where stage_id = st.id and player_id = auth.uid();
  base := case when acc.id is null then 0 else mr_week_base(acc.id, wk) end;
  cbase := case when acc.id is null then 0 else mr_crypto_base(acc.id, wk) end;
  cnow := case when acc.id is null then 0 else mr_crypto_earn(acc.id) end;
  select jsonb_build_object(
    'stage', to_jsonb(st) || jsonb_build_object('week', wk,
                                                 'season', (select to_jsonb(s) from seasons s where s.id = st.season_id)),
    'week', jsonb_build_object('n', wk, 'starts_at', mr_week_start(st, wk),
                               'ends_at', mr_week_close(st, wk), 'base', base,
                               'earnings', case when acc.id is null then null else round(mr_equity(acc.id) - acc.deposits - base, 2) end,
                               'next_topup', case when wk < 3 then jsonb_build_object('amount', st.weekly_topup, 'at', mr_week_close(st, wk)) end),
    'clock', (select to_jsonb(m) from market_clock m),
    'me', (select to_jsonb(p) from players p where p.id = auth.uid()),
    'account', case when acc.id is null then null else jsonb_build_object(
        'cash', acc.cash, 'deposits', acc.deposits, 'equity', mr_equity(acc.id),
        'earnings', round(mr_equity(acc.id) - acc.deposits, 2),
        'reserved', (select coalesce(sum(amount),0) from orders where account_id = acc.id and status = 'queued' and side = 'buy')) end,
    -- the same totals split into stocks and crypto
    'split', case when acc.id is null then null else jsonb_build_object(
        'stage', jsonb_build_object('crypto', round(cnow, 2), 'stocks', round(mr_equity(acc.id) - acc.deposits - cnow, 2)),
        'week', jsonb_build_object('crypto', round(cnow - cbase, 2), 'stocks', round(mr_equity(acc.id) - acc.deposits - base - (cnow - cbase), 2))) end,
    'crypto_held', exists (select 1 from positions ps join assets s on s.symbol = ps.symbol and s.kind = 'crypto' where ps.account_id = acc.id),
    'positions', coalesce((select jsonb_agg(jsonb_build_object(
        'symbol', ps.symbol, 'name', a.name, 'kind', a.kind, 'qty', ps.qty, 'cost', ps.cost, 'since', ps.opened_at,
        'price', mr_price(ps.symbol), 'prev_close', pr.prev_close, 'price_at', pr.last_at,
        'value', round(ps.qty * coalesce(mr_price(ps.symbol),0), 2)) order by ps.qty * coalesce(mr_price(ps.symbol),0) desc)
      from positions ps left join assets a on a.symbol = ps.symbol left join prices pr on pr.symbol = ps.symbol
      where ps.account_id = acc.id), '[]'::jsonb),
    'queued', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at) from orders o where o.account_id = acc.id and o.status = 'queued'), '[]'::jsonb),
    'curve', coalesce((select jsonb_agg(jsonb_build_array(sn.at, sn.equity - sn.deposits) order by sn.at) from snapshots sn where sn.account_id = acc.id), '[]'::jsonb)
  ) into res;
  return res;
end $$;
