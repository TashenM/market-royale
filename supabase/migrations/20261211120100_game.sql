-- Market Royale: game rules (v0.1.0)
-- All writes go through these functions. Only the server (service_role) may call the
-- trading and housekeeping ones; players get read-only views of the ladder and table.

create or replace function public.mr_ny_today() returns date
language sql stable as $$ select (now() at time zone 'America/New_York')::date $$;

create or replace function public.mr_active_stage() returns stages
language sql stable security definer set search_path = public as
$$ select * from stages where status = 'active' order by starts_on desc limit 1 $$;

create or replace function public.mr_week_of(p_stage stages, p_day date) returns int
language sql immutable as
$$ select least(3, greatest(1, ((p_day - p_stage.starts_on) / 7) + 1)) $$;

-- price used to value a holding: latest known price, else previous close
create or replace function public.mr_price(p_symbol text) returns numeric
language sql stable security definer set search_path = public as
$$ select coalesce(last, prev_close) from prices where symbol = p_symbol $$;

create or replace function public.mr_equity(p_account bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select a.cash
       + coalesce((select sum(round(p.qty * coalesce(mr_price(p.symbol), 0), 2)) from positions p where p.account_id = a.id), 0)
       + coalesce((select sum(o.amount) from orders o where o.account_id = a.id and o.status = 'queued' and o.side = 'buy'), 0)
  from accounts a where a.id = p_account
$$;

-- ───────────── stage lifecycle ─────────────

create or replace function public.mr_ensure_accounts() returns int
language plpgsql security definer set search_path = public as $$
declare st stages; pl record; acc bigint; n int := 0;
begin
  st := mr_active_stage();
  if st.id is null then return 0; end if;
  for pl in select id from players loop
    insert into accounts(stage_id, player_id, cash, deposits)
    values (st.id, pl.id, st.starting_cash, st.starting_cash)
    on conflict (stage_id, player_id) do nothing
    returning id into acc;
    if acc is not null then
      insert into cash_events(account_id, kind, amount, week) values (acc, 'start', st.starting_cash, 1);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- Credits the weekly top-up at the start of weeks 2 and 3 (once per account per week).
create or replace function public.mr_weekly_topups() returns int
language plpgsql security definer set search_path = public as $$
declare st stages; wk int; a record; n int := 0;
begin
  st := mr_active_stage();
  if st.id is null or st.weekly_topup <= 0 then return 0; end if;
  wk := mr_week_of(st, mr_ny_today());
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

create or replace function public.mr_snapshot() returns int
language plpgsql security definer set search_path = public as $$
declare st stages; n int;
begin
  st := mr_active_stage();
  if st.id is null then return 0; end if;
  insert into snapshots(account_id, at, equity, deposits)
  select id, date_trunc('minute', now()), mr_equity(id), deposits from accounts where stage_id = st.id
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Weekly result: equity change over the week, top-ups removed.
create or replace function public.mr_close_week(p_stage bigint, p_week int) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if exists (select 1 from week_results where stage_id = p_stage and week = p_week) then return 0; end if;
  insert into week_results(stage_id, week, player_id, equity_end, earnings, rank)
  select p_stage, p_week, r.player_id, r.eq, r.earn, rank() over (order by r.earn desc)
  from (
    select a.player_id, mr_equity(a.id) as eq,
           mr_equity(a.id)
           - coalesce((select w.equity_end from week_results w where w.stage_id = p_stage and w.week = p_week - 1 and w.player_id = a.player_id),
                      (select sum(amount) from cash_events c where c.account_id = a.id and c.kind = 'start'))
           - coalesce((select sum(amount) from cash_events c where c.account_id = a.id and c.kind = 'topup' and c.week = p_week), 0) as earn
    from accounts a where a.stage_id = p_stage
  ) r;
  get diagnostics n = row_count;
  return n;
end $$;

-- Points for a stage finish, scaled by the stage's weight.
create or replace function public.mr_points_for(p_rank int) returns numeric
language sql immutable as
$$ select (array[10,7,5,3,1])[least(p_rank, 5)]::numeric $$;

-- Ends the stage: sells everything at the last price, cancels queued orders, records results.
create or replace function public.mr_close_stage(p_stage bigint) returns int
language plpgsql security definer set search_path = public as $$
declare st stages; o record; p record; n int;
begin
  select * into st from stages where id = p_stage for update;
  if st.status <> 'active' then return 0; end if;
  for o in select * from orders where status = 'queued' and account_id in (select id from accounts where stage_id = p_stage) loop
    perform mr_cancel(o.id, null, 'Stage ended before the market opened');
  end loop;
  for w in 1..3 loop perform mr_close_week(p_stage, w); end loop;
  for p in select ps.*, mr_price(ps.symbol) px from positions ps join accounts a on a.id = ps.account_id where a.stage_id = p_stage loop
    update accounts set cash = cash + round(p.qty * coalesce(p.px,0), 2) where id = p.account_id;
    insert into cash_events(account_id, kind, amount) values (p.account_id, 'close', round(p.qty * coalesce(p.px,0), 2));
    delete from positions where account_id = p.account_id and symbol = p.symbol;
  end loop;
  insert into stage_results(stage_id, player_id, earnings, rank, points)
  select p_stage, r.player_id, r.earn, r.rk, mr_points_for(r.rk::int) * st.points_weight
  from (select player_id, cash - deposits as earn, rank() over (order by cash - deposits desc) rk
        from accounts where stage_id = p_stage) r
  on conflict do nothing;
  get diagnostics n = row_count;
  update stages set status = 'finished' where id = p_stage;
  return n;
end $$;

-- Opens whichever stage should be running today, closes ones that are over.
-- p_after_close: true once the market has shut for the day (closing prices are in).
create or replace function public.mr_advance(p_after_close boolean) returns text
language plpgsql security definer set search_path = public as $$
declare st stages; today date := mr_ny_today(); msg text := ''; wk int;
begin
  st := mr_active_stage();
  if st.id is not null then
    wk := mr_week_of(st, today);
    -- close finished weeks (a week ends Friday after the close)
    for w in 1..3 loop
      if (st.starts_on + (w-1)*7 + 4 < today) or (st.starts_on + (w-1)*7 + 4 = today and p_after_close) then
        if w < 3 then perform mr_close_week(st.id, w); end if;
      end if;
    end loop;
    if today > st.ends_on or (today = st.ends_on and p_after_close) then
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

-- ───────────── trading ─────────────

-- Buy p_amount dollars of p_symbol. With p_price null the order waits for the open.
create or replace function public.mr_buy(p_player uuid, p_symbol text, p_amount numeric, p_price numeric, p_source text)
returns orders language plpgsql security definer set search_path = public as $$
declare st stages; acc accounts; o orders; q numeric;
begin
  st := mr_active_stage();
  if st.id is null then raise exception 'No stage is running right now.'; end if;
  select * into acc from accounts where stage_id = st.id and player_id = p_player for update;
  if acc.id is null then raise exception 'You are not in this stage.'; end if;
  p_amount := round(p_amount, 2);
  if p_amount < 1 then raise exception 'The smallest order is $1.'; end if;
  if p_amount > acc.cash then raise exception 'You only have $% to spend.', to_char(acc.cash, 'FM999,999,990.00'); end if;
  if not exists (select 1 from assets where symbol = p_symbol) then raise exception 'That stock is not available.'; end if;

  update accounts set cash = cash - p_amount where id = acc.id;
  insert into orders(account_id, symbol, side, amount) values (acc.id, p_symbol, 'buy', p_amount) returning * into o;
  insert into cash_events(account_id, kind, amount, order_id) values (acc.id, 'buy', -p_amount, o.id);
  if p_price is not null then o := mr_fill(o.id, p_price, p_source); end if;
  return o;
end $$;

-- Sell by dollars (p_amount), by shares (p_qty) or everything (p_all).
create or replace function public.mr_sell(p_player uuid, p_symbol text, p_amount numeric, p_qty numeric, p_all boolean, p_price numeric, p_source text)
returns orders language plpgsql security definer set search_path = public as $$
declare st stages; acc accounts; pos positions; o orders; pending numeric; free numeric;
begin
  st := mr_active_stage();
  if st.id is null then raise exception 'No stage is running right now.'; end if;
  select * into acc from accounts where stage_id = st.id and player_id = p_player for update;
  if acc.id is null then raise exception 'You are not in this stage.'; end if;
  select * into pos from positions where account_id = acc.id and symbol = p_symbol for update;
  if pos.qty is null or pos.qty <= 0 then raise exception 'You don''t own any %.', p_symbol; end if;
  select coalesce(sum(qty), 0) into pending from orders where account_id = acc.id and symbol = p_symbol and side = 'sell' and status = 'queued' and qty is not null;
  if exists (select 1 from orders where account_id = acc.id and symbol = p_symbol and side = 'sell' and status = 'queued' and (sell_all or amount is not null)) then
    raise exception 'You already have a sell order waiting for %.', p_symbol;
  end if;
  free := pos.qty - pending;
  if p_qty is not null and round(p_qty, 6) > free then raise exception 'You can sell up to % shares.', round(free, 6); end if;
  if p_amount is not null and round(p_amount, 2) < 1 then raise exception 'The smallest order is $1.'; end if;

  insert into orders(account_id, symbol, side, amount, qty, sell_all)
  values (acc.id, p_symbol, 'sell', round(p_amount, 2), round(p_qty, 6), coalesce(p_all, false)) returning * into o;
  if p_price is not null then o := mr_fill(o.id, p_price, p_source); end if;
  return o;
end $$;

-- Fills one queued order at p_price.
create or replace function public.mr_fill(p_order bigint, p_price numeric, p_source text)
returns orders language plpgsql security definer set search_path = public as $$
declare o orders; pos positions; q numeric; v numeric; c numeric;
begin
  select * into o from orders where id = p_order for update;
  if o.status <> 'queued' then return o; end if;
  if p_price is null or p_price <= 0 then raise exception 'No price for %.', o.symbol; end if;

  if o.side = 'buy' then
    q := round(o.amount / p_price, 6);
    insert into positions(account_id, symbol, qty, cost) values (o.account_id, o.symbol, q, o.amount)
    on conflict (account_id, symbol) do update set qty = positions.qty + excluded.qty, cost = positions.cost + excluded.cost;
    update orders set status = 'filled', fill_price = p_price, fill_qty = q, fill_value = o.amount, fill_source = p_source, filled_at = now()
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
    c := case when q >= pos.qty then pos.cost else round(pos.cost * q / pos.qty, 2) end;
    if q >= pos.qty then delete from positions where account_id = o.account_id and symbol = o.symbol;
    else update positions set qty = qty - q, cost = cost - c where account_id = o.account_id and symbol = o.symbol; end if;
    update accounts set cash = cash + v where id = o.account_id;
    insert into cash_events(account_id, kind, amount, order_id) values (o.account_id, 'sell', v, o.id);
    update orders set status = 'filled', fill_price = p_price, fill_qty = q, fill_value = v, realized = v - c, fill_source = p_source, filled_at = now()
    where id = o.id returning * into o;
  end if;
  return o;
end $$;

-- Cancels a queued order. p_player null = system cancel.
create or replace function public.mr_cancel(p_order bigint, p_player uuid, p_note text default null)
returns orders language plpgsql security definer set search_path = public as $$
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
  return o;
end $$;

-- Players cancel their own waiting orders directly.
create or replace function public.cancel_order(p_order bigint) returns orders
language sql security definer set search_path = public as
$$ select mr_cancel(p_order, auth.uid(), null) $$;

-- ───────────── read models for the app ─────────────

create or replace function public.stage_ladder(p_stage bigint default null)
returns table(player_id uuid, display_name text, color text, earnings numeric, equity numeric, rank bigint, earnings_prev numeric, is_me boolean)
language sql stable security definer set search_path = public as $$
  with st as (select coalesce(p_stage, (select id from stages where status = 'active' order by starts_on desc limit 1),
                              (select id from stages order by starts_on desc limit 1)) as id),
  cur as (
    select a.id, a.player_id, a.deposits,
           case when s.status = 'finished' then a.cash else mr_equity(a.id) end as eq
    from accounts a join stages s on s.id = a.stage_id where a.stage_id = (select id from st)
  ),
  prev as (  -- earnings as of the snapshot roughly a day ago, for movement arrows
    select distinct on (sn.account_id) sn.account_id, sn.equity - sn.deposits as e
    from snapshots sn join cur on cur.id = sn.account_id
    where sn.at <= now() - interval '20 hours'
    order by sn.account_id, sn.at desc
  )
  select c.player_id, p.display_name, p.color, round(c.eq - c.deposits, 2), round(c.eq, 2),
         rank() over (order by c.eq - c.deposits desc), prev.e, c.player_id = auth.uid()
  from cur c join players p on p.id = c.player_id left join prev on prev.account_id = c.id
  order by 6, 2
$$;

create or replace function public.season_table(p_season bigint default null)
returns table(player_id uuid, display_name text, color text, points numeric, earnings numeric, stages_played bigint, rank bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with se as (select coalesce(p_season, (select id from seasons where status = 'active' order by starts_on desc limit 1),
                              (select id from seasons order by starts_on desc limit 1)) as id)
  select p.id, p.display_name, p.color, coalesce(sum(r.points), 0), coalesce(sum(r.earnings), 0), count(r.stage_id),
         rank() over (order by coalesce(sum(r.points), 0) desc, coalesce(sum(r.earnings), 0) desc), p.id = auth.uid()
  from players p
  left join stage_results r on r.player_id = p.id and r.stage_id in (select id from stages where season_id = (select id from se))
  group by p.id order by 7, 2
$$;

-- Everything the home screen needs for the signed-in player.
create or replace function public.my_home() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st stages; acc accounts; res jsonb;
begin
  st := mr_active_stage();
  if st.id is null then
    return jsonb_build_object('stage', null, 'clock', (select to_jsonb(m) from market_clock m));
  end if;
  select * into acc from accounts where stage_id = st.id and player_id = auth.uid();
  select jsonb_build_object(
    'stage', to_jsonb(st) || jsonb_build_object('week', mr_week_of(st, mr_ny_today()),
                                                 'season', (select to_jsonb(s) from seasons s where s.id = st.season_id)),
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

-- ───────────── permissions on functions ─────────────
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.stage_ladder(bigint), public.season_table(bigint), public.my_home(),
                          public.cancel_order(bigint), public.my_account_ids() to authenticated;
grant execute on all functions in schema public to service_role;

drop trigger if exists on_new_user on auth.users;
create trigger on_new_user after insert on auth.users for each row execute function public.on_new_user();
