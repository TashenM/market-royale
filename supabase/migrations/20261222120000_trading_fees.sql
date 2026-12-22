-- 1.5.0: a trading fee on every filled order.
--
-- How it's counted, so every total in the game stays right by itself:
--   buys   the fee comes out of the amount typed. A $100 buy takes $100 from cash and buys $99.80 of shares; the
--          holding's cost stays $100, so the fee is part of what you paid.
--   sells  the fee comes off the money you get back. fill_value and realized are both after the fee.
-- orders.fee records it. Waiting, cancelled and rejected orders cost nothing, and neither does the automatic
-- cash-in when a stage ends.

-- The fee in force from each moment on. It goes by when an order fills, not when it was placed.
create table if not exists public.trade_fees (
  from_at timestamptz primary key,
  amount numeric(6,2) not null check (amount >= 0)
);
alter table public.trade_fees enable row level security;
revoke all on public.trade_fees from anon, authenticated;
grant select on public.trade_fees to service_role;
-- Monday 28 December 2026, midnight in South Africa
insert into public.trade_fees(from_at, amount) values ('2026-12-28 00:00:00+02', 0.20) on conflict do nothing;

alter table public.orders add column if not exists fee numeric(6,2) not null default 0;

create or replace function public.mr_fee(p_at timestamptz) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select amount from trade_fees where from_at <= p_at order by from_at desc limit 1), 0)
$$;
revoke execute on function public.mr_fee(timestamptz) from public, anon, authenticated;
grant execute on function public.mr_fee(timestamptz) to service_role;

-- For the app: today's fee, and the next change if one is coming.
create or replace function public.mr_fee_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('now', mr_fee(now()),
    'next', (select jsonb_build_object('amount', amount, 'from', from_at) from trade_fees where from_at > now() order by from_at limit 1))
$$;
revoke execute on function public.mr_fee_info() from public, anon, authenticated;
grant execute on function public.mr_fee_info() to service_role;

-- Fills one queued order at p_price, taking the fee.
create or replace function public.mr_fill(p_order bigint, p_price numeric, p_source text)
returns orders language plpgsql security definer set search_path = public as $$
declare o orders; pos positions; q numeric; v numeric; c numeric; f numeric := mr_fee(now());
begin
  select * into o from orders where id = p_order for update;
  if o.status <> 'queued' then return o; end if;
  if p_price is null or p_price <= 0 then raise exception 'No price for %.', o.symbol; end if;

  if o.side = 'buy' then
    f := least(f, o.amount);
    q := round((o.amount - f) / p_price, 6);   -- the fee comes out of the amount typed; the rest buys shares
    insert into positions(account_id, symbol, qty, cost) values (o.account_id, o.symbol, q, o.amount)
    on conflict (account_id, symbol) do update set qty = positions.qty + excluded.qty, cost = positions.cost + excluded.cost;
    update orders set status = 'filled', fill_price = p_price, fill_qty = q, fill_value = o.amount, fee = f, fill_source = p_source, filled_at = now()
    where id = o.id returning * into o;
  else
    select * into pos from positions where account_id = o.account_id and symbol = o.symbol for update;
    if pos.qty is null or pos.qty <= 0 then
      update orders set status = 'rejected', note = 'You no longer own this stock.' where id = o.id returning * into o;
      return o;
    end if;
    q := case when o.sell_all then pos.qty
              when o.qty is not null then least(o.qty, pos.qty)
              else least(round(o.amount / p_price, 6), pos.qty) end;
    -- selling within a cent of everything sells everything
    if pos.qty - q < 0.000001 or round((pos.qty - q) * p_price, 2) < 0.01 then q := pos.qty; end if;
    v := round(q * p_price, 2);
    f := least(f, v);                          -- never more than the sale itself
    v := v - f;                                -- what reaches your cash
    c := case when q >= pos.qty then pos.cost else round(pos.cost * q / pos.qty, 2) end;
    if q >= pos.qty then delete from positions where account_id = o.account_id and symbol = o.symbol;
    else update positions set qty = qty - q, cost = cost - c where account_id = o.account_id and symbol = o.symbol; end if;
    update accounts set cash = cash + v where id = o.account_id;
    insert into cash_events(account_id, kind, amount, order_id) values (o.account_id, 'sell', v, o.id);
    update orders set status = 'filled', fill_price = p_price, fill_qty = q, fill_value = v, fee = f, realized = v - c, fill_source = p_source, filled_at = now()
    where id = o.id returning * into o;
  end if;
  return o;
end $$;
revoke execute on function public.mr_fill(bigint, numeric, text) from public, anon, authenticated;
grant execute on function public.mr_fill(bigint, numeric, text) to service_role;

-- The home screen also gets the fee.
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
    'fee', mr_fee_info(),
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
