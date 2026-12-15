-- Market Royale 1.2.0
--  1. Security: database rules as a second line of defence, prices of stocks outside the catalog only for players
--     who hold, ordered or starred them, guide progress and logo-check times hidden from other players.
--  2. Crypto: 24/7 assets, a stocks/crypto split of every earnings figure, figures for the breakdown card.
--  3. Weeks end Sunday at midnight South Africa time (Monday 00:00 SAST); stages end on their last Sunday and the
--     next one opens at that moment.
--  4. Price orders: buy or sell once the price drops or rises to a level (limit / stop), checked every minute.
--  5. Awards count crypto trades under the same rules.

-- ───────────── 1. schema ─────────────
alter table public.assets add column if not exists kind text not null default 'stock';
alter table public.assets add column if not exists pair text;                 -- crypto: 'BTC/USD'
alter table public.assets add column if not exists logo_known boolean generated always as (logo_checked is not null) stored;
do $$ begin
  alter table public.assets add constraint assets_kind check (kind in ('stock', 'crypto'));
exception when duplicate_object then null; end $$;

alter table public.orders add column if not exists at_price numeric(16,4);
alter table public.orders add column if not exists at_dir text;
alter table public.snapshots add column if not exists crypto numeric(14,2) not null default 0;
alter table public.week_results add column if not exists crypto_end numeric(14,2) not null default 0;
alter table public.stage_results add column if not exists crypto numeric(14,2) not null default 0;

-- second line of defence: the trade functions already check all of this
do $$ begin
  alter table public.accounts add constraint accounts_cash_not_negative check (cash >= 0) not valid;
exception when duplicate_object then null; end $$;
alter table public.accounts validate constraint accounts_cash_not_negative;
do $$ begin
  alter table public.positions add constraint positions_qty_positive check (qty > 0) not valid;
exception when duplicate_object then null; end $$;
alter table public.positions validate constraint positions_qty_positive;
do $$ begin
  alter table public.orders add constraint orders_sizes_positive
    check ((amount is null or amount > 0) and (qty is null or qty > 0) and (at_price is null or at_price > 0)) not valid;
exception when duplicate_object then null; end $$;
alter table public.orders validate constraint orders_sizes_positive;
do $$ begin
  alter table public.orders add constraint orders_at_dir check (at_dir is null or at_dir in ('down', 'up'));
exception when duplicate_object then null; end $$;

-- the coins (stored as BTC-USD: a Bitcoin fund already trades on the stock market as BTC)
insert into public.assets(symbol, name, exchange, fractionable, kind, pair, logo_checked) values
  ('BTC-USD', 'Bitcoin', 'CRYPTO', true, 'crypto', 'BTC/USD', now()),
  ('ETH-USD', 'Ethereum', 'CRYPTO', true, 'crypto', 'ETH/USD', now()),
  ('SOL-USD', 'Solana', 'CRYPTO', true, 'crypto', 'SOL/USD', now()),
  ('XRP-USD', 'XRP', 'CRYPTO', true, 'crypto', 'XRP/USD', now()),
  ('DOGE-USD', 'Dogecoin', 'CRYPTO', true, 'crypto', 'DOGE/USD', now()),
  ('ADA-USD', 'Cardano', 'CRYPTO', true, 'crypto', 'ADA/USD', now()),
  ('AVAX-USD', 'Avalanche', 'CRYPTO', true, 'crypto', 'AVAX/USD', now()),
  ('LINK-USD', 'Chainlink', 'CRYPTO', true, 'crypto', 'LINK/USD', now())
on conflict (symbol) do update set kind = 'crypto', pair = excluded.pair, name = excluded.name, exchange = excluded.exchange;

