-- Market Royale: the test season (v0.1.0)
-- Twelve weeks, four stages of three weeks. Stage weeks run Monday to Friday.
insert into public.seasons(number, name, starts_on, ends_on)
values (0, 'Test season', date '2026-12-07', date '2027-02-26')
on conflict (number) do nothing;

insert into public.stages(season_id, number, starts_on, ends_on, starting_cash, weekly_topup, points_weight)
select s.id, x.n, x.a, x.b, 1000, 100, 1
from public.seasons s,
     (values (1, date '2026-12-07', date '2026-12-25'),
             (2, date '2026-12-28', date '2027-01-15'),
             (3, date '2027-01-18', date '2027-02-05'),
             (4, date '2027-02-08', date '2027-02-26')) as x(n, a, b)
where s.number = 0
on conflict (season_id, number) do nothing;
