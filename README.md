# Offerstar Board

A dashboard for the jobs [Offerstar](https://github.com/himanshu-mamgain/offerstar) finds, hosted on GitHub Pages with Supabase. Offerstar itself stays CLI-only.

## Setup

1. **Supabase:** run `supabase/schema.sql` in the SQL editor.
2. **GitHub sign-in:** enable the GitHub provider under Authentication. Add `https://himanshu-mamgain.github.io/offerstar-board/` to the redirect URLs.
3. **Allow the terminal sign-in:** add `http://127.0.0.1:53682/callback` to the redirect URLs too.
4. **Repo variables:** under Settings → Secrets and variables → Actions → Variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. **Pages:** under Settings → Pages, set the source to **GitHub Actions**, then run the deploy workflow.
6. **Members:** sign in to the dashboard once, then run `supabase/add-member.sql` with your GitHub username. Do the same for each friend.

## Each user

With [Offerstar](https://github.com/himanshu-mamgain/offerstar) and its Claude Code plugin installed, copy the login command the empty dashboard shows and run it once in a terminal. Then run `/offerstar:sync` in Claude Code. After that, `offerstar schedule` sends new jobs here every morning by itself (scan, score, sync); the board opens on **Today**, the jobs found since midnight. `/offerstar:sync` adds tailored resumes for your best matches.

It finds jobs using your own profile, tailors resumes for your top matches and uploads them under your login. No secret key is needed.

Each user can read and write only their own rows and resumes, and only members can upload. A daily job removes entries not seen for 30 days, except saved and applied ones.

## Develop

```
npm install
npm run dev
```