-- the stocks the Trade tab shows (kept current by the tick from the app's catalog)
create table if not exists public.catalog (symbol text primary key);
alter table public.catalog enable row level security;
grant select on public.catalog to authenticated;
grant all on public.catalog to service_role;
drop policy if exists r on public.catalog;
create policy r on public.catalog for select to authenticated using (mr_is_player());

-- ───────────── 1b. what other players can see ─────────────
-- Prices: everyone sees the catalog; other stocks only if you hold them, ordered them or starred them.
-- (The price list is refreshed for anything anyone holds, so an open list would reveal holdings.)
drop policy if exists r on public.prices;
create policy r on public.prices for select to authenticated using (
  mr_is_player() and (
    symbol in (select c.symbol from catalog c)
    or symbol in (select p.symbol from positions p where p.account_id in (select my_account_ids()))
    or symbol in (select o.symbol from orders o where o.account_id in (select my_account_ids()) and o.status = 'queued')
    or symbol in (select w.symbol from watchlist w where w.player_id = auth.uid())
  ));
-- Players: no guide progress for others (the app reads your own through my_home).
revoke select on public.players from authenticated;
grant select (id, display_name, color, is_admin, created_at, ticker) on public.players to authenticated;
-- Stocks: no logo-check time (it hinted when someone first looked at a stock).
revoke select on public.assets from authenticated;
grant select (symbol, name, exchange, fractionable, updated_at, logo, industry, kind, pair, logo_known) on public.assets to authenticated;

-- ───────────── 2. helpers ─────────────
create or replace function public.mr_is_crypto(p_symbol text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from assets where symbol = p_symbol and kind = 'crypto') $$;

create or replace function public.mr_sa_today() returns date
language sql stable set search_path = public as $$ select (now() at time zone 'Africa/Johannesburg')::date $$;

-- The crypto part of an account's earnings: what crypto sells made, plus the gain on crypto still held.
-- (Earnings = realized + unrealized across everything, so stocks = earnings − crypto.)
create or replace function public.mr_crypto_earn(p_account bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(o.realized) from orders o join assets s on s.symbol = o.symbol and s.kind = 'crypto'
                   where o.account_id = p_account and o.status = 'filled' and o.side = 'sell'), 0)
       + coalesce((select sum(round(p.qty * coalesce(mr_price(p.symbol), 0), 2) - p.cost)
                   from positions p join assets s on s.symbol = p.symbol and s.kind = 'crypto'
                   where p.account_id = p_account), 0)
$$;

-- ───────────── 3. weeks end Sunday at midnight, South Africa time ─────────────
-- Week w of a stage runs from its Monday 00:00 SAST to the next Monday 00:00 SAST.
create or replace function public.mr_week_start(p_stage stages, p_week integer) returns timestamptz
language sql stable set search_path = public as
$$ select ((p_stage.starts_on + (p_week - 1) * 7)::timestamp) at time zone 'Africa/Johannesburg' $$;

create or replace function public.mr_week_close(p_stage stages, p_week integer) returns timestamptz
language sql stable set search_path = public as
$$ select ((p_stage.starts_on + p_week * 7)::timestamp) at time zone 'Africa/Johannesburg' $$;

-- the Sunday a week closes on (South Africa date)
create or replace function public.mr_close_day(p_stage stages, p_week integer) returns date
language sql stable set search_path = public as $$ select p_stage.starts_on + p_week * 7 - 1 $$;

create or replace function public.mr_week_base(p_account bigint, p_week integer) returns numeric
language sql stable security definer set search_path = public as $$
  select case when p_week <= 1 then 0 else coalesce(
    (select w.equity_end - (select coalesce(sum(c.amount), 0) from cash_events c
                            where c.account_id = a.id and (c.kind = 'start' or (c.kind = 'topup' and c.week < p_week)))
       from week_results w where w.stage_id = a.stage_id and w.player_id = a.player_id and w.week = p_week - 1),
    (select sn.equity - sn.deposits from snapshots sn
       where sn.account_id = a.id and sn.at < mr_week_start(s, p_week)
       order by sn.at desc limit 1),
    0) end
  from accounts a join stages s on s.id = a.stage_id where a.id = p_account
$$;

-- the crypto part at the start of a week
create or replace function public.mr_crypto_base(p_account bigint, p_week integer) returns numeric
language sql stable security definer set search_path = public as $$
  select case when p_week <= 1 then 0 else coalesce(
    (select w.crypto_end from week_results w where w.stage_id = a.stage_id and w.player_id = a.player_id and w.week = p_week - 1),
    (select sn.crypto from snapshots sn where sn.account_id = a.id and sn.at < mr_week_start(s, p_week) order by sn.at desc limit 1),
    0) end
  from accounts a join stages s on s.id = a.stage_id where a.id = p_account
