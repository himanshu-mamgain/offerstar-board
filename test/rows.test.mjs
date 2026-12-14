import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { readRows } from '../scripts/rows.mjs';

test('sends recent and applied jobs with the latest score', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE jobs (id INTEGER PRIMARY KEY, source, source_id, company_name, title, location, url, status, first_seen_at, last_seen_at);
    CREATE TABLE applications (job_id, stage, folder, check_ok);
    CREATE TABLE scores (id INTEGER PRIMARY KEY, job_id, total, gaps, scored_at, parts);
    INSERT INTO jobs VALUES (1,'x','1','A','New',NULL,'javascript:alert(1)','open','2026-12-10T00:00:00Z','2026-12-13T00:00:00Z');
    INSERT INTO jobs VALUES (2,'x','2','B','Stale',NULL,NULL,'closed','2026-09-01T00:00:00Z','2026-09-02T00:00:00Z');
    INSERT INTO jobs VALUES (3,'x','3','C','Applied',NULL,'https://c.example','closed','2026-09-01T00:00:00Z','2026-09-02T00:00:00Z');
    INSERT INTO applications VALUES (3,'applied','/tmp/c',1);
    INSERT INTO scores VALUES (1,1,40,'[]','2026-12-10','{}'), (2,1,72,'["java"]','2026-12-12','{"matched":["react"]}');
  `);
  const rows = readRows(db, 'u', Date.parse('2026-12-14T00:00:00Z'));
  assert.deepEqual(rows.map((r) => r.title).sort(), ['Applied', 'New']);
  const fresh = rows.find((r) => r.title === 'New');
  assert.equal(fresh.score, 72);
  assert.deepEqual(fresh.gaps, ['java']);
  assert.equal(fresh.url, null);
  assert.deepEqual(fresh.matched, ['react']);
  assert.equal(fresh.resume_path, null);
  assert.match(rows.find((r) => r.title === 'Applied').resume_path, /^u\/[0-9a-f]{24}\.pdf$/);
});
