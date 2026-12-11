-- Market Royale 0.1.1: invite-only sign-up with one-time codes.

create table if not exists public.invites (
  code text primary key,
  created_by uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  claimed_at timestamptz,
  used_by uuid references public.players(id) on delete set null,
  used_at timestamptz
);
alter table public.invites enable row level security;
grant all on public.invites to service_role;
grant select on public.invites to authenticated;
drop policy if exists r on public.invites;
create policy r on public.invites for select to authenticated using (created_by = auth.uid());

-- readable, hard-to-guess codes like K7QM-3XPD
create or replace function public.mr_new_code() returns text
language plpgsql volatile as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; s text := ''; b bytea := extensions.gen_random_bytes(8);
begin
  for i in 0..7 loop s := s || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
  return substr(s, 1, 4) || '-' || substr(s, 5, 4);
end $$;

-- Hosts create invites from the app.
create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not exists (select 1 from players where id = auth.uid() and is_admin) then
    raise exception 'Only the game''s host can invite players.';
  end if;
  c := mr_new_code();
  insert into invites(code, created_by) values (c, auth.uid());
  return c;
end $$;
revoke execute on function public.create_invite() from public, anon;
grant execute on function public.create_invite() to authenticated;
revoke execute on function public.mr_new_code() from public, anon, authenticated;

-- The first player to join becomes the host.
create or replace function public.on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into players(id, display_name, is_admin)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1)),
          not exists (select 1 from players where is_admin))
  on conflict (id) do nothing;
  perform mr_ensure_accounts();
  return new;
end $$;

-- One starter code for the host, created inside the database (never in this repo).
insert into public.invites(code, expires_at)
select public.mr_new_code(), now() + interval '30 days'
where not exists (select 1 from public.invites);
