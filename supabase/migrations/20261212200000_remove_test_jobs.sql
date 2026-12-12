-- Remove the two price-check jobs left over from early testing. The game clock (mr-tick) stays.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'mr-price-check') then perform cron.unschedule('mr-price-check'); end if;
  if exists (select 1 from cron.job where jobname = 'mr-price-universe') then perform cron.unschedule('mr-price-universe'); end if;
end $$;
