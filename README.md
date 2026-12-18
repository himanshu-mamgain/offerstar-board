# Offerstar Board

A dashboard for the jobs [Offerstar](https://github.com/himanshu-mamgain/offerstar) finds, hosted on GitHub Pages with Supabase. Offerstar itself stays CLI-only.

## Setup

1. **Supabase:** run `supabase/schema.sql` in the SQL editor. (Set up with the first version, where each person had their own job list? Run `supabase/migrate-shared-jobs.sql` once instead; it keeps everyone's scores, resumes and marks.)
2. **GitHub sign-in:** enable the GitHub provider under Authentication. Add `https://himanshu-mamgain.github.io/offerstar-board/` to the redirect URLs.
3. **Allow the terminal sign-in:** add `http://127.0.0.1:53682/callback` to the redirect URLs too.
4. **Repo variables:** under Settings → Secrets and variables → Actions → Variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. **Pages:** under Settings → Pages, set the source to **GitHub Actions**, then run the deploy workflow.
6. **Members:** sign in to the dashboard once, then run `supabase/add-member.sql` with your GitHub username. Do the same for each friend.

## Each user

With [Offerstar](https://github.com/himanshu-mamgain/offerstar) and its Claude Code plugin installed, copy the login command the empty dashboard shows and run it once in a terminal. Then run `/offerstar:sync` in Claude Code. After that, `offerstar schedule` sends new jobs here every morning by itself (scan, score, sync); the board opens on **Today**, the jobs found since midnight. `/offerstar:sync` adds tailored resumes for your best matches.

It finds jobs using your own profile, tailors resumes for your top matches and uploads them under your login. No secret key is needed.

## What is shared and what is private

- **Shared with every member:** the jobs themselves (company, title, city, link, description, open or closed). A job any member's Offerstar finds shows up on everyone's board, and each person's next sync pulls it in so their own Offerstar can score it and tailor a resume.
- **Private to you:** your score, matched skills and gaps, tailored resumes, application stage, and your Save and Hide marks. Nobody else can read them, and nothing on the board says who found a job or who applied.

Only members can read or upload anything. A daily job removes jobs nobody has seen for 30 days, unless a member saved or applied to them.

## Develop

```
npm install
npm run dev
```
