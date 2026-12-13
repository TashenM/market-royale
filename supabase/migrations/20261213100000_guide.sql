-- Market Royale 0.9.0: the welcome guide. Remembers which tours each player has seen, on any device.
alter table public.players add column if not exists guide jsonb not null default '{}'::jsonb;
-- Players who joined before the guide existed have already found their way around.
update public.players set guide = '{"all": true}'::jsonb where guide = '{}'::jsonb and created_at < now();
grant update (guide) on public.players to authenticated;
