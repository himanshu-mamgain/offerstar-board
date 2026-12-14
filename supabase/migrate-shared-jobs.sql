-- Run once, in the Supabase SQL editor, if you set up the board with the first
-- schema.sql (one private job list per person). It moves to shared jobs with
-- private matches, keeping everyone's scores, resumes, stages and marks.
-- It runs in one transaction: if anything fails, nothing changes.
begin;

alter table public.offerstar_jobs rename to offerstar_jobs_v1;
drop policy if exists offerstar_read_own on public.offerstar_jobs_v1;
drop policy if exists offerstar_insert_own on public.offerstar_jobs_v1;
drop policy if exists offerstar_update_own on public.offerstar_jobs_v1;

-- Who may use the board. Each member can see only their own row, so
-- `exists (select 1 from offerstar_members)` is true only for members.
create table if not exists public.offerstar_members (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.offerstar_members enable row level security;
revoke all on public.offerstar_members from anon, authenticated;
grant select on public.offerstar_members to authenticated;
drop policy if exists offerstar_read_own_member on public.offerstar_members;
create policy offerstar_read_own_member on public.offerstar_members
  for select to authenticated using ((select auth.uid()) = user_id);

-- The shared job list: the posting only, nothing about who found it or who applied.
create table if not exists public.offerstar_jobs (
  source text not null,
  source_id text not null,
  company text not null,
  title text not null,
  location text,
  url text,
  description text,
  status text not null default 'open' check (status in ('open', 'closed')),
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null,
  primary key (source, source_id)
);
create index if not exists offerstar_jobs_last_seen on public.offerstar_jobs (last_seen_at);

-- When two members report the same job, keep the earliest first sighting, and take
-- the status and details from whoever saw it most recently.
create or replace function public.offerstar_merge_job() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.first_seen_at := least(old.first_seen_at, new.first_seen_at);
  if new.last_seen_at < old.last_seen_at then
    new.status := old.status;
    new.last_seen_at := old.last_seen_at;
    new.title := old.title;
    new.location := old.location;
    new.url := old.url;
    new.description := coalesce(old.description, new.description);
  end if;
  new.description := coalesce(new.description, old.description);
  return new;
end $$;
drop trigger if exists offerstar_merge_job on public.offerstar_jobs;
create trigger offerstar_merge_job before update on public.offerstar_jobs
  for each row execute function public.offerstar_merge_job();

alter table public.offerstar_jobs enable row level security;
revoke all on public.offerstar_jobs from anon, authenticated;
grant select, insert, update on public.offerstar_jobs to authenticated;

drop policy if exists offerstar_jobs_read on public.offerstar_jobs;
create policy offerstar_jobs_read on public.offerstar_jobs
  for select to authenticated using (exists (select 1 from public.offerstar_members));
drop policy if exists offerstar_jobs_add on public.offerstar_jobs;
create policy offerstar_jobs_add on public.offerstar_jobs
  for insert to authenticated with check (exists (select 1 from public.offerstar_members));
drop policy if exists offerstar_jobs_change on public.offerstar_jobs;
create policy offerstar_jobs_change on public.offerstar_jobs
  for update to authenticated
  using (exists (select 1 from public.offerstar_members))
  with check (exists (select 1 from public.offerstar_members));

-- Each person's own view of a job. Only they can read or change their rows.
create table if not exists public.offerstar_matches (
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null,
  source_id text not null,
  score int,
  gaps jsonb not null default '[]',
  matched jsonb not null default '[]',
  resume_path text,
  stage text,
  -- Set only from the dashboard; the sync never sends these.
  saved boolean not null default false,
  hidden boolean not null default false,
  primary key (user_id, source, source_id),
  foreign key (source, source_id) references public.offerstar_jobs (source, source_id) on delete cascade
);
create index if not exists offerstar_matches_job on public.offerstar_matches (source, source_id);

alter table public.offerstar_matches enable row level security;
revoke all on public.offerstar_matches from anon, authenticated;
grant select, insert, update on public.offerstar_matches to authenticated;

drop policy if exists offerstar_matches_read_own on public.offerstar_matches;
create policy offerstar_matches_read_own on public.offerstar_matches
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists offerstar_matches_add_own on public.offerstar_matches;
create policy offerstar_matches_add_own on public.offerstar_matches
  for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (select 1 from public.offerstar_members));
drop policy if exists offerstar_matches_change_own on public.offerstar_matches;
create policy offerstar_matches_change_own on public.offerstar_matches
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

-- Daily cleanup: drop jobs nobody has seen for 30 days, unless a member saved or
-- applied to it. Their match rows go with them; each person's next sync removes
-- the matching resume files.
create extension if not exists pg_cron;
select cron.schedule(
  'offerstar-cleanup',
  '30 21 * * *', -- 03:00 IST
  $$delete from public.offerstar_jobs j
    where j.last_seen_at < now() - interval '30 days'
      and not exists (
        select 1 from public.offerstar_matches m
        where m.source = j.source and m.source_id = j.source_id
          and (m.saved or (m.stage is not null and m.stage <> 'drafted')))$$
);

-- Copy the postings: one row per job, the most recently seen copy, earliest first sighting.
insert into public.offerstar_jobs (source, source_id, company, title, location, url, status, first_seen_at, last_seen_at)
select distinct on (source, source_id)
  source, source_id, company, title, location, url, status,
  min(first_seen_at) over (partition by source, source_id), last_seen_at
from public.offerstar_jobs_v1
order by source, source_id, last_seen_at desc;

-- Copy each person's own view of each job.
insert into public.offerstar_matches (user_id, source, source_id, score, gaps, matched, resume_path, stage, saved, hidden)
select user_id, source, source_id, score, gaps, matched, resume_path, stage, saved, hidden
from public.offerstar_jobs_v1;

drop table public.offerstar_jobs_v1;
commit;
