-- NaijaHomes — Supabase schema
-- Run this once in your Supabase project: SQL Editor → New query → paste → Run.
-- It creates the `houses` table the website reads and writes.

create table if not exists public.houses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  status text default 'pending' check (status in ('pending', 'approved', 'rejected', 'sold')),
  title text,
  price numeric,
  city text,
  state text,
  area text,
  beds int,
  baths int,
  toilets int,
  land_sqm numeric,
  house_type text,
  doc_c_of_o boolean default false,
  doc_deed boolean default false,
  doc_survey boolean default false,
  doc_building_plan boolean default false,
  features text,
  description text,
  photos text[] default '{}',
  seller_name text,
  seller_phone text
);

-- Table privileges for the website's public (anon) key and for
-- signed-in users. RLS policies below still control WHICH rows.
grant select, insert on public.houses to anon;
grant select, insert on public.houses to authenticated;

-- Turn on Row Level Security (RLS). Without policies, the public
-- (anon) key used by the website cannot read or write anything.
alter table public.houses enable row level security;

-- Policy 1: Anyone can VIEW houses that have been approved.
-- Pending, rejected and sold houses stay hidden from the public site.
drop policy if exists "Public can view approved houses" on public.houses;
create policy "Public can view approved houses"
  on public.houses
  for select
  using (status = 'approved');

-- Policy 2: Anyone can SUBMIT a new house, but only as 'pending'.
-- A submission can never go public by itself — it must be approved first.
drop policy if exists "Public can submit pending houses" on public.houses;
create policy "Public can submit pending houses"
  on public.houses
  for insert
  with check (status = 'pending');

-- ADMIN NOTE (please read):
-- There is deliberately NO public policy for update or delete.
-- Approving, rejecting, marking sold and deleting are admin jobs.
-- For now, do them in the Supabase dashboard (Table Editor → houses →
-- change the `status` column), or with the secret service_role key in a
-- private tool — NEVER put the service_role key in config.js or on the
-- website, because anyone could copy it and control the whole database.
-- Real admin login can be added later with Supabase Auth, plus policies
-- that only allow signed-in admins to update/delete.
