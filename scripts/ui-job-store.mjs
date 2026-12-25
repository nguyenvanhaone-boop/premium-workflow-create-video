import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {ensureSchema, openDatabase, transaction} from './ui-db.mjs';

export function publicJob({child, input, runnerToken, startupTimer, audioFinalize, documents, ...job}) {
  // The n8n resume URL lets anyone resume the paused execution; keep it server-side.
  if (job.approval) {const {resumeUrl, ...approval} = job.approval; return {...job, approval};}
  return job;
}

/** How many runs the history keeps; running jobs are always kept on top of this. */
export const HISTORY_LIMIT = 100;

/**
 * Keeps every running job plus the newest finished ones, up to `limit` jobs in
 * total. Jobs are stored newest first, so order is preserved.
 */
export function trimHistory(items, limit = HISTORY_LIMIT) {
  let room = Math.max(0, limit - items.filter(job => job.status === 'running').length);
  return items.filter(job => job.status === 'running' || room-- > 0);
}

/** A job still marked running when the server starts was cut off by the restart. */
const interrupt = (job) => job.status === 'running'
  ? {...job, status: 'interrupted', finishedAt: new Date().toISOString(), log: [...(job.log || []), 'Motion Desk restarted; this job was interrupted and has not been resumed.']}
  : job;

/** The JSON history file, [] when it does not exist yet. A corrupt file throws instead of being overwritten. */
async function readJobsFile(file) {
  let saved;
  try { saved = JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; saved = []; }
  if (!Array.isArray(saved)) throw new Error('Invalid job history');
  return saved;
}

function fileBackend(file) {
  return {
    // Serialize immediately so later mutations of the live jobs are not written.
    snapshot: (items) => JSON.stringify(items, null, 2),
    async write(snapshot) {
      // Replace atomically so a crash cannot truncate history.
      await mkdir(path.dirname(file), {recursive: true});
      await writeFile(file + '.tmp', snapshot, {mode: 0o600});
      await rename(file + '.tmp', file);
    },
  };
}

const timestamp = (value) => { const date = new Date(value); return value && !Number.isNaN(date.getTime()) ? date.toISOString() : null; };
// Postgres jsonb rejects NUL characters, which a child process log can contain.
const serialize = (job) => JSON.stringify(job, (key, value) => typeof value === 'string' ? value.replaceAll('\0', '') : value);
const newestFirst = (a, b) => String(b.startedAt || '').localeCompare(String(a.startedAt || ''));
const MIGRATED = 'generation_jobs_imported_at';

const UPSERT_JOB = `INSERT INTO generation_jobs (id, status, slug, title, created_by, started_at, finished_at, data, updated_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, now())
  ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, slug = EXCLUDED.slug, title = EXCLUDED.title, created_by = EXCLUDED.created_by,
    started_at = EXCLUDED.started_at, finished_at = EXCLUDED.finished_at, data = EXCLUDED.data, updated_at = now()`;

/** Jobs in Postgres, newest first. On the very first start the JSON history is copied in (and left in place as a backup). */
async function loadJobsFromDb(db, file) {
  await ensureSchema(db);
  const {rows} = await db.query('SELECT data FROM generation_jobs');
  if (rows.length) return {jobs: rows.map(({data}) => data).sort(newestFirst), fresh: false};
  const {rows: marker} = await db.query('SELECT value FROM app_settings WHERE key = $1', [MIGRATED]);
  if (marker.length) return {jobs: [], fresh: false};
  const jobs = await readJobsFile(file).catch((error) => { throw new Error(`Không đọc được ${file} để chuyển lịch sử sang Postgres: ${error.message}`); });
  return {jobs, fresh: true};
}

function dbBackend(db, saved) {
  return {
    snapshot: (items) => items.map((job) => ({id: String(job.id), status: String(job.status || 'unknown'), slug: job.slug ?? null, title: job.title ?? null,
      createdBy: job.createdBy ?? null, startedAt: timestamp(job.startedAt), finishedAt: timestamp(job.finishedAt), json: serialize(job)})),
    // Only rows that changed since the last write are sent; runs dropped by trimHistory are deleted.
    async write(rows) {
      const ids = new Set(rows.map((row) => row.id));
      const changed = rows.filter((row) => saved.get(row.id) !== row.json);
      const removed = [...saved.keys()].filter((id) => !ids.has(id));
      if (!changed.length && !removed.length) return;
      await transaction(db, async (client) => {
        for (const row of changed) await client.query(UPSERT_JOB, [row.id, row.status, row.slug, row.title, row.createdBy, row.startedAt, row.finishedAt, row.json]);
        for (const id of removed) await client.query('DELETE FROM generation_jobs WHERE id = $1', [id]);
      });
      for (const row of changed) saved.set(row.id, row.json);
      for (const id of removed) saved.delete(id);
    },
  };
}

/**
 * Generation history: Postgres when DATABASE_URL is set (or `options.db` is
 * given), otherwise the JSON file. Returns the live `jobs` array and `save(items)`.
 */
export async function openJobStore(file, options = {}) {
  const db = 'db' in options ? options.db : await openDatabase();
  let loaded = {jobs: [], fresh: false};
  let backend;
  if (db) {
    const saved = new Map();
    loaded = await loadJobsFromDb(db, file);
    // What is already in the table, so the first save only writes what changed.
    for (const job of loaded.fresh ? [] : loaded.jobs) saved.set(String(job.id), serialize(publicJob(job)));
    backend = dbBackend(db, saved);
  } else {
    loaded.jobs = await readJobsFile(file);
    backend = fileBackend(file);
  }
  const jobs = loaded.jobs.map(publicJob).map(interrupt);
  let pending = Promise.resolve();
  const save = (items) => {
    // Drop the oldest finished runs in place so memory and storage stay bounded.
    const kept = trimHistory(items);
    if (kept.length < items.length) items.splice(0, items.length, ...kept);
    const snapshot = backend.snapshot(items.map(publicJob));
    pending = pending.catch(() => {}).then(() => backend.write(snapshot));
    return pending;
  };
  await save(jobs);
  if (loaded.fresh) await markImported(db, file, jobs.length);
  return {jobs, save};
}

async function markImported(db, file, count) {
  const {rowCount} = await db.query('INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING', [MIGRATED, new Date().toISOString()]);
  if (rowCount && count) console.log(`Đã chuyển ${count} lượt chạy từ ${file} sang Postgres (file JSON được giữ lại làm bản sao lưu).`);
}
