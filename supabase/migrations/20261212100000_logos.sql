-- Market Royale 0.5.0: stock logos (from Finnhub's company profile), fetched once per stock.
alter table public.assets add column if not exists logo text;
alter table public.assets add column if not exists logo_checked timestamptz;
