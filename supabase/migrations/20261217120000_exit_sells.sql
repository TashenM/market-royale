-- A stop-loss or take-profit always goes through, even when a sell order is already waiting for that stock
-- (for example "sell at $X or higher"). Once it has sold everything, the waiting sells for that stock are
-- cancelled with a note, instead of being left to fail later.
create or replace function public.mr_sell(p_player uuid, p_symbol text, p_amount numeric, p_qty numeric, p_all boolean,
                                          p_price numeric, p_source text, p_at numeric default null, p_dir text default null)
returns orders language plpgsql security definer set search_path = public as $$
declare st stages; acc accounts; pos positions; o orders; pending numeric; free numeric;
        is_exit boolean := coalesce(p_source in ('stop', 'target'), false);
begin
  st := mr_active_stage();
  if st.id is null then raise exception 'No stage is running right now.'; end if;
  select * into acc from accounts where stage_id = st.id and player_id = p_player for update;
  if acc.id is null then raise exception 'You are not in this stage.'; end if;
  select * into pos from positions where account_id = acc.id and symbol = p_symbol for update;
  if pos.qty is null or pos.qty <= 0 then raise exception 'You don''t own any %.', p_symbol; end if;
  if p_qty is not null and p_qty <= 0 then raise exception 'Enter an amount above zero.'; end if;
  if not is_exit then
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
  end if;

  insert into orders(account_id, symbol, side, amount, qty, sell_all, at_price, at_dir)
  values (acc.id, p_symbol, 'sell', round(p_amount, 2), round(p_qty, 6), coalesce(p_all, false),
          case when is_exit then null else round(p_at, 4) end,
          case when p_at is not null and not is_exit then p_dir end) returning * into o;
  if p_price is not null and (p_at is null or is_exit) then o := mr_fill(o.id, p_price, p_source); end if;

  -- everything is sold: other waiting sells for this stock have nothing left to sell
  if is_exit and not exists (select 1 from positions where account_id = acc.id and symbol = p_symbol) then
    update orders set status = 'cancelled',
                      note = case when p_source = 'stop' then 'Your stop-loss sold it first.' else 'Your take-profit sold it first.' end
    where account_id = acc.id and symbol = p_symbol and side = 'sell' and status = 'queued';
  end if;
  return o;
end $$;
revoke execute on function public.mr_sell(uuid, text, numeric, numeric, boolean, numeric, text, numeric, text) from public, anon, authenticated;
grant execute on function public.mr_sell(uuid, text, numeric, numeric, boolean, numeric, text, numeric, text) to service_role;

-- Levels keep 4 decimals (coins like Dogecoin trade under a dime; rounding to cents could put a stop-loss above the
-- price, so it sold straight away) and the check runs on the rounded level.
create or replace function public.mr_set_exits(p_player uuid, p_symbol text, p_stop numeric, p_target numeric, p_ref numeric)
returns exits language plpgsql security definer set search_path = public as $$
declare st stages; acc accounts; e exits;
        s numeric := case when p_stop is null then null when p_stop < 1 then round(p_stop, 4) else round(p_stop, 2) end;
        t numeric := case when p_target is null then null when p_target < 1 then round(p_target, 4) else round(p_target, 2) end;
begin
  st := mr_active_stage();
  if st.id is null then raise exception 'No stage is running right now.'; end if;
  select * into acc from accounts where stage_id = st.id and player_id = p_player;
  if acc.id is null then raise exception 'You are not in this stage.'; end if;
  if s is null and t is null then
    delete from exits where account_id = acc.id and symbol = p_symbol;
    return null;
  end if;
  if p_ref is null or p_ref <= 0 then raise exception 'We couldn''t get a price for %. Try again in a minute.', p_symbol; end if;
  if s is not null and (s <= 0 or s >= p_ref) then
    raise exception 'The price has moved to $%. Set your stop-loss below that.', to_char(p_ref, case when p_ref < 1 then 'FM990.0000' else 'FM999,990.00' end);
  end if;
  if t is not null and t <= p_ref then
    raise exception 'The price has moved to $%. Set your take-profit above that.', to_char(p_ref, case when p_ref < 1 then 'FM990.0000' else 'FM999,990.00' end);
  end if;
  insert into exits(account_id, symbol, stop_price, target_price, ref_price, updated_at)
  values (acc.id, p_symbol, s, t, p_ref, now())
  on conflict (account_id, symbol) do update
    set stop_price = excluded.stop_price, target_price = excluded.target_price, ref_price = excluded.ref_price, updated_at = now()
  returning * into e;
  return e;
end $$;
revoke execute on function public.mr_set_exits(uuid, text, numeric, numeric, numeric) from public, anon, authenticated;
grant execute on function public.mr_set_exits(uuid, text, numeric, numeric, numeric) to service_role;
