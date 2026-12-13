-- Market Royale 1.0.1: Stage 1 opens early, on Sunday 13 December 2026 at 20:00 South Africa time (18:00 UTC),
-- so players get their $1,000 the evening before and can queue orders that buy at Monday's opening price.
-- The stage's weeks, top-ups and results still run from Monday 14 December.

alter table public.stages add column if not exists opens_at timestamptz;   -- optional early opening time
update public.stages set opens_at = timestamptz '2026-12-13 18:00:00+00'
where number = 1 and season_id = (select id from public.seasons where number = 1) and status = 'upcoming';

create or replace function public.mr_advance(p_after_close boolean) returns text
language plpgsql security definer set search_path = public as $$
declare st stages; today date := mr_ny_today(); msg text := ''; wk int; d date;
begin
  st := mr_active_stage();
  if st.id is not null then
    wk := mr_week_of(st, today);
    perform mr_awards(st, today, p_after_close);
    -- close finished weeks: a week ends at the close of its last trading day (usually Friday, earlier around holidays)
    for w in 1..3 loop
      d := mr_close_day(st, w);
      if d < today or (d = today and p_after_close) then
        if w < 3 then perform mr_close_week(st.id, w); end if;
      end if;
    end loop;
    d := mr_close_day(st, 3);
    if d < today or (d = today and p_after_close) then
      perform mr_close_stage(st.id);
      msg := msg || 'closed stage ' || st.id || '; ';
    end if;
  end if;
  if mr_active_stage() is null then
    update stages set status = 'active'
    where id = (select id from stages where status = 'upcoming' and ends_on >= today
                  and (starts_on <= today or (opens_at is not null and opens_at <= now())) order by starts_on limit 1)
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
