import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';

export function publicJob({child, input, runnerToken, startupTimer, audioFinalize, ...job}) {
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

export async function openJobStore(file) {
  let saved;
  try { saved = JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; saved = []; }
  if (!Array.isArray(saved)) throw new Error('Invalid job history');
  const jobs = saved.map(publicJob).map(job => job.status === 'running'
    ? {...job, status: 'interrupted', finishedAt: new Date().toISOString(), log: [...(job.log || []), 'Motion Desk restarted; this job was interrupted and has not been resumed.']}
    : job);
  let pending = Promise.resolve();
  const save = (items) => {
    // Drop the oldest finished runs in place so memory and the file stay bounded.
    const kept = trimHistory(items);
    if (kept.length < items.length) items.splice(0, items.length, ...kept);
    // Serialize immediately, then replace atomically so a crash cannot truncate history.
    const snapshot = JSON.stringify(items.map(publicJob), null, 2);
    pending = pending.catch(() => {}).then(async () => {
      await mkdir(path.dirname(file), {recursive: true});
      await writeFile(file + '.tmp', snapshot, {mode: 0o600});
      await rename(file + '.tmp', file);
    });
    return pending;
  };
  await save(jobs);
  return {jobs, save};
}
