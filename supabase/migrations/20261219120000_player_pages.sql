-- 1.4.0: each player's own "stock" page.

-- When stop-losses and take-profits were set, so "protected with a stop-loss" can be worked out over time.
create table if not exists public.exit_log (
  id bigint generated always as identity primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  symbol text not null,
  stop_price numeric(16,4),
  target_price numeric(16,4),
  at timestamptz not null default now()
);
create index if not exists exit_log_acc on public.exit_log (account_id, symbol, at);
alter table public.exit_log enable row level security;
revoke all on public.exit_log from anon, authenticated;
grant select, insert on public.exit_log to service_role;

create or replace function public.mr_log_exit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into exit_log(account_id, symbol, stop_price, target_price) values (new.account_id, new.symbol, new.stop_price, new.target_price);
  return new;
end $$;
revoke execute on function public.mr_log_exit() from public, anon, authenticated;
drop trigger if exists exits_log on public.exits;
create trigger exits_log after insert or update on public.exits for each row execute function public.mr_log_exit();

-- Sections of a player's page that have opened, and when (for the "New" tag). Only the server reads or writes it;
-- the rules for opening them are kept in a private server setting, not here.
create table if not exists public.player_sections (
  player_id uuid not null references public.players(id) on delete cascade,
  section text not null,
  opened_at timestamptz not null default now(),
  primary key (player_id, section)
);
alter table public.player_sections enable row level security;
revoke all on public.player_sections from anon, authenticated;
grant select, insert, update, delete on public.player_sections to service_role;

-- Each account's earnings through a stage, one point per 30 minutes (the last of each half hour), for charts.
create or replace function public.mr_profile_series(p_stage bigint)
returns table (account_id bigint, at timestamptz, equity numeric, deposits numeric)
language sql stable security definer set search_path = public as $$
  select distinct on (s.account_id, date_bin('30 minutes', s.at, timestamptz '2026-01-01'))
         s.account_id, s.at, s.equity, s.deposits
  from snapshots s join accounts a on a.id = s.account_id
  where a.stage_id = p_stage
  order by s.account_id, date_bin('30 minutes', s.at, timestamptz '2026-01-01'), s.at desc
$$;
revoke execute on function public.mr_profile_series(bigint) from public, anon, authenticated;
grant execute on function public.mr_profile_series(bigint) to service_role;
