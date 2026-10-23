import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {createServer} from 'node:http';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {openJobStore} from './ui-job-store.mjs';
import {json} from './ui-http.mjs';
import {createApi} from './ui-api.mjs';

const templates = [
  {id: 'news/tech-dark', name: 'Tech Dark', aspectRatio: '9:16'},
  {id: 'creative/free-style', name: 'Free Style'},
];

describe('Kinora API (no Vite, no n8n)', () => {
  let dir, server, base, api, state;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'kinora-api-'));
    await mkdir(path.join(dir, 'videos/demo/output'), {recursive: true});
    await writeFile(path.join(dir, 'videos/demo/spec.json'), JSON.stringify({title: 'Demo', fps: 30, totalFrames: 90, scenes: [{}]}));
    await writeFile(path.join(dir, 'videos/demo/output/video.mp4'), Buffer.alloc(16));
    await mkdir(path.join(dir, 'src'), {recursive: true});
    await writeFile(path.join(dir, 'src/Root.tsx'), '');
    await writeFile(path.join(dir, 'src/VideoContent.tsx'), '');
    const generationStore = await openJobStore(path.join(dir, 'jobs.json'));
    let port = 0;
    ({api, state} = createApi({root: dir, templates, validators: {}, generationStore, getPort: () => port, n8nPort: 1, defaultWebhook: 'http://127.0.0.1:1/webhook'}));
    server = createServer(async (req, res) => {
      try { await api(req, res, new URL(req.url, 'http://127.0.0.1')); }
      catch (error) { json(res, error.status || 400, {error: error.message}); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
    base = `http://127.0.0.1:${port}`;
  });
  afterAll(async () => {
    await new Promise(resolve => server.close(resolve));
    await state.persist();
    await rm(dir, {recursive: true, force: true});
  });

  it('reports health with the project root', async () => {
    const data = await (await fetch(`${base}/api/health`)).json();
    expect(data.service).toBe('motion-desk');
    expect(data.root).toBe(dir);
    expect(data.activeJobs).toBe(0);
  });

  it('checks n8n health at N8N_INTERNAL_URL while showing the browser-facing editor URL', async () => {
    const fakeN8n = createServer((req, res) => { res.statusCode = req.url === '/healthz' ? 200 : 404; res.end('{}'); });
    await new Promise(resolve => fakeN8n.listen(0, '127.0.0.1', resolve));
    try {
      const store = await openJobStore(path.join(dir, 'jobs-status.json'));
      const {api: statusApi} = createApi({root: dir, templates, validators: {}, generationStore: store, getPort: () => 0, n8nPort: 5689, n8nInternalUrl: `http://127.0.0.1:${fakeN8n.address().port}/`, defaultWebhook: 'http://n8n:5678/webhook/x'});
      let sent;
      await statusApi({method: 'GET'}, {writeHead() {}, end(body) { sent = JSON.parse(body); }}, new URL('http://x/api/n8n/status'));
      expect(sent.running).toBe(true);
      expect(sent.editorUrl).toBe('http://127.0.0.1:5689');
      await store.save([]);
    } finally { await new Promise(resolve => fakeN8n.close(resolve)); }
  });

  it('lists only templates supported by the n8n pipeline', async () => {
    const data = await (await fetch(`${base}/api/templates`)).json();
    expect(data.templates.map(t => t.id)).toEqual(['news/tech-dark']);
  });

  it('lists projects and serves their finished media', async () => {
    const {projects} = await (await fetch(`${base}/api/projects`)).json();
    expect(projects.map(p => p.slug)).toEqual(['demo']);
    expect(projects[0].previewUrl).toBe('/api/projects/demo/media/output/video.mp4');
    const media = await fetch(`${base}${projects[0].previewUrl}`, {headers: {range: 'bytes=0-3'}});
    expect(media.status).toBe(206);
    expect((await media.arrayBuffer()).byteLength).toBe(4);
  });

  it('rejects path traversal in project slugs', async () => {
    const response = await fetch(`${base}/api/projects/..%2F..%2Fetc`);
    expect(response.status).toBe(400);
  });

  it('validates generation input before calling n8n', async () => {
    const short = await fetch(`${base}/api/generation`, {method: 'POST', body: JSON.stringify({content: 'ngắn'})});
    expect(short.status).toBe(400);
    const unsupported = await fetch(`${base}/api/generation`, {method: 'POST', body: JSON.stringify({content: 'Một chủ đề đủ dài để tạo video ngắn.', templateId: 'creative/free-style'})});
    expect(unsupported.status).toBe(400);
    expect((await unsupported.json()).error).toContain('Template chưa hỗ trợ pipeline n8n');
  });

  it('marks a job failed when the n8n webhook is unreachable', async () => {
    const response = await fetch(`${base}/api/generation`, {method: 'POST', body: JSON.stringify({content: 'Một chủ đề đủ dài để tạo video ngắn.', templateId: 'news/tech-dark'})});
    expect(response.status).toBe(202);
    const {job} = await response.json();
    expect(job.status).toBe('failed');
    expect(job.runnerToken).toBeUndefined();
    const {jobs} = await (await fetch(`${base}/api/generation`)).json();
    expect(jobs[0].id).toBe(job.id);
  });

  it('requires the runner token on pipeline calls', async () => {
    const {jobs} = await (await fetch(`${base}/api/generation`)).json();
    const response = await fetch(`${base}/api/pipeline/${jobs[0].id}/artifact`, {method: 'POST', body: '{}'});
    expect(response.status).toBe(403);
  });

  it('lets n8n store artifacts, request approval and read render state with a valid token', async () => {
    const job = {id: 'job-1', slug: 'demo-run', status: 'running', stage: 'setup', progress: 0, runnerToken: 'tok', startedAt: new Date().toISOString(), log: []};
    state.generationJobs.unshift(job);
    const headers = {'x-runner-token': 'tok', 'content-type': 'application/json'};
    const artifact = await fetch(`${base}/api/pipeline/job-1/artifact`, {method: 'POST', headers, body: JSON.stringify({name: 'plan', data: {scenes: []}})});
    expect(artifact.status).toBe(200);
    expect((await artifact.json()).path).toBe('videos/demo-run/plan.json');
    const approval = await fetch(`${base}/api/pipeline/job-1/approval`, {method: 'POST', headers, body: JSON.stringify({resumeUrl: 'http://127.0.0.1:1/resume', script: {title: 'Tiêu đề'}})});
    expect(approval.status).toBe(200);
    const {job: view} = await (await fetch(`${base}/api/generation/job-1`)).json();
    expect(view.title).toBe('Tiêu đề');
    expect(view.approval.status).toBe('pending');
    expect(view.approval.resumeUrl).toBeUndefined();
    const render = await (await fetch(`${base}/api/pipeline/job-1/render`, {headers})).json();
    expect(render.render.status).toBe('idle');
    const badPart = await fetch(`${base}/api/pipeline/job-1/voice?part=-1`, {headers});
    expect(badPart.status).toBe(400);
    job.status = 'passed';
  });

  it('returns 404 for unknown API paths', async () => {
    expect((await fetch(`${base}/api/nope`)).status).toBe(404);
  });
});