$$;

create or replace function public.mr_weekly_topups() returns integer
language plpgsql security definer set search_path = public as $$
declare st stages; wk int; a record; n int := 0;
begin
  st := mr_active_stage();
  if st.id is null or st.weekly_topup <= 0 then return 0; end if;
  wk := mr_week_of(st, mr_sa_today());
  if wk < 2 then return 0; end if;
  for a in select id from accounts where stage_id = st.id loop
    for w in 2..wk loop
      begin
        insert into cash_events(account_id, kind, amount, week) values (a.id, 'topup', st.weekly_topup, w);
        update accounts set cash = cash + st.weekly_topup, deposits = deposits + st.weekly_topup where id = a.id;
        n := n + 1;
      exception when unique_violation then null;
      end;
    end loop;
  end loop;
  return n;
end $$;

create or replace function public.mr_close_week(p_stage bigint, p_week integer) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if exists (select 1 from week_results where stage_id = p_stage and week = p_week) then return 0; end if;
  insert into week_results(stage_id, week, player_id, equity_end, earnings, rank, crypto_end)
  select p_stage, p_week, r.player_id, r.eq, r.earn, rank() over (order by r.earn desc), r.cr
  from (
    select a.player_id, mr_equity(a.id) as eq, mr_crypto_earn(a.id) as cr,
           mr_equity(a.id)
           - coalesce((select w.equity_end from week_results w where w.stage_id = p_stage and w.week = p_week - 1 and w.player_id = a.player_id),
                      (select sum(amount) from cash_events c where c.account_id = a.id and c.kind = 'start'))
           - coalesce((select sum(amount) from cash_events c where c.account_id = a.id and c.kind = 'topup' and c.week = p_week), 0) as earn
    from accounts a where a.stage_id = p_stage
  ) r;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.mr_close_stage(p_stage bigint) returns integer
language plpgsql security definer set search_path = public as $$
declare st stages; o record; p record; n int; cr jsonb;
begin
  select * into st from stages where id = p_stage for update;
  if st.status <> 'active' then return 0; end if;
  for o in select * from orders where status = 'queued' and account_id in (select id from accounts where stage_id = p_stage) loop
    perform mr_cancel(o.id, null, 'The stage ended first');
  end loop;
  for w in 1..3 loop perform mr_close_week(p_stage, w); end loop;
  -- the crypto part, taken before everything is cashed in
  select jsonb_object_agg(id::text, mr_crypto_earn(id)) into cr from accounts where stage_id = p_stage;
  for p in select ps.*, mr_price(ps.symbol) px from positions ps join accounts a on a.id = ps.account_id where a.stage_id = p_stage loop
    update accounts set cash = cash + round(p.qty * coalesce(p.px,0), 2) where id = p.account_id;
    insert into cash_events(account_id, kind, amount) values (p.account_id, 'close', round(p.qty * coalesce(p.px,0), 2));
    delete from positions where account_id = p.account_id and symbol = p.symbol;
  end loop;
  insert into stage_results(stage_id, player_id, earnings, rank, points, crypto)
  select p_stage, r.player_id, r.earn, r.rk, mr_points_for(r.rk::int) * st.points_weight, coalesce((cr->>r.id::text)::numeric, 0)
  from (select id, player_id, cash - deposits as earn, rank() over (order by cash - deposits desc) rk
        from accounts where stage_id = p_stage) r
  on conflict do nothing;
  get diagnostics n = row_count;
  update stages set status = 'finished' where id = p_stage;
  return n;
end $$;

