-- Market Royale 0.1.1: a player added before invites existed becomes the host if there is none.
update public.players set is_admin = true
where id = (select id from public.players order by created_at limit 1)
  and not exists (select 1 from public.players where is_admin);
