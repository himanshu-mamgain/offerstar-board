// Uploads jobs from the local Offerstar database. Run after `offerstar plan`.
import { createClient } from '@supabase/supabase-js';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { readRows } from './rows.mjs';

const need = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set in .env`);
  return value;
};

const supabase = createClient(need('VITE_SUPABASE_URL'), need('SUPABASE_SECRET_KEY'), {
  auth: { persistSession: false },
});
const home = process.env.OFFERSTAR_HOME || join(homedir(), '.offerstar');
const db = new DatabaseSync(join(home, 'offerstar.db'), { readOnly: true });
const userId = need('BOARD_USER_ID');
const found = readRows(db, userId);
db.close();

const bucket = supabase.storage.from('offerstar-resumes');
const rows = [];
let resumes = 0;
for (const { resume_file, ...row } of found) {
  if (resume_file && existsSync(resume_file)) {
    const { error } = await bucket.upload(row.resume_path, await readFile(resume_file), { contentType: 'application/pdf', upsert: true });
    if (error) throw new Error(error.message);
    resumes++;
  } else {
    row.resume_path = null;
  }
  rows.push(row);
}

for (let i = 0; i < rows.length; i += 500) {
  const { error } = await supabase
    .from('offerstar_jobs')
    .upsert(rows.slice(i, i + 500), { onConflict: 'user_id,source,source_id' });
  if (error) throw new Error(error.message);
}
// Remove resumes whose job was cleaned up or redrafted.
const used = new Set();
for (let from = 0; ; from += 1000) {
  const { data, error } = await supabase.from('offerstar_jobs').select('resume_path')
    .eq('user_id', userId).not('resume_path', 'is', null).order('source').order('source_id').range(from, from + 999);
  if (error) throw new Error(error.message);
  data.forEach((r) => used.add(r.resume_path));
  if (data.length < 1000) break;
}
const unused = [];
for (let offset = 0; ; offset += 1000) {
  const { data, error } = await bucket.list(userId, { limit: 1000, offset });
  if (error) throw new Error(error.message);
  unused.push(...data.map((file) => `${userId}/${file.name}`).filter((path) => !used.has(path)));
  if (data.length < 1000) break;
}
if (unused.length) {
  const { error } = await bucket.remove(unused);
  if (error) throw new Error(error.message);
}
console.log(`Synced ${rows.length} jobs and ${resumes} tailored resumes`);
