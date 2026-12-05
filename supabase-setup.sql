-- ============================================================================
-- Shri Anjaneya Woodworks — Supabase Database & Storage Setup
-- Run this entire script once inside Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Table for owner-uploaded woodwork showcase items
create table if not exists public.uploaded_works (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,
  category text not null,
  wood text not null,
  timeline text,
  dimensions text,
  finish text,
  description text,
  images jsonb not null default '[]'::jsonb
);

alter table public.uploaded_works enable row level security;

drop policy if exists "Public can view uploaded works" on public.uploaded_works;
create policy "Public can view uploaded works"
  on public.uploaded_works
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Authenticated owner can insert works" on public.uploaded_works;
create policy "Authenticated owner can insert works"
  on public.uploaded_works
  for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated owner can update works" on public.uploaded_works;
create policy "Authenticated owner can update works"
  on public.uploaded_works
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated owner can delete works" on public.uploaded_works;
create policy "Authenticated owner can delete works"
  on public.uploaded_works
  for delete
  to authenticated
  using (true);

-- 2. Table for customer quote requests
create table if not exists public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  email text not null,
  phone text not null,
  project_type text not null,
  wood_species text,
  budget text,
  notes text,
  inspiration_urls jsonb not null default '[]'::jsonb
);

alter table public.quote_requests enable row level security;

drop policy if exists "Anyone can submit a quote request" on public.quote_requests;
create policy "Anyone can submit a quote request"
  on public.quote_requests
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Authenticated owner can read quote requests" on public.quote_requests;
create policy "Authenticated owner can read quote requests"
  on public.quote_requests
  for select
  to authenticated
  using (true);

drop policy if exists "Authenticated owner can delete quote requests" on public.quote_requests;
create policy "Authenticated owner can delete quote requests"
  on public.quote_requests
  for delete
  to authenticated
  using (true);

-- 3. Public storage bucket for uploaded work photos & quote inspiration files
insert into storage.buckets (id, name, public)
values ('woodworks-media', 'woodworks-media', true)
on conflict (id) do nothing;

drop policy if exists "Public can view woodworks media" on storage.objects;
create policy "Public can view woodworks media"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'woodworks-media');

drop policy if exists "Customers can upload quote inspiration files" on storage.objects;
create policy "Customers can upload quote inspiration files"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'woodworks-media'
    and (storage.foldername(name))[1] = 'quotes'
  );

drop policy if exists "Owner can upload work photos" on storage.objects;
create policy "Owner can upload work photos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'woodworks-media'
    and (storage.foldername(name))[1] in ('works', 'quotes')
  );

drop policy if exists "Owner can delete woodworks media" on storage.objects;
create policy "Owner can delete woodworks media"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'woodworks-media');
