-- Run after the person has signed in to the dashboard once.
-- Replace the GitHub username(s).
insert into public.offerstar_members (user_id)
select user_id from auth.identities
where provider = 'github' and identity_data->>'user_name' = any (array['himanshu-mamgain'])
on conflict do nothing
returning user_id;