-- Awards, crypto included under the same rules.
-- Day trader: bought and fully sold on the same trading day (New York). Swing trader: bought and sold within the week,
-- holding through at least 2 stock-market closes.
create or replace function public.mr_awards(p_stage stages, p_today date, p_after_close boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d date; w int; best record;
begin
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
  for w in 1..3 loop
    continue when now() < mr_week_close(p_stage, w);
    continue when exists (select 1 from awards where kind = 'swing' and period = p_stage.starts_on + (w - 1) * 7);
    select * into best from mr_trips(p_stage.id) t
    where t.closed and t.profit > 0
      and t.opened_at >= mr_week_start(p_stage, w) and t.closed_at < mr_week_close(p_stage, w)
      and (select count(*) from market_days m where m.close_at > t.opened_at and m.close_at < t.closed_at) >= 2
    order by t.profit desc, t.closed_at limit 1;
    if best.player_id is not null then
      insert into awards(kind, period, stage_id, player_id, amount, awarded_at)
      values ('swing', p_stage.starts_on + (w - 1) * 7, p_stage.id, best.player_id, round(best.profit, 2), mr_week_close(p_stage, w))
      on conflict do nothing;
    end if;
  end loop;
end $$;

create or replace function public.mr_advance(p_after_close boolean) returns text
language plpgsql security definer set search_path = public as $$
declare st stages; msg text := '';
begin
  st := mr_active_stage();
  if st.id is not null then
    perform mr_awards(st, mr_ny_today(), p_after_close);
    -- weeks and the stage close at Monday 00:00 South Africa time
    for w in 1..2 loop
      if now() >= mr_week_close(st, w) then perform mr_close_week(st.id, w); end if;
    end loop;
    if now() >= mr_week_close(st, 3) then
      perform mr_close_stage(st.id);
      msg := msg || 'closed stage ' || st.id || '; ';
    end if;
  end if;
  if mr_active_stage() is null then
    update stages set status = 'active'
    where id = (select id from stages where status = 'upcoming' and ends_on >= mr_sa_today()
                  and (starts_on <= mr_ny_today() or (opens_at is not null and opens_at <= now())) order by starts_on limit 1)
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

-- Season 1 on the new week: each stage ends on its third Sunday and the next opens at that moment.
update public.stages set ends_on = starts_on + 20
where season_id = (select id from public.seasons where number = 1) and status <> 'finished';
update public.stages set opens_at = (starts_on::timestamp) at time zone 'Africa/Johannesburg'
where season_id = (select id from public.seasons where number = 1) and status = 'upcoming';
update public.seasons set ends_on = (select max(ends_on) from public.stages where season_id = seasons.id) where number = 1;

-- ───────────── snapshots carry the crypto part ─────────────
create or replace function public.mr_snapshot() returns integer
language plpgsql security definer set search_path = public as $$
declare st stages; n int;
begin
  st := mr_active_stage();
  if st.id is null then return 0; end if;
  insert into snapshots(account_id, at, equity, deposits, crypto)
  select id, date_trunc('minute', now()), mr_equity(id), deposits, mr_crypto_earn(id) from accounts where stage_id = st.id
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- ───────────── 4. price orders ─────────────
drop function if exists public.mr_buy(uuid, text, numeric, numeric, text);
create or replace function public.mr_buy(p_player uuid, p_symbol text, p_amount numeric, p_price numeric, p_source text,
                                         p_at numeric default null, p_dir text default null)
returns orders language plpgsql security definer set search_path = public as $$
declare st stages; acc accounts; o orders;
begin
  st := mr_active_stage();
  if st.id is null then raise exception 'No stage is running right now.'; end if;
  select * into acc from accounts where stage_id = st.id and player_id = p_player for update;
  if acc.id is null then raise exception 'You are not in this stage.'; end if;
  p_amount := round(p_amount, 2);
  if p_amount is null or p_amount < 1 then raise exception 'The smallest order is $1.'; end if;
  if p_amount > acc.cash then raise exception 'You only have $% to spend.', to_char(acc.cash, 'FM999,999,990.00'); end if;
  if not exists (select 1 from assets where symbol = p_symbol) then raise exception 'That stock is not available.'; end if;
  if (p_at is not null or p_price is null)
     and (select count(*) from orders where account_id = acc.id and status = 'queued') >= 20 then
    raise exception 'You have 20 orders waiting. Cancel one to add another.';
  end if;
  if p_at is not null and (p_at <= 0 or p_dir not in ('down', 'up')) then raise exception 'Pick a price for this order.'; end if;

  update accounts set cash = cash - p_amount where id = acc.id;
  insert into orders(account_id, symbol, side, amount, at_price, at_dir)
  values (acc.id, p_symbol, 'buy', p_amount, round(p_at, 4), case when p_at is not null then p_dir end) returning * into o;
  insert into cash_events(account_id, kind, amount, order_id) values (acc.id, 'buy', -p_amount, o.id);
  if p_price is not null and p_at is null then o := mr_fill(o.id, p_price, p_source); end if;
  return o;
end $$;

drop function if exists public.mr_sell(uuid, text, numeric, numeric, boolean, numeric, text);
create or replace function public.mr_sell(p_player uuid, p_symbol text, p_amount numeric, p_qty numeric, p_all boolean,
                                          p_price numeric, p_source text, p_at numeric default null, p_dir text default null)
returns orders language plpgsql security definer set search_path = public as $$
declare st stages; acc accounts; pos positions; o orders; pending numeric; free numeric;
begin
  st := mr_active_stage();
  if st.id is null then raise exception 'No stage is running right now.'; end if;
  select * into acc from accounts where stage_id = st.id and player_id = p_player for update;
  if acc.id is null then raise exception 'You are not in this stage.'; end if;
  select * into pos from positions where account_id = acc.id and symbol = p_symbol for update;
  if pos.qty is null or pos.qty <= 0 then raise exception 'You don''t own any %.', p_symbol; end if;
  if p_qty is not null and p_qty <= 0 then raise exception 'Enter an amount above zero.'; end if;
  select coalesce(sum(qty), 0) into pending from orders where account_id = acc.id and symbol = p_symbol and side = 'sell' and status = 'queued' and qty is not null;
  if exists (select 1 from orders where account_id = acc.id and symbol = p_symbol and side = 'sell' and status = 'queued' and (sell_all or amount is not null)) then
    raise exception 'You already have a sell order waiting for %.', p_symbol;
  end if;
  if (p_at is not null or p_price is null)
     and (select count(*) from orders where account_id = acc.id and status = 'queued') >= 20 then
    raise exception 'You have 20 orders waiting. Cancel one to add another.';
  end if;
  if p_at is not null and (p_at <= 0 or p_dir not in ('down', 'up')) then raise exception 'Pick a price for this order.'; end if;
  free := pos.qty - pending;
  if p_qty is not null and round(p_qty, 6) > free then raise exception 'You can sell up to % shares.', round(free, 6); end if;
  if p_amount is not null and round(p_amount, 2) < 1 then raise exception 'The smallest order is $1.'; end if;

  insert into orders(account_id, symbol, side, amount, qty, sell_all, at_price, at_dir)
  values (acc.id, p_symbol, 'sell', round(p_amount, 2), round(p_qty, 6), coalesce(p_all, false), round(p_at, 4),
          case when p_at is not null then p_dir end) returning * into o;
  if p_price is not null and p_at is null then o := mr_fill(o.id, p_price, p_source); end if;
  return o;
end $$;
revoke execute on function public.mr_buy(uuid, text, numeric, numeric, text, numeric, text) from public, anon, authenticated;
revoke execute on function public.mr_sell(uuid, text, numeric, numeric, boolean, numeric, text, numeric, text) from public, anon, authenticated;
grant execute on function public.mr_buy(uuid, text, numeric, numeric, text, numeric, text) to service_role;
grant execute on function public.mr_sell(uuid, text, numeric, numeric, boolean, numeric, text, numeric, text) to service_role;

-- Every minute the tick passes fresh prices ({symbol: price}); waiting price orders that are reached fill at that price.
create or replace function public.mr_check_price_orders(p_prices jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare r record; px numeric; n int := 0;
begin
  for r in select q.id, q.symbol, q.at_price, q.at_dir from orders q join accounts a on a.id = q.account_id
           where q.status = 'queued' and q.at_price is not null and a.stage_id = (mr_active_stage()).id and p_prices ? q.symbol
           order by q.created_at loop
    px := (p_prices->>r.symbol)::numeric;
    continue when px is null or px <= 0;
    if (r.at_dir = 'down' and px <= r.at_price) or (r.at_dir = 'up' and px >= r.at_price) then
      begin
        perform mr_fill(r.id, px, 'price');
        n := n + 1;
      exception when others then
        update orders set note = left(sqlerrm, 200) where id = r.id;
      end;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.mr_check_price_orders(jsonb) from public, anon, authenticated;
grant execute on function public.mr_check_price_orders(jsonb) to service_role;

-- Cancelling a waiting buy also clears its stop-loss / take-profit if you don't own that stock.
create or replace function public.mr_cancel(p_order bigint, p_player uuid, p_note text default null) returns orders
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select o2.* into o from orders o2 join accounts a on a.id = o2.account_id
  where o2.id = p_order and (p_player is null or a.player_id = p_player) for update of o2;
  if o.id is null then raise exception 'Order not found.'; end if;
  if o.status <> 'queued' then raise exception 'This order has already gone through.'; end if;
  if o.side = 'buy' then
    update accounts set cash = cash + o.amount where id = o.account_id;
    insert into cash_events(account_id, kind, amount, order_id) values (o.account_id, 'refund', o.amount, o.id);
  end if;
  update orders set status = 'cancelled', note = p_note where id = o.id returning * into o;
  if o.side = 'buy'
     and not exists (select 1 from positions where account_id = o.account_id and symbol = o.symbol)
     and not exists (select 1 from orders where account_id = o.account_id and symbol = o.symbol and side = 'buy' and status = 'queued') then
    delete from exits where account_id = o.account_id and symbol = o.symbol;
  end if;
  return o;
end $$;

-- ───────────── breakdown card figures ─────────────
-- For one account over a window: trades, sells at a gain, best trade, day-by-day change (South Africa days),
-- best day, and how the money is split now. Never names what anyone holds.
create or replace function public.mr_play_stats(p_account bigint, p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with a as (select * from accounts where id = p_account),
  f as (select * from orders where account_id = p_account and status = 'filled' and filled_at >= p_from and filled_at < p_to),
  days as (
    select d::date as day from generate_series((p_from at time zone 'Africa/Johannesburg')::date,
                                               (least(p_to, now()) at time zone 'Africa/Johannesburg')::date, interval '1 day') d
  ),
  ch as (
    select dy.day,
      (select sn.equity - sn.deposits from snapshots sn where sn.account_id = p_account
         and sn.at < ((dy.day + 1)::timestamp at time zone 'Africa/Johannesburg') order by sn.at desc limit 1)
      - coalesce((select sn.equity - sn.deposits from snapshots sn where sn.account_id = p_account
         and sn.at < (dy.day::timestamp at time zone 'Africa/Johannesburg') order by sn.at desc limit 1), 0) as change
    from days dy
  ),
  hold as (
    select coalesce(sum(round(p.qty * coalesce(mr_price(p.symbol), 0), 2)) filter (where s.kind = 'crypto'), 0) as crypto,
           coalesce(sum(round(p.qty * coalesce(mr_price(p.symbol), 0), 2)) filter (where s.kind is distinct from 'crypto'), 0) as stocks
    from positions p left join assets s on s.symbol = p.symbol where p.account_id = p_account
  ),
  money as (
    select h.stocks, h.crypto,
           (select a.cash from a) + coalesce((select sum(amount) from orders where account_id = p_account and status = 'queued' and side = 'buy'), 0) as cash
    from hold h
  )
  select jsonb_build_object(
    'trades', (select count(*) from f),
    'sells', (select count(*) from f where side = 'sell'),
    'wins', (select count(*) from f where side = 'sell' and realized > 0),
    'best_trade', (select max(realized) from f where side = 'sell'),
    'best_day', (select max(change) from ch where change is not null),
    'green_days', (select count(*) from ch where change > 0.004),
    'days', (select count(*) from ch where change is not null),
    'daily', coalesce((select jsonb_agg(jsonb_build_array(to_char(day, 'Dy'), round(coalesce(change, 0), 2)) order by day) from ch where change is not null), '[]'::jsonb),
    'mix', (select case when m.stocks + m.crypto + m.cash > 0 then jsonb_build_object(
                     'stocks', round(m.stocks / (m.stocks + m.crypto + m.cash) * 100),
                     'crypto', round(m.crypto / (m.stocks + m.crypto + m.cash) * 100),
                     'cash', 100 - round(m.stocks / (m.stocks + m.crypto + m.cash) * 100) - round(m.crypto / (m.stocks + m.crypto + m.cash) * 100))
                   else jsonb_build_object('stocks', 0, 'crypto', 0, 'cash', 100) end from money m))
$$;
revoke execute on function public.mr_play_stats(bigint, timestamptz, timestamptz) from public, anon, authenticated;

-- ───────────── read models: split, breakdown figures, Sunday weeks ─────────────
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
        'symbol', ps.symbol, 'name', a.name, 'kind', a.kind, 'qty', ps.qty, 'cost', ps.cost,
        'price', mr_price(ps.symbol), 'prev_close', pr.prev_close, 'price_at', pr.last_at,
        'value', round(ps.qty * coalesce(mr_price(ps.symbol),0), 2)) order by ps.qty * coalesce(mr_price(ps.symbol),0) desc)
      from positions ps left join assets a on a.symbol = ps.symbol left join prices pr on pr.symbol = ps.symbol
      where ps.account_id = acc.id), '[]'::jsonb),
    'queued', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at) from orders o where o.account_id = acc.id and o.status = 'queued'), '[]'::jsonb),
    'curve', coalesce((select jsonb_agg(jsonb_build_array(sn.at, sn.equity - sn.deposits) order by sn.at) from snapshots sn where sn.account_id = acc.id), '[]'::jsonb)
  ) into res;
  return res;
