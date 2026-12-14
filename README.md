# Offerstar Board

A dashboard for the jobs [Offerstar](https://github.com/himanshu-mamgain/offerstar) finds, hosted on GitHub Pages with Supabase. Offerstar itself stays CLI-only.

## Setup

1. **Supabase:** run `supabase/schema.sql` in the SQL editor.
2. **GitHub sign-in:** enable the GitHub provider under Authentication. Add `https://himanshu-mamgain.github.io/offerstar-board/` to the redirect URLs.
3. **Repo variables:** under Settings → Secrets and variables → Actions → Variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. **Pages:** under Settings → Pages, set the source to **GitHub Actions**, then run the deploy workflow.
5. **Sync:** copy `.env.example` to `.env`, fill it in, then:

```
npm install
npm run sync
```

Run the sync after each Offerstar run. To get a tailored resume for a job, use `/offerstar:apply <jobId>` in Claude Code first. Resumes that pass `offerstar check` are uploaded to a private bucket and appear as a **Resume** button. Keep the secret key on your machine only.

Each signed-in user sees only their own rows. A daily job removes entries not seen for 30 days, except saved and applied ones.

## Develop

```
npm run dev
npm test
```
