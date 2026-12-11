-- Run in Supabase → SQL Editor. Safe to run again: every statement is idempotent,
-- so after updating StepCast just paste and run the whole file once more.

create table if not exists public.guides (
  id         text primary key,
  data       jsonb not null,
  created_at timestamptz not null default now()
);

-- SHA-256 of the secret delete token handed to the publisher (the token itself is never stored).
alter table public.guides add column if not exists delete_hash text;

-- Block direct access with the public (publishable / anon) key: no policies = no rows.
alter table public.guides enable row level security;

-- New Supabase projects don't grant API roles access to tables you create yourself.
-- The app's server uses the secret key, which runs as the service_role role.
grant select, insert, delete on table public.guides to service_role;

-- Safety net for a public demo: refuse new guides once the table reaches ~350 MB, so the
-- free 500 MB database can't be filled up (which would make the project read-only).
-- It measures the table's files, which only shrink after a rewrite: to free space after deleting
-- old guides, run  vacuum full public.guides;
create or replace function public.guides_size_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_catalog.pg_total_relation_size('public.guides') > 350 * 1024 * 1024 then
    raise exception 'StepCast storage is full';
  end if;
  return new;
end;
$$;

drop trigger if exists guides_size_guard on public.guides;
create trigger guides_size_guard
  before insert on public.guides
  for each row execute function public.guides_size_guard();
