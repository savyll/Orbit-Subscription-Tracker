-- ============================================================
-- schema.sql  →  the DATABASE setup (runs on Supabase, not in the browser)
-- ============================================================
-- SQL = the language databases understand. You already know it from DBMS:
--   CREATE TABLE  → make a table
--   GRANT         → give someone permission
--   POLICY        → a rule that decides which ROWS someone may see/change
--
-- Orbit has no login. Instead, every browser makes a random secret ID
-- (the "device id", see db.js) and sends it with every request in a
-- header called "x-device-id". The rules below only allow a browser to
-- see and change rows that have ITS OWN device id.
-- ============================================================


-- ---------- 1. THE TABLE ----------
-- One row = one subscription.
create table public.subscriptions (
  id         bigint generated always as identity primary key,  -- 1, 2, 3... made by the database
  device_id  text not null,                                    -- which browser owns this row
  name       text not null,                                    -- e.g. "Netflix"
  cost       numeric(10, 2) not null check (cost >= 0),        -- price, never negative
  cycle      text not null check (cycle in ('weekly', 'monthly', 'yearly')),
  next_date  date not null,                                    -- next billing date
  category   text not null,                                    -- e.g. "Entertainment"
  active     boolean not null default true,                    -- false = paused
  created_at timestamptz not null default now()                -- when it was added
);

-- An index makes "find all rows of this device" fast (like the index of a book)
create index subscriptions_device_id_idx on public.subscriptions (device_id);


-- ---------- 2. ROW LEVEL SECURITY (RLS) ----------
-- Turn on the lock: now NOBODY can read or change rows unless a policy allows it.
alter table public.subscriptions enable row level security;

-- Small helper: reads the "x-device-id" header that the browser sent.
create function public.request_device_id()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    current_setting('request.headers', true)::json ->> 'x-device-id',
    ''
  );
$$;

-- The 4 rules (one for each action). Each says:
-- "you may only touch rows whose device_id equals the id you sent".
create policy "Read own subscriptions"
  on public.subscriptions for select
  to anon
  using (device_id = public.request_device_id());

create policy "Add own subscriptions"
  on public.subscriptions for insert
  to anon
  with check (device_id = public.request_device_id());

create policy "Edit own subscriptions"
  on public.subscriptions for update
  to anon
  using (device_id = public.request_device_id())
  with check (device_id = public.request_device_id());

create policy "Delete own subscriptions"
  on public.subscriptions for delete
  to anon
  using (device_id = public.request_device_id());


-- ---------- 3. PERMISSIONS ----------
-- "anon" = visitors of the website (anyone without a login).
-- Allow them to use this table (the policies above still limit WHICH rows).
grant select, insert, update, delete on public.subscriptions to anon;
grant execute on function public.request_device_id() to anon;
