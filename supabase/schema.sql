-- Run once in the Supabase SQL editor.
create table if not exists public.offerstar_jobs (
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null,
  source_id text not null,
  company text not null,
  title text not null,
  location text,
  url text,
  score int,
  gaps jsonb not null default '[]',
  matched jsonb not null default '[]',
  resume_path text,
  status text not null default 'open',
  stage text,
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null,
  -- Set only from the dashboard; the sync never sends these.
  saved boolean not null default false,
  hidden boolean not null default false,
  primary key (user_id, source, source_id)
);

-- Who may upload. Reading is always limited to your own rows.
create table if not exists public.offerstar_members (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.offerstar_members enable row level security;
revoke all on public.offerstar_members from anon, authenticated;
grant select on public.offerstar_members to authenticated;
drop policy if exists offerstar_read_own_member on public.offerstar_members;
create policy offerstar_read_own_member on public.offerstar_members
  for select to authenticated using ((select auth.uid()) = user_id);

alter table public.offerstar_jobs enable row level security;

revoke all on public.offerstar_jobs from anon, authenticated;
grant select, insert, update on public.offerstar_jobs to authenticated;

drop policy if exists offerstar_read_own on public.offerstar_jobs;
create policy offerstar_read_own on public.offerstar_jobs
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists offerstar_insert_own on public.offerstar_jobs;
create policy offerstar_insert_own on public.offerstar_jobs
  for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (select 1 from public.offerstar_members));

drop policy if exists offerstar_update_own on public.offerstar_jobs;
create policy offerstar_update_own on public.offerstar_jobs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.offerstar_members));

-- Tailored resumes: a private bucket, one folder per user, PDFs up to 1 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('offerstar-resumes', 'offerstar-resumes', false, 1048576, array['application/pdf'])
  on conflict (id) do update set
    public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists offerstar_read_own_resume on storage.objects;
create policy offerstar_read_own_resume on storage.objects
  for select to authenticated
  using (bucket_id = 'offerstar-resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists offerstar_add_own_resume on storage.objects;
create policy offerstar_add_own_resume on storage.objects
  for insert to authenticated
  with check (bucket_id = 'offerstar-resumes' and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.offerstar_members));

drop policy if exists offerstar_replace_own_resume on storage.objects;
create policy offerstar_replace_own_resume on storage.objects
  for update to authenticated
  using (bucket_id = 'offerstar-resumes' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'offerstar-resumes' and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.offerstar_members));

drop policy if exists offerstar_delete_own_resume on storage.objects;
create policy offerstar_delete_own_resume on storage.objects
  for delete to authenticated
  using (bucket_id = 'offerstar-resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Daily cleanup: drop jobs not seen for 30 days, keeping saved and applied ones.
create extension if not exists pg_cron;
select cron.schedule(
  'offerstar-cleanup',
  '30 21 * * *', -- 03:00 IST
  $$delete from public.offerstar_jobs
    where last_seen_at < now() - interval '30 days'
      and not saved
      and (stage is null or stage = 'drafted')$$
);
