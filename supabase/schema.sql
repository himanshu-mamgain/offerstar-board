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

alter table public.offerstar_jobs enable row level security;

revoke all on public.offerstar_jobs from anon, authenticated;
grant select on public.offerstar_jobs to authenticated;
grant update (saved, hidden) on public.offerstar_jobs to authenticated;
grant all on public.offerstar_jobs to service_role;

drop policy if exists offerstar_read_own on public.offerstar_jobs;
create policy offerstar_read_own on public.offerstar_jobs
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists offerstar_update_own on public.offerstar_jobs;
create policy offerstar_update_own on public.offerstar_jobs
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Tailored resumes: a private bucket, one folder per user.
insert into storage.buckets (id, name, public)
  values ('offerstar-resumes', 'offerstar-resumes', false)
  on conflict (id) do nothing;

drop policy if exists offerstar_read_own_resume on storage.objects;
create policy offerstar_read_own_resume on storage.objects
  for select to authenticated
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
