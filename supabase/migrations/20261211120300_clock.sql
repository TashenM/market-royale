-- Market Royale: scheduler (v0.1.0)
-- The run token lives in Supabase Vault (added once by hand), never in this repo.

create table if not exists public.mr_meta (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table public.mr_meta enable row level security;
grant all on public.mr_meta to service_role;

-- (the separate price checker keeps running until its test is reviewed)

select cron.schedule('mr-tick', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://bnmyjjpryfjyfvebtfje.supabase.co/functions/v1/tick',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-run-token', (select decrypted_secret from vault.decrypted_secrets where name = 'run_token')),
    body := '{}'::jsonb, timeout_milliseconds := 120000)
$job$);
