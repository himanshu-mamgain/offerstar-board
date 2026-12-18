import type { Session } from '@supabase/supabase-js';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

// A shared posting (every member sees it) joined with the signed-in person's own
// match row, which only they can read: score, gaps, resume, stage and marks.
type Match = {
  score: number | null;
  gaps: string[];
  matched: string[];
  resume_path: string | null;
  stage: string | null;
  saved: boolean;
  hidden: boolean;
};
type SharedJob = {
  source: string;
  source_id: string;
  company: string;
  title: string;
  location: string | null;
  url: string | null;
  status: string;
  first_seen_at: string;
  offerstar_matches: Match[];
};
type Job = {
  /** false when the job came from another member and this person's Offerstar hasn't scored it yet */
  mine: boolean;
  source: string;
  source_id: string;
  company: string;
  title: string;
  location: string | null;
  url: string | null;
  score: number | null;
  gaps: string[];
  matched: string[];
  resume_path: string | null;
  status: string;
  stage: string | null;
  first_seen_at: string;
  saved: boolean;
  hidden: boolean;
};

const VIEWS = ['Today', 'New', 'Saved', 'Applications', 'Hidden'] as const;
type View = (typeof VIEWS)[number];

const applied = (j: Job) => j.stage !== null && j.stage !== 'drafted';
// Found since midnight on this device: what the morning's daily run brought in.
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

const inView: Record<View, (j: Job) => boolean> = {
  Today: (j) => !j.hidden && j.status === 'open' && !applied(j) && isToday(j.first_seen_at),
  New: (j) => !j.hidden && j.status === 'open' && !applied(j),
  Saved: (j) => j.saved && !j.hidden,
  Applications: applied,
  Hidden: (j) => j.hidden,
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase) {
    return (
      <main>
        <h1>Offerstar Board</h1>
        <p>Supabase is not configured. Add the two VITE_ variables and rebuild (see the README).</p>
      </main>
    );
  }
  if (!ready) return <main>Loading…</main>;
  if (!session) {
    return (
      <main>
        <h1>Offerstar Board</h1>
        <p>Your daily job matches.</p>
        <button
          className="primary"
          onClick={() =>
            supabase!.auth.signInWithOAuth({
              provider: 'github',
              options: { redirectTo: location.origin + location.pathname },
            })
          }
        >
          Sign in with GitHub
        </button>
      </main>
    );
  }
  return <Board key={session.user.id} userId={session.user.id} />;
}

const NO_MATCH: Match = { score: null, gaps: [], matched: [], resume_path: null, stage: null, saved: false, hidden: false };

function Board({ userId }: { userId: string }) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('Today');
  const [query, setQuery] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  useEffect(() => {
    (async () => {
      const all: Job[] = [];
      // PostgREST returns at most 1000 rows per request.
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase!
          .from('offerstar_jobs')
          .select(
            'source, source_id, company, title, location, url, status, first_seen_at, offerstar_matches(score, gaps, matched, resume_path, stage, saved, hidden)',
          )
          .order('first_seen_at', { ascending: false })
          .order('source')
          .order('source_id')
          .range(from, from + 999);
        if (error) return setError(error.message);
        for (const { offerstar_matches: [match], ...job } of data as SharedJob[])
          all.push({ ...job, ...NO_MATCH, ...match, mine: !!match });
        if (data.length < 1000) break;
      }
      setJobs(all);
    })();
  }, []);

  async function mark(job: Job, patch: Partial<Pick<Job, 'saved' | 'hidden'>>) {
    // A shared job may have no match row for this person yet, so insert or update it.
    const { error } = await supabase!
      .from('offerstar_matches')
      .upsert({ user_id: userId, source: job.source, source_id: job.source_id, ...patch }, { onConflict: 'user_id,source,source_id' });
    if (error) return setError(error.message);
    setError('');
    setJobs((list) => list!.map((j) => (j.source === job.source && j.source_id === job.source_id ? { ...j, ...patch, mine: true } : j)));
  }

  async function download(job: Job) {
    const name = `${job.company}-resume.pdf`.replace(/[^\w.-]+/g, '-');
    const { data, error } = await supabase!.storage.from('offerstar-resumes').createSignedUrl(job.resume_path!, 60, { download: name });
    if (error) return setError(error.message);
    setError('');
    location.assign(data.signedUrl);
  }

  const days = useMemo(() => {
    const q = query.trim().toLowerCase();
    const shown = (jobs ?? []).filter(
      (j) => inView[view](j) && (!onlyMine || j.score !== null) && `${j.title} ${j.company} ${j.location ?? ''}`.toLowerCase().includes(q),
    );
    const groups = new Map<string, Job[]>();
    for (const j of shown) groups.set(day(j.first_seen_at), [...(groups.get(day(j.first_seen_at)) ?? []), j]);
    for (const list of groups.values()) list.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    return [...groups];
  }, [jobs, view, query, onlyMine]);

  return (
    <main>
      <header>
        <h1>Offerstar Board</h1>
        <button onClick={() => supabase!.auth.signOut()}>Sign out</button>
      </header>
      <nav>
        {VIEWS.map((v) => (
          <button key={v} aria-pressed={v === view} onClick={() => setView(v)}>
            {v} {jobs ? jobs.filter(inView[v]).length : ''}
          </button>
        ))}
      </nav>
      <input
        type="search"
        aria-label="Search jobs"
        placeholder="Search title, company or city"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <label className="toggle">
        <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only jobs scored for me
      </label>
      {error && <p role="alert">{error}</p>}
      {!jobs && !error && <p>Loading…</p>}
      {jobs?.length === 0 && (
        <p>
          No jobs yet. With Offerstar installed, run{' '}
          <code>
            offerstar board login {import.meta.env.VITE_SUPABASE_URL} {import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}
          </code>{' '}
          once, then <code>/offerstar:sync</code> in Claude Code. The board owner must add you as a member before you can upload.
        </p>
      )}
      {!!jobs?.length && days.length === 0 && (
        <p>
          {view === 'Today'
            ? "No new jobs yet today. Offerstar's daily run (offerstar schedule) scans every morning and sends them here; see New for earlier days."
            : 'Nothing here.'}
        </p>
      )}
      {days.map(([label, list]) => (
        <section key={label}>
          <h2>
            {label} · {list.length}
          </h2>
          {list.map((j) => (
            <article key={`${j.source}:${j.source_id}`}>
              <strong className="score">{j.score ?? '–'}</strong>
              <div>
                <h3>{j.url ? <a href={j.url} target="_blank" rel="noreferrer">{j.title}</a> : j.title}</h3>
                <p>
                  {[j.company, j.location, applied(j) ? j.stage : null, j.status === 'closed' ? 'closed' : null]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {j.score === null && (
                  <p className="gaps">Not scored for you yet. Run /offerstar:sync to score it against your profile.</p>
                )}
                {j.matched.length > 0 && <p className="gaps">Matches: {j.matched.join(', ')}</p>}
                {j.gaps.length > 0 && <p className="gaps">Missing: {j.gaps.join(', ')}</p>}
              </div>
              <div className="actions">
                {j.resume_path && <button className="primary" onClick={() => download(j)}>Resume</button>}
                <button onClick={() => mark(j, { saved: !j.saved })}>{j.saved ? 'Unsave' : 'Save'}</button>
                <button onClick={() => mark(j, { hidden: !j.hidden })}>{j.hidden ? 'Restore' : 'Hide'}</button>
              </div>
            </article>
          ))}
        </section>
      ))}
    </main>
  );
}
