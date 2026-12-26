import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {createServer} from 'node:http';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {openJobStore} from './ui-job-store.mjs';
import {json} from './ui-http.mjs';
import {createApi} from './ui-api.mjs';

// The route adapter is tested separately with a mocked provider; this file
// verifies that the API handler exposes the endpoint without changing routes.

const templates = [
  {id: 'news/tech-dark', name: 'Tech Dark', aspectRatio: '9:16'},
  {id: 'creative/free-style', name: 'Free Style'},
];

describe('Kinora API (no Vite, no n8n)', () => {
  let dir, server, base, api, state, n8n;
  const webhookCalls = [];
  const webhookHeaders = [];
  const webhookSecret = 'test-webhook-secret';
  let failNextWebhook = false;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'kinora-api-'));
    await mkdir(path.join(dir, 'videos/demo/output'), {recursive: true});
    await writeFile(path.join(dir, 'videos/demo/spec.json'), JSON.stringify({title: 'Demo', fps: 30, totalFrames: 90, scenes: [{}]}));
    await writeFile(path.join(dir, 'videos/demo/output/video.mp4'), Buffer.alloc(16));
    await mkdir(path.join(dir, 'src'), {recursive: true});
    await writeFile(path.join(dir, 'src/Root.tsx'), '');
    await writeFile(path.join(dir, 'src/VideoContent.tsx'), '');
    n8n = createServer(async (req, res) => {
      let raw = ''; for await (const chunk of req) raw += chunk;
      webhookCalls.push(JSON.parse(raw));
      webhookHeaders.push(req.headers);
      if (failNextWebhook) { failNextWebhook = false; res.writeHead(500); res.end('n8n từ chối'); return; }
      res.end('{}');
    });
    await new Promise(resolve => n8n.listen(0, '127.0.0.1', resolve));
    const generationStore = await openJobStore(path.join(dir, 'jobs.json'));
    let port = 0;
    ({api, state} = createApi({root: dir, templates, validators: {}, generationStore, getPort: () => port, n8nPort: 1, defaultWebhook: `http://127.0.0.1:${n8n.address().port}/webhook`, webhookSecret}));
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
    await new Promise(resolve => n8n.close(resolve));
    await state.persist(true);
    await rm(dir, {recursive: true, force: true});
  });

  it('reads a finished run from disk once, then serves its saved stages without touching the disk', async () => {
    const finished = {id: 'done-cache', slug: 'done-cache', status: 'failed', stage: 'setup', progress: 0, startedAt: '2000-01-01T00:00:00.000Z', log: []};
    const running = {id: 'live-cache', slug: 'live-cache', status: 'running', stage: 'setup', progress: 0, startedAt: '2000-01-01T00:00:00.000Z', log: []};
    state.generationJobs.push(finished, running);
    try {
      const poll = async () => (await (await fetch(`${base}/api/generation`)).json()).jobs;
      await poll();
      expect(finished.completedStages).toEqual([]);
      // Artifacts appear on disk after the run ended: a finished run must not be re-read.
      for (const slug of ['done-cache', 'live-cache']) {
        await mkdir(path.join(dir, 'videos', slug), {recursive: true});
        await writeFile(path.join(dir, 'videos', slug, 'context.txt'), 'brief');
      }
      const jobs = await poll();
      expect(jobs.find(j => j.id === 'done-cache').completedStages).toEqual([]);
      expect(jobs.find(j => j.id === 'live-cache').completedStages).toEqual(['setup']);
      // When a running job ends, it is read once more for its final state.
      running.status = 'failed';
      expect((await poll()).find(j => j.id === 'live-cache').completedStages).toEqual(['setup']);
      expect(running.evidenceStatus).toBe('failed');
    } finally {
      state.generationJobs.splice(state.generationJobs.indexOf(finished), 1);
      state.generationJobs.splice(state.generationJobs.indexOf(running), 1);
    }
  });

  it('batches history writes but writes right away when asked', async () => {
    const file = path.join(dir, 'jobs.json');
    await state.persist(true);
    const job = {id: 'batched-1', slug: 'batched', status: 'failed', startedAt: '2000-01-01T00:00:00.000Z', log: []};
    state.generationJobs.push(job);
    try {
      state.persist(); state.persist(); state.persist();
      expect(JSON.parse(await readFile(file, 'utf8')).some(j => j.id === 'batched-1')).toBe(false);
      await new Promise(resolve => setTimeout(resolve, 700));
      expect(JSON.parse(await readFile(file, 'utf8')).some(j => j.id === 'batched-1')).toBe(true);
    } finally {
      state.generationJobs.splice(state.generationJobs.indexOf(job), 1);
      await state.persist(true);
    }
  });

  it('reports health with the project root', async () => {
    const data = await (await fetch(`${base}/api/health`)).json();
    expect(data.service).toBe('motion-desk');
    expect(data.root).toBe(dir);
    expect(data.activeJobs).toBe(0);
  });

  it('exposes POST /api/transcribe and returns the provider response', async () => {
    const previous = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = '';
    const upload = new FormData();
    upload.append('audio', new Blob(['voice'], {type: 'audio/webm'}), 'brief.webm');
    const request = new Request('http://localhost/api/transcribe', {method: 'POST', body: upload});
    const raw = Buffer.from(await request.arrayBuffer());
    try {
      const response = await fetch(`${base}/api/transcribe`, {method: 'POST', headers: {'content-type': request.headers.get('content-type')}, body: raw});
      expect(response.status).toBe(503);
      expect((await response.json()).error).toContain('GROQ_API_KEY');
    } finally {
      if (previous === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previous;
    }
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
    const response = await fetch(`${base}/api/generation`, {method: 'POST', body: JSON.stringify({content: 'Một chủ đề đủ dài để tạo video ngắn.', templateId: 'news/tech-dark', n8nWebhook: 'http://127.0.0.1:1/webhook'})});
    expect(response.status).toBe(202);
    const {job} = await response.json();
    expect(job.status).toBe('failed');
    expect(job.runnerToken).toBeUndefined();
    const {jobs} = await (await fetch(`${base}/api/generation`)).json();
    expect(jobs[0].id).toBe(job.id);
  });

  it('sends the shared secret in the n8n webhook header', async () => {
    for (const job of state.generationJobs) if (job.status === 'running') job.status = 'failed';
    const response = await fetch(`${base}/api/generation`, {method: 'POST', body: JSON.stringify({content: 'Một chủ đề đủ dài để tạo video ngắn.', templateId: 'news/tech-dark'})});
    expect(response.status).toBe(202);
    const {job} = await response.json();
    expect(webhookHeaders.at(-1)['x-kinora-webhook-secret']).toBe(webhookSecret);
    expect(webhookCalls.at(-1)).not.toHaveProperty('webhookSecret');
    state.generationJobs.find(item => item.id === job.id).status = 'failed';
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

  it('cancels a running job: frees the slot, ends the approval and refuses the old runner', async () => {
    const job = {id: 'cancel-1', slug: 'demo', status: 'running', stage: 'review', progress: 40, runnerToken: 'tok-cancel', startedAt: new Date().toISOString(), log: [], approval: {status: 'pending', resumeUrl: 'http://127.0.0.1:1/resume'}};
    state.generationJobs.unshift(job);
    expect(state.busy()).toBe(true);
    const response = await fetch(`${base}/api/generation/cancel-1/cancel`, {method: 'POST'});
    expect(response.status).toBe(200);
    const {job: view} = await response.json();
    expect(view.status).toBe('cancelled');
    expect(view.approval.status).toBe('rejected');
    expect(view.log.at(-1)).toMatch(/huỷ/);
    expect(state.busy()).toBe(false);
    const late = await fetch(`${base}/api/pipeline/cancel-1/artifact`, {method: 'POST', headers: {'x-runner-token': 'tok-cancel'}, body: '{}'});
    expect(late.status).toBe(403);
    expect((await fetch(`${base}/api/generation/cancel-1/cancel`, {method: 'POST'})).status).toBe(409);
  });

  it('ends a job whose n8n Wait node is gone instead of answering 502', async () => {
    const gone = createServer((req, res) => { res.writeHead(404); res.end('not found'); });
    await new Promise(resolve => gone.listen(0, '127.0.0.1', resolve));
    const job = {id: 'expired-1', slug: 'demo', status: 'running', stage: 'review', progress: 40, runnerToken: 'tok-exp', startedAt: new Date().toISOString(), log: [], approval: {status: 'pending', resumeUrl: `http://127.0.0.1:${gone.address().port}/webhook-waiting/1`}};
    state.generationJobs.unshift(job);
    const response = await fetch(`${base}/api/generation/expired-1/approval`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({decision: 'approve'})});
    await new Promise(resolve => gone.close(resolve));
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatch(/hết thời gian chờ/);
    expect(job.status).toBe('failed');
    expect(job.log.at(-1)).toMatch(/Hết thời gian chờ duyệt/);
    const unreachable = {...job, id: 'unreachable-1', status: 'running', log: [], approval: {status: 'pending', resumeUrl: 'http://127.0.0.1:1/resume'}};
    state.generationJobs.unshift(unreachable);
    const down = await fetch(`${base}/api/generation/unreachable-1/approval`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({decision: 'approve'})});
    expect(down.status).toBe(503);
    expect(unreachable.status).toBe('running');
    unreachable.status = 'failed';
  });

  it('refuses an n8n event callback once the job has already finished, without touching its stage', async () => {
    const job = {id: 'finished-1', slug: 'demo', status: 'failed', stage: 'render', progress: 80, runnerToken: 'tok-finished', startedAt: new Date().toISOString(), log: []};
    state.generationJobs.unshift(job);
    const response = await fetch(`${base}/api/generation/finished-1/event`, {method: 'POST', headers: {'x-runner-token': 'tok-finished'}, body: JSON.stringify({stage: 'setup', status: 'running', progress: 10})});
    expect(response.status).toBe(409);
    expect(job.stage).toBe('render');
    expect(job.status).toBe('failed');
    expect(job.progress).toBe(80);
  });

  it('rejects n8n event callbacks without the job runner token', async () => {
    const job = {id: 'running-ev', slug: 'demo', status: 'running', stage: 'planner', progress: 15, runnerToken: 'tok-ev', startedAt: new Date().toISOString(), log: []};
    state.generationJobs.unshift(job);
    const send = (headers) => fetch(`${base}/api/generation/running-ev/event`, {method: 'POST', headers, body: JSON.stringify({stage: 'render', status: 'failed', progress: 99, message: 'forged'})});
    expect((await send({})).status).toBe(403);
    expect((await send({'x-runner-token': 'wrong'})).status).toBe(403);
    expect(job).toMatchObject({status: 'running', stage: 'planner', progress: 15});
    expect(job.log).not.toContain('forged');
    const ok = await send({'x-runner-token': 'tok-ev'});
    expect(ok.status).toBe(200);
    expect(job.log).toContain('forged');
    job.status = 'failed';
  });

  it('rejects a directory named video.mp4 when n8n reports a passed job', async () => {
    const job = {id: 'directory-output-1', slug: 'directory-output', status: 'running', stage: 'render', progress: 90, runnerToken: 'tok-dir', startedAt: new Date().toISOString(), log: []};
    state.generationJobs.unshift(job);
    await mkdir(path.join(dir, 'videos/directory-output/output/video.mp4'), {recursive: true});
    const response = await fetch(`${base}/api/generation/directory-output-1/event`, {method: 'POST', headers: {'x-runner-token': 'tok-dir'}, body: JSON.stringify({status: 'passed', progress: 100})});
    expect(response.status).toBe(200);
    expect(job.status).toBe('failed');
  });

  it('continues a failed long video from the voice step, reusing saved audio parts', async () => {
    const script = {title: 'Video dài', scenes: [{type: 'hook', narration: 'Mở đầu.'}, {type: 'ending', narration: 'Kết thúc.'}]};
    const failed = {id: 'failed-1', type: 'generation', slug: 'long-run', templateId: 'news/tech-dark', audioMode: 'template', options: {duration: 600}, status: 'failed', stage: 'audio', progress: 50, startedAt: new Date().toISOString(), log: ['quota'], approval: {status: 'approved', script, critic: null}};
    state.generationJobs.unshift(failed);
    await mkdir(path.join(dir, 'videos/long-run'), {recursive: true});
    await writeFile(path.join(dir, 'videos/long-run/context.txt'), 'Chủ đề gốc của người dùng');
    for (const [part, files] of [['0000', ['voice.mp3', 'timeline.json']], ['0001', ['voice.mp3']], ['0002', ['voice.mp3', 'timeline.json']]]) {
      await mkdir(path.join(dir, 'public/long-run/parts', part), {recursive: true});
      for (const file of files) await writeFile(path.join(dir, 'public/long-run/parts', part, file), 'x');
    }
    const listed = (await (await fetch(`${base}/api/generation`)).json()).jobs.find(j => j.id === 'failed-1');
    expect(listed.resumable).toBe(true);

    const response = await fetch(`${base}/api/generation/failed-1/resume`, {method: 'POST', body: '{}'});
    expect(response.status).toBe(202);
    const {job} = await response.json();
    expect(job.slug).toBe('long-run');
    expect(job.resumeOf).toBe('failed-1');
    expect(job.status).toBe('running');
    expect(job.approval.status).toBe('approved');
    const sent = webhookCalls.at(-1);
    expect(sent.jobId).toBe(job.id);
    expect(sent.content).toBe('Chủ đề gốc của người dùng');
    expect(sent.resume.doneParts).toEqual([0, 2]);
    expect(sent.resume.script.title).toBe('Video dài');
    expect(sent.options.duration).toBe(600);

    state.generationJobs.find(j => j.id === job.id).status = 'failed';
    const again = await fetch(`${base}/api/generation/failed-1/resume`, {method: 'POST', body: '{}'});
    expect(again.status).toBe(409);
  });

  it('keeps the old run resumable when n8n rejects the resume dispatch', async () => {
    const script = {title: 'Video sẽ lỗi', scenes: [{type: 'hook', narration: 'Mở đầu.'}, {type: 'ending', narration: 'Kết thúc.'}]};
    const failed = {id: 'failed-retry-1', type: 'generation', slug: 'retry-run', templateId: 'news/tech-dark', audioMode: 'template', options: {}, status: 'failed', stage: 'audio', progress: 50, startedAt: new Date().toISOString(), log: ['lỗi mạng'], approval: {status: 'approved', script, critic: null}};
    state.generationJobs.unshift(failed);
    await mkdir(path.join(dir, 'videos/retry-run'), {recursive: true});
    await writeFile(path.join(dir, 'videos/retry-run/context.txt'), 'Chủ đề');

    failNextWebhook = true;
    const before = state.generationJobs.length;
    const response = await fetch(`${base}/api/generation/failed-retry-1/resume`, {method: 'POST', body: '{}'});
    expect(response.status).toBe(502);
    expect((await response.json()).error).toContain('HTTP 500');

    // The rejected attempt is dropped, so the run list never shows two resume buttons for one video.
    const {jobs} = await (await fetch(`${base}/api/generation`)).json();
    expect(state.generationJobs).toHaveLength(before);
    expect(jobs.filter(j => j.slug === 'retry-run' && j.resumable)).toHaveLength(1);
    expect(jobs.find(j => j.id === 'failed-retry-1').resumable).toBe(true);

    // Lượt cũ vẫn chạy tiếp lại được một lần nữa, lần này n8n nhận bình thường.
    const again = await fetch(`${base}/api/generation/failed-retry-1/resume`, {method: 'POST', body: '{}'});
    expect(again.status).toBe(202);
    const {job: job2} = await again.json();
    expect(job2.status).toBe('running');
    state.generationJobs.find(j => j.id === job2.id).status = 'passed';
  });

  it('refuses to resume a run whose script was never approved', async () => {
    state.generationJobs.unshift({id: 'early-fail', slug: 'x', status: 'failed', startedAt: new Date().toISOString(), log: []});
    expect((await fetch(`${base}/api/generation/early-fail/resume`, {method: 'POST', body: '{}'})).status).toBe(409);
    expect((await fetch(`${base}/api/generation/missing/resume`, {method: 'POST', body: '{}'})).status).toBe(404);
  });

  it('returns 404 for unknown API paths', async () => {
    expect((await fetch(`${base}/api/nope`)).status).toBe(404);
  });
  it('reads an attached file and sends it to n8n after the brief', async () => {
    for (const job of state.generationJobs) if (job.status === 'running') job.status = 'failed';
    const upload = await fetch(`${base}/api/attachments?name=${encodeURIComponent('ghi-chu.txt')}`, {method: 'POST', headers: {'content-type': 'text/plain'}, body: 'Caffeine chặn thụ thể adenosine.'});
    expect(await upload.json()).toEqual({name: 'ghi-chu.txt', kind: 'document', text: 'Caffeine chặn thụ thể adenosine.', truncated: false});
    const response = await fetch(`${base}/api/generation`, {method: 'POST', body: JSON.stringify({content: 'Tóm tắt cho học sinh lớp 10', templateId: 'news/tech-dark', attachments: [{name: 'ghi-chu.txt', text: 'Caffeine chặn thụ thể adenosine.'}]})});
    expect(response.status).toBe(202);
    const sent = webhookCalls.at(-1);
    expect(sent.content).toBe('Tóm tắt cho học sinh lớp 10\n\nTÀI LIỆU NGƯỜI DÙNG ĐÍNH KÈM (nguồn chính, ưu tiên hơn kiến thức chung):\n\n### ghi-chu.txt\nCaffeine chặn thụ thể adenosine.');
    expect(sent.attachments).toBeUndefined();
  });

  it('keeps the full attachment text for workflow 15 (RAG) but never shows it in the job', async () => {
    for (const job of state.generationJobs) if (job.status === 'running') job.status = 'failed';
    const long = 'Đoạn dài về quang hợp. '.repeat(1000);
    const response = await fetch(`${base}/api/generation`, {method: 'POST', body: JSON.stringify({content: 'Giải thích quang hợp cho học sinh', templateId: 'news/tech-dark', attachments: [{name: 'sinh-hoc.txt', text: long}]})});
    expect(response.status).toBe(202);
    const {job} = await response.json();
    expect(job.documents).toBeUndefined();
    expect(job.documentCount).toBe(1);
    const sent = webhookCalls.at(-1);
    expect(sent.documents).toBe(1);
    expect(sent.content.length).toBeLessThan(long.length);
    const headers = {'x-runner-token': sent.runnerToken};
    const docs = await (await fetch(`${base}/api/pipeline/${job.id}/documents`, {headers})).json();
    expect(docs.documents).toEqual([{name: 'sinh-hoc.txt', text: long.trim()}]);
    expect((await fetch(`${base}/api/pipeline/${job.id}/documents`)).status).toBe(403);
    const {job: view} = await (await fetch(`${base}/api/generation/${job.id}`)).json();
    expect(view.documents).toBeUndefined();
    state.generationJobs.find((item) => item.id === job.id).status = 'failed';
  });
});
