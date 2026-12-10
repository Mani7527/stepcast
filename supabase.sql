-- Run once in Supabase → SQL Editor (safe to run again).
create table if not exists public.guides (
  id         text primary key,
  data       jsonb not null,
  created_at timestamptz not null default now()
);

-- Block direct access with the public (publishable / anon) key: no policies = no rows.
alter table public.guides enable row level security;

-- New Supabase projects don't grant API roles access to tables you create yourself.
-- The app's server uses the secret key, which runs as the service_role role.
grant select, insert on table public.guides to service_role;
