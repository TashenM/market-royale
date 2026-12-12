-- Market Royale 0.6.0: stop-loss and take-profit.
-- One row per position: sell everything if the price falls to stop_price or rises to target_price.
-- The game clock checks them every 5 minutes while the market is open.

create table if not exists public.exits (
  account_id bigint not null references public.accounts(id) on delete cascade,
  symbol text not null,
  stop_price numeric(14,4),
  target_price numeric(14,4),
  ref_price numeric(14,4),               -- the price when it was set, for showing distances
  updated_at timestamptz not null default now(),
  primary key (account_id, symbol),
  check (stop_price is null or stop_price > 0),
  check (target_price is null or target_price > 0)
);
alter table public.exits enable row level security;
grant select on public.exits to authenticated;
grant all on public.exits to service_role;
drop policy if exists r on public.exits;
create policy r on public.exits for select to authenticated using (account_id in (select public.my_account_ids()));

-- Sets or clears (both null) the stop-loss and take-profit on a player's stock this stage.
create or replace function public.mr_set_exits(p_player uuid, p_symbol text, p_stop numeric, p_target numeric, p_ref numeric)
returns exits language plpgsql security definer set search_path = public as $$
declare st stages; acc accounts; e exits;
begin
  st := mr_active_stage();
  if st.id is null then raise exception 'No stage is running right now.'; end if;
  select * into acc from accounts where stage_id = st.id and player_id = p_player;
  if acc.id is null then raise exception 'You are not in this stage.'; end if;
  if p_stop is null and p_target is null then
    delete from exits where account_id = acc.id and symbol = p_symbol;
    return null;
  end if;
  if p_ref is null or p_ref <= 0 then raise exception 'We couldn''t get a price for %. Try again in a minute.', p_symbol; end if;
  if p_stop is not null and p_stop >= p_ref then
    raise exception 'Your stop-loss has to be below the current price of $%.', to_char(p_ref, 'FM999,990.00');
  end if;
  if p_target is not null and p_target <= p_ref then
    raise exception 'Your take-profit has to be above the current price of $%.', to_char(p_ref, 'FM999,990.00');
  end if;
  insert into exits(account_id, symbol, stop_price, target_price, ref_price, updated_at)
  values (acc.id, p_symbol, round(p_stop, 2), round(p_target, 2), p_ref, now())
  on conflict (account_id, symbol) do update
    set stop_price = excluded.stop_price, target_price = excluded.target_price, ref_price = excluded.ref_price, updated_at = now()
  returning * into e;
  return e;
end $$;

-- When a position is sold off completely (by hand, by a trigger or at the stage close), its exits go too.
create or replace function public.mr_drop_exits() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from exits where account_id = old.account_id and symbol = old.symbol;
  return old;
end $$;
drop trigger if exists positions_drop_exits on public.positions;
create trigger positions_drop_exits after delete on public.positions for each row execute function public.mr_drop_exits();

-- Exits that are live: the position exists and the market can act on it.
create or replace function public.mr_live_exits()
returns table (account_id bigint, player_id uuid, symbol text, stop_price numeric, target_price numeric)
language sql stable security definer set search_path = public as $$
  select e.account_id, a.player_id, e.symbol, e.stop_price, e.target_price
  from exits e join accounts a on a.id = e.account_id
  join positions p on p.account_id = e.account_id and p.symbol = e.symbol
  where a.stage_id = (mr_active_stage()).id
$$;

revoke execute on function public.mr_set_exits(uuid, text, numeric, numeric, numeric), public.mr_live_exits(), public.mr_drop_exits() from public, anon, authenticated;
grant execute on function public.mr_set_exits(uuid, text, numeric, numeric, numeric), public.mr_live_exits() to service_role;

-- The group feed says when a sale was a stop-loss or take-profit (still without the stock).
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
