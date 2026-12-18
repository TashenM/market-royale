-- The server's own role needs explicit access to the Insights cache on this project (new tables don't get it by
-- default here), otherwise every open re-fetched everything and nothing was saved. Players still have no access.
grant select, insert, update, delete on public.insights_cache to service_role;
