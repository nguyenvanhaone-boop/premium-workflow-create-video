import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';

export function publicJob({child, input, runnerToken, startupTimer, audioFinalize, ...job}) {
  // The n8n resume URL lets anyone resume the paused execution; keep it server-side.
  if (job.approval) {const {resumeUrl, ...approval} = job.approval; return {...job, approval};}
  return job;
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
