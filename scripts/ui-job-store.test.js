import {describe, it, expect} from 'vitest';
import {mkdtemp, readFile, rm, writeFile, mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {HISTORY_LIMIT, openJobStore, trimHistory} from './ui-job-store.mjs';
import {generationEvidence, generationStageFromLog} from './ui-generation.mjs';

describe('durable job history', () => {
  it('retains logs, removes runtime secrets and interrupts active jobs across restarts', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'desk-history-'));
    try {
      const file = path.join(dir, 'jobs.json');
      const store = await openJobStore(file);
      const first = {id: 'one', status: 'failed', log: ['failure detail'], runnerToken: 'secret', input: {content: 'private'}};
      const saving = store.save([first]);
      first.log.push('later mutation');
      await saving;
      expect(JSON.parse(await readFile(file, 'utf8'))[0].log).toEqual(['failure detail']);
      await store.save([first, {id: 'two', status: 'running', log: ['started']}]);
      const restored = await openJobStore(file);
      expect(restored.jobs[0].log).toEqual(['failure detail', 'later mutation']);
      expect(restored.jobs[0]).not.toHaveProperty('runnerToken');
      expect(restored.jobs[0]).not.toHaveProperty('input');
      expect(restored.jobs[1].status).toBe('interrupted');
      expect((await openJobStore(file)).jobs[1].log).toHaveLength(2);
    } finally { await rm(dir, {recursive: true, force: true}); }
  });
  it('keeps only the newest 100 runs when saving, but never drops a running job', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'desk-history-'));
    try {
      const file = path.join(dir, 'jobs.json');
      const store = await openJobStore(file);
      // Newest first, like state.generationJobs; one very old run is still running.
      const jobs = Array.from({length: 150}, (_, i) => ({id: `job-${i}`, status: i === 149 ? 'running' : 'passed', log: []}));
      store.jobs.push(...jobs);
      await store.save(store.jobs);
      const saved = JSON.parse(await readFile(file, 'utf8'));
      expect(saved).toHaveLength(HISTORY_LIMIT);
      expect(saved[0].id).toBe('job-0');
      expect(saved.some(job => job.id === 'job-149')).toBe(true);
      expect(saved.some(job => job.id === 'job-120')).toBe(false);
      expect(store.jobs).toHaveLength(HISTORY_LIMIT);
    } finally { await rm(dir, {recursive: true, force: true}); }
  });
  it('trimHistory leaves short histories alone', () => {
    const jobs = [{id: 'a', status: 'failed'}, {id: 'b', status: 'running'}];
    expect(trimHistory(jobs)).toEqual(jobs);
    expect(trimHistory([{id: 'r', status: 'running'}, {id: 'p', status: 'passed'}], 1).map(j => j.id)).toEqual(['r']);
  });
  it('does not silently erase corrupt history', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'desk-history-'));
    try {
      const file = path.join(dir, 'jobs.json');
      await writeFile(file, '{broken');
      await expect(openJobStore(file)).rejects.toThrow();
      expect(await readFile(file, 'utf8')).toBe('{broken');
    } finally { await rm(dir, {recursive: true, force: true}); }
  });
});

describe('honest pipeline progress', () => {
  it('does not interpret output paths or failure messages as completed render', async () => {
    expect(generationStageFromLog('Chưa tạo MP4. Coder failed; output/video.mp4')).toBeNull();
    expect(generationStageFromLog('[motion-stage:review]')).toBe('review');
    expect(generationStageFromLog('[motion-stage:coder]')).toBeNull();
    const dir = await mkdtemp(path.join(tmpdir(), 'desk-evidence-'));
    try {
      await mkdir(path.join(dir, 'videos/demo'), {recursive: true});
      await writeFile(path.join(dir, 'videos/demo/context.txt'), 'brief');
      const state = await generationEvidence(dir, {slug: 'demo', status: 'failed', stage: 'render', progress: 100, log: []});
      expect(state.completedStages).toEqual(['setup']);
      expect(state.stage).toBe('planner');
      expect(state.progress).toBeLessThan(100);
    } finally { await rm(dir, {recursive: true, force: true}); }
  });
});
