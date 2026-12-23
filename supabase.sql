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

-- Safety net for a public demo: refuse new guides once the table reaches ~350 MB, so that the free 500 MB database can't be
-- filled up (which would make the project read-only). Published guides can still grow until ~430 MB, because hiding a
-- private detail makes a screenshot up to a sixth larger, and that has to work even when there is no room for new guides.
-- It measures the table's files, which only shrink after a rewrite: to free space after deleting old guides, run
--   vacuum full public.guides;
create or replace function public.guides_size_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_catalog.pg_total_relation_size('public.guides') > (case tg_op when 'INSERT' then 350 else 430 end) * 1024 * 1024 then
    raise exception 'StepCast storage is full';
  end if;
  return new;
end;
$$;

drop trigger if exists guides_size_guard on public.guides;
create trigger guides_size_guard
  before insert on public.guides
  for each row execute function public.guides_size_guard();

-- ── Accounts, updates, statistics ──────────────────────────────────────────────────────────────
-- Who owns a guide when it was published signed in ("google:123…" / "github:123…"). Null = published
-- without an account: only the delete token can change it.
alter table public.guides add column if not exists owner_id text;
alter table public.guides add column if not exists updated_at timestamptz;
alter table public.guides add column if not exists views integer not null default 0;
alter table public.guides add column if not exists helpful integer not null default 0;
alter table public.guides add column if not exists unhelpful integer not null default 0;
create index if not exists guides_owner_idx on public.guides (owner_id, created_at desc) where owner_id is not null;

-- Editing a published guide in place.
grant update on table public.guides to service_role;

-- The storage guard also covers edits that make a guide bigger than by a few words (but not the counters, which don't touch
-- "data"). What is stored is compressed: || gives its full size, to compare with what comes in.
drop trigger if exists guides_size_guard_update on public.guides;
create trigger guides_size_guard_update
  before update of data on public.guides
  for each row when (pg_column_size(new.data) > pg_column_size(old.data || '{}'::jsonb) + 1000)
  execute function public.guides_size_guard();

-- A guide for its page: "1" stands in for each screenshot. They are nearly all of its size and have addresses of their own,
-- so a visit doesn't have to read a megabyte that is then thrown away.
create or replace function public.guide_outline(p_id text) returns jsonb
language sql stable
set search_path = ''
as $$
  select g.data || jsonb_build_object('steps', (
    select coalesce(jsonb_agg(case jsonb_typeof(s.step -> 'image') when 'string' then s.step || '{"image": "1"}' else s.step end order by s.n), '[]')
    from jsonb_array_elements(g.data -> 'steps') with ordinality as s(step, n)
  ))
  from public.guides as g
  where g.id = p_id;
$$;

-- Count a view or a "was this helpful?" answer in one atomic step.
create or replace function public.count_guide_event(p_id text, p_event text) returns void
language sql
set search_path = ''
as $$
  update public.guides set
    views     = views     + (p_event = 'view')::int,
    helpful   = helpful   + (p_event = 'helpful')::int,
    unhelpful = unhelpful + (p_event = 'unhelpful')::int
  where id = p_id;
$$;

-- Rate limits shared by every server instance. Keys are network addresses or account numbers, hashed with the server's
-- secret key so that they can't be worked out. The daily keep-alive deletes the rows that have run out.
create table if not exists public.rate_limits (
  key      text primary key,
  count    integer not null,
  reset_at timestamptz not null
);
alter table public.rate_limits enable row level security;
grant select, insert, update, delete on table public.rate_limits to service_role;

-- Counts one call. Returns 0 when it is allowed, otherwise the seconds to wait.
create or replace function public.hit_rate_limit(p_key text, p_limit integer, p_window integer) returns integer
language plpgsql
set search_path = ''
as $$
declare
  r public.rate_limits;
begin
  insert into public.rate_limits as l (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window))
  on conflict (key) do update set
    count    = case when l.reset_at <= now() then 1 else l.count + 1 end,
    reset_at = case when l.reset_at <= now() then excluded.reset_at else l.reset_at end
  returning * into r;
  if r.count > p_limit then
    return greatest(1, ceil(extract(epoch from r.reset_at - now()))::integer);
  end if;
  return 0;
end;
$$;

-- Functions can be called by everyone unless told otherwise: only the app's server may call these.
revoke execute on function public.guide_outline(text) from public, anon, authenticated;
revoke execute on function public.count_guide_event(text, text) from public, anon, authenticated;
revoke execute on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.guide_outline(text) to service_role;
grant execute on function public.count_guide_event(text, text) to service_role;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
