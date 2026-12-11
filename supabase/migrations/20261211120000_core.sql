-- Market Royale: core schema (v0.1.0)
-- Money in US dollars. Shares are fractional (6 dp). Earnings never count top-ups.

create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists pg_trgm with schema extensions;

-- ───────────────────────── tables ─────────────────────────

create table if not exists public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  color text not null default '#3550E0',
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.seasons (
  id bigint generated always as identity primary key,
  number int not null unique,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'upcoming' check (status in ('upcoming','active','finished'))
);

create table if not exists public.stages (
  id bigint generated always as identity primary key,
  season_id bigint not null references public.seasons(id) on delete cascade,
  number int not null check (number between 1 and 4),
  starts_on date not null,              -- a Monday
  ends_on date not null,                -- the Friday of week 3
  starting_cash numeric(14,2) not null default 1000,
  weekly_topup numeric(14,2) not null default 100,
  points_weight numeric(6,2) not null default 1,
  status text not null default 'upcoming' check (status in ('upcoming','active','finished')),
  unique (season_id, number)
);

create table if not exists public.accounts (
  id bigint generated always as identity primary key,
  stage_id bigint not null references public.stages(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  cash numeric(14,2) not null default 0,
  deposits numeric(14,2) not null default 0,   -- starting cash + every top-up
  created_at timestamptz not null default now(),
  unique (stage_id, player_id)
);

create table if not exists public.cash_events (
  id bigint generated always as identity primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  kind text not null check (kind in ('start','topup','buy','sell','refund','close')),
  amount numeric(14,2) not null,         -- + into cash, - out of cash
  week int,
  order_id bigint,
  at timestamptz not null default now()
);
create unique index if not exists cash_events_one_topup_per_week on public.cash_events(account_id, week) where kind = 'topup';

create table if not exists public.assets (
  symbol text primary key,
  name text not null,
  exchange text,
  fractionable boolean,
  updated_at timestamptz not null default now()
);
create index if not exists assets_name_trgm on public.assets using gin (lower(name) extensions.gin_trgm_ops);

create table if not exists public.prices (
  symbol text primary key,
  last numeric(16,4),
  last_at timestamptz,
  prev_close numeric(16,4),
  day_open numeric(16,4),
  source text,
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  symbol text not null,
  side text not null check (side in ('buy','sell')),
  amount numeric(14,2),                  -- dollars asked for (buys, and sells by dollars)
  qty numeric(20,6),                     -- shares asked for (sells by shares); null with sell_all
  sell_all boolean not null default false,
  status text not null default 'queued' check (status in ('queued','filled','cancelled','rejected')),
  fill_price numeric(16,4),
  fill_qty numeric(20,6),
  fill_value numeric(14,2),
  fill_source text,
  realized numeric(14,2),               -- sells: profit or loss locked in
  note text,
  created_at timestamptz not null default now(),
  filled_at timestamptz
);
create index if not exists orders_account on public.orders(account_id, created_at desc);
create index if not exists orders_queued on public.orders(status) where status = 'queued';

create table if not exists public.positions (
  account_id bigint not null references public.accounts(id) on delete cascade,
  symbol text not null,
  qty numeric(20,6) not null,
  cost numeric(14,2) not null,           -- total paid for the shares still held
  opened_at timestamptz not null default now(),
  primary key (account_id, symbol)
);

create table if not exists public.snapshots (
  account_id bigint not null references public.accounts(id) on delete cascade,
  at timestamptz not null default now(),
  equity numeric(14,2) not null,
  deposits numeric(14,2) not null,
  primary key (account_id, at)
);

create table if not exists public.week_results (
  stage_id bigint not null references public.stages(id) on delete cascade,
  week int not null,
  player_id uuid not null references public.players(id) on delete cascade,
  equity_end numeric(14,2) not null,
  earnings numeric(14,2) not null,
  rank int not null,
  primary key (stage_id, week, player_id)
);

create table if not exists public.stage_results (
  stage_id bigint not null references public.stages(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  earnings numeric(14,2) not null,
  rank int not null,
  points numeric(8,2) not null,
  primary key (stage_id, player_id)
);

create table if not exists public.market_clock (
  id int primary key default 1 check (id = 1),
  is_open boolean,
  next_open timestamptz,
  next_close timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.market_clock(id) values (1) on conflict do nothing;

-- ───────────────────────── access ─────────────────────────
-- Players read shared game data; their own orders, positions and cash only.

alter table public.players       enable row level security;
alter table public.seasons       enable row level security;
alter table public.stages        enable row level security;
alter table public.accounts      enable row level security;
alter table public.cash_events   enable row level security;
alter table public.assets        enable row level security;
alter table public.prices        enable row level security;
alter table public.orders        enable row level security;
alter table public.positions     enable row level security;
alter table public.snapshots     enable row level security;
alter table public.week_results  enable row level security;
alter table public.stage_results enable row level security;
alter table public.market_clock  enable row level security;

grant usage on schema public to authenticated, service_role;
grant select on public.players, public.seasons, public.stages, public.assets, public.prices,
                public.week_results, public.stage_results, public.market_clock,
                public.accounts, public.orders, public.positions, public.cash_events, public.snapshots
  to authenticated;
grant update (display_name, color) on public.players to authenticated;
grant all on all tables in schema public to service_role;

create or replace function public.my_account_ids() returns setof bigint
language sql stable security definer set search_path = public as
$$ select id from accounts where player_id = auth.uid() $$;

drop policy if exists r on public.players;       create policy r on public.players       for select to authenticated using (true);
drop policy if exists u on public.players;       create policy u on public.players       for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists r on public.seasons;       create policy r on public.seasons       for select to authenticated using (true);
drop policy if exists r on public.stages;        create policy r on public.stages        for select to authenticated using (true);
drop policy if exists r on public.assets;        create policy r on public.assets        for select to authenticated using (true);
drop policy if exists r on public.prices;        create policy r on public.prices        for select to authenticated using (true);
drop policy if exists r on public.week_results;  create policy r on public.week_results  for select to authenticated using (true);
drop policy if exists r on public.stage_results; create policy r on public.stage_results for select to authenticated using (true);
drop policy if exists r on public.market_clock;  create policy r on public.market_clock  for select to authenticated using (true);
drop policy if exists r on public.accounts;      create policy r on public.accounts      for select to authenticated using (player_id = auth.uid());
drop policy if exists r on public.orders;        create policy r on public.orders        for select to authenticated using (account_id in (select public.my_account_ids()));
drop policy if exists r on public.positions;     create policy r on public.positions     for select to authenticated using (account_id in (select public.my_account_ids()));
drop policy if exists r on public.cash_events;   create policy r on public.cash_events   for select to authenticated using (account_id in (select public.my_account_ids()));
drop policy if exists r on public.snapshots;     create policy r on public.snapshots     for select to authenticated using (account_id in (select public.my_account_ids()));

-- A new login creates the player (invites are sent from the Supabase dashboard).
create or replace function public.on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into players(id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  perform mr_ensure_accounts();
  return new;
end $$;
