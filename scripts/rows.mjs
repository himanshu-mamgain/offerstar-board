// Reads Offerstar's SQLite database and shapes rows for Supabase.
export const KEEP_DAYS = 30;

const QUERY = `
  SELECT j.source, j.source_id, j.company_name AS company, j.title, j.location, j.url,
         j.status, j.first_seen_at, j.last_seen_at, a.stage, a.folder, a.check_ok, s.total AS score, s.gaps, s.parts
  FROM jobs j
  LEFT JOIN applications a ON a.job_id = j.id
  LEFT JOIN scores s ON s.id =
    (SELECT id FROM scores WHERE job_id = j.id ORDER BY scored_at DESC, id DESC LIMIT 1)
  WHERE j.last_seen_at >= ? OR (a.stage IS NOT NULL AND a.stage <> 'drafted')`;

import { createHash } from 'node:crypto';
import { join } from 'node:path';

// Posting URLs come from outside, so only web links are passed on.
const webUrl = (url) => (/^https?:\/\//i.test(url ?? '') ? url : null);

export function readRows(db, userId, now = Date.now()) {
  const since = new Date(now - KEEP_DAYS * 86_400_000).toISOString();
  return db.prepare(QUERY).all(since).map(({ folder, check_ok, parts, ...r }) => ({
    ...r,
    matched: JSON.parse(parts ?? '{}').matched ?? [],
    // Only resumes that passed `offerstar check`. resume_file stays local.
    resume_file: folder && check_ok ? join(folder, 'resume.pdf') : null,
    resume_path: folder && check_ok ? `${userId}/${createHash('sha256').update(`${r.source}:${r.source_id}`).digest('hex').slice(0, 24)}.pdf` : null,
    user_id: userId,
    url: webUrl(r.url),
    score: r.score === null ? null : Math.round(r.score),
    gaps: JSON.parse(r.gaps ?? '[]'),
  }));
}