end $$;

create or replace function public.mr_race_inner(p_stage bigint default null, p_week integer default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st stages; t0 timestamptz; t1 timestamptz; w0 timestamptz; chart_end timestamptz; today0 timestamptz; res jsonb; done boolean;
begin
  select * into st from stages where id = coalesce(p_stage, (mr_active_stage()).id,
                                                    (select id from stages order by starts_on desc limit 1));
  if st.id is null then return null; end if;
  done := st.status = 'finished';
  if p_week is not null then
    t0 := ((st.starts_on + (p_week - 1) * 7)::timestamp + time '09:30') at time zone 'America/New_York';
    w0 := mr_week_start(st, p_week);
    t1 := mr_week_close(st, p_week);
    chart_end := ((st.starts_on + (p_week - 1) * 7 + 4)::timestamp + time '16:00') at time zone 'America/New_York';
  else
    t0 := (st.starts_on::timestamp + time '09:30') at time zone 'America/New_York';
    w0 := mr_week_start(st, 1);
    t1 := mr_week_close(st, 3);
    chart_end := ((st.starts_on + 18)::timestamp + time '16:00') at time zone 'America/New_York';
  end if;
  today0 := (mr_ny_today()::timestamp) at time zone 'America/New_York';

  with acc as (
    select a.id, a.player_id, a.deposits,
           case when p_week is null then 0 else mr_week_base(a.id, p_week) end as base,
           case when p_week is null then 0 else mr_crypto_base(a.id, p_week) end as cbase,
           case when done then coalesce((select sr.crypto from stage_results sr where sr.stage_id = st.id and sr.player_id = a.player_id), 0)
                else mr_crypto_earn(a.id) end as cnow,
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
    'week', p_week, 'week_now', case when st.status = 'active' then mr_week_of(st, mr_sa_today()) end,
    'starts_at', t0, 'ends_at', t1, 'chart_end', chart_end, 'today', today0,
    'players', coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.display_name, 'color', p.color, 'ticker', p.ticker, 'me', p.id = auth.uid(),
        'now', round(acc.eq - acc.deposits - acc.base, 2),
        'prev', case when pv.account_id is not null then round(pv.equity - pv.deposits - acc.base, 2) end,
        'today_pct', case when pv.equity > 0 then round(((acc.eq - acc.deposits) - (pv.equity - pv.deposits)) / pv.equity * 100, 2) end,
        'split', jsonb_build_object('crypto', round(acc.cnow - acc.cbase, 2),
                                    'stocks', round(acc.eq - acc.deposits - acc.base - (acc.cnow - acc.cbase), 2)),
        'stats', mr_play_stats(acc.id, w0, t1),
        -- stage view: each week's result (null until that week starts), adding up to the stage total
        'weeks', case when p_week is null then (
          select jsonb_agg(case when st.starts_on + (w - 1) * 7 > mr_sa_today() then null
                 else round(case when w < 3 and st.starts_on + w * 7 <= mr_sa_today() then mr_week_base(acc.id, w + 1)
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

create or replace function public.mr_race_day_inner(p_stage bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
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
    select a.id, a.player_id, a.deposits, mr_equity(a.id) as eq, mr_crypto_earn(a.id) as cnow from accounts a where a.stage_id = st.id
  ),
  base as (   -- where each player stood before the open
    select distinct on (s.account_id) s.account_id, s.equity, s.equity - s.deposits as b, s.crypto
    from snapshots s join acc on acc.id = s.account_id where s.at < d.open_at order by s.account_id, s.at desc
  ),
  pts as (
    select s.account_id, s.at, s.equity - s.deposits as e
    from snapshots s join acc on acc.id = s.account_id where s.at >= d.open_at and s.at <= d.close_at
  )
  select jsonb_build_object(
    'stage', jsonb_build_object('id', st.id, 'number', st.number, 'status', st.status),
    'week', null, 'day', d.day, 'early', d.early,
    'week_now', case when st.status = 'active' then mr_week_of(st, mr_sa_today()) end,
    'starts_at', d.open_at, 'ends_at', d.close_at, 'today', d.open_at,
    'players', coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.display_name, 'color', p.color, 'ticker', p.ticker, 'me', p.id = auth.uid(),
        'now', round(acc.eq - acc.deposits - coalesce(bs.b, 0), 2),
        'prev', null,
        'today_pct', case when coalesce(bs.equity, acc.deposits) > 0
                          then round((acc.eq - acc.deposits - coalesce(bs.b, 0)) / coalesce(bs.equity, acc.deposits) * 100, 2) end,
        'split', jsonb_build_object('crypto', round(acc.cnow - coalesce(bs.crypto, 0), 2),
                                    'stocks', round(acc.eq - acc.deposits - coalesce(bs.b, 0) - (acc.cnow - coalesce(bs.crypto, 0)), 2)),
        'stats', mr_play_stats(acc.id, d.open_at, d.close_at),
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

-- Protecting a waiting buy: measured from its price when you don't own the stock yet.
create or replace function public.mr_waiting_buy_price(p_player uuid, p_symbol text) returns numeric
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from positions p join accounts a on a.id = p.account_id
                           where a.player_id = p_player and a.stage_id = (mr_active_stage()).id and p.symbol = p_symbol) then null
    else (select o.at_price from orders o join accounts a on a.id = o.account_id
          where a.player_id = p_player and a.stage_id = (mr_active_stage()).id and o.symbol = p_symbol
            and o.side = 'buy' and o.status = 'queued' and o.at_price is not null
          order by o.created_at desc limit 1) end
$$;
revoke execute on function public.mr_waiting_buy_price(uuid, text) from public, anon, authenticated;
grant execute on function public.mr_waiting_buy_price(uuid, text) to service_role;

-- ───────────── the job runs every minute, around the clock (crypto never closes) ─────────────
select cron.unschedule('mr-tick') where exists (select 1 from cron.job where jobname = 'mr-tick');
select cron.schedule('mr-tick', '* * * * *', $job$
  select net.http_post(
    url := 'https://bnmyjjpryfjyfvebtfje.supabase.co/functions/v1/tick',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-run-token', (select decrypted_secret from vault.decrypted_secrets where name = 'run_token')),
    body := '{}'::jsonb, timeout_milliseconds := 55000)
$job$);

revoke execute on function public.mr_is_crypto(text), public.mr_crypto_earn(bigint), public.mr_crypto_base(bigint, integer),
  public.mr_week_start(stages, integer) from public, anon, authenticated;
