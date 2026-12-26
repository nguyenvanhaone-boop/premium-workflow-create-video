import path from 'node:path';
import {access, stat} from 'node:fs/promises';
import {AGENT_TEMPLATES, killRender} from './ui-pipeline.mjs';
import {AUDIO_MODES, GENERATION_STAGES, isNonEmptyFile} from './ui-generation.mjs';
import {body, json} from './ui-http.mjs';
import {createProjects, jobView} from './ui-projects.mjs';
import {createGeneration} from './ui-generation-jobs.mjs';
import {createRateLimit, suggestBriefs} from './ui-suggest.mjs';
import {composeContent, extractAttachment, readAttachments, readBuffer} from './ui-attachments.mjs';
import {transcribeRequest} from './ui-transcribe.mjs';
import {attachSlides, holdImages} from './ui-slide-images.mjs';
import {n8nEditorUrl} from './ui-n8n.mjs';
import {listPipelineEvents} from './ui-db.mjs';

export const PERSIST_DELAY_MS = 500;

/**
 * Builds the /api/* handler. Kept free of Vite and of the HTTP listener so it
 * can be exercised directly in tests.
 */
export function createApi({root, templates, validators, generationStore, getPort, n8nPort = 5689, n8nInternalUrl, defaultWebhook, webhookSecret, aiNote, db = null}) {
  // Where this server reaches n8n; differs from the browser-facing editor URL under Docker.
  const n8nBase = (n8nInternalUrl || `http://127.0.0.1:${n8nPort}`).replace(/\/$/, '');
  // Batch history writes: at most one write per PERSIST_DELAY_MS while jobs log,
  // but write right away when a job ends or the server stops.
  let persistTimer = null;
  const writeHistory = () => {
    clearTimeout(persistTimer); persistTimer = null;
    return generationStore.save(generationStore.jobs).catch(error => console.error('Cannot save job history:', error.message));
  };
  const state = {
    root,
    jobs: [],
    generationJobs: generationStore.jobs,
    locked: false,
    busy() { return this.locked || this.generationJobs.some(job => job.status === 'running'); },
    persist(immediate = false) {
      if (immediate) return writeHistory();
      if (!persistTimer) { persistTimer = setTimeout(writeHistory, PERSIST_DELAY_MS); persistTimer.unref?.(); }
      return Promise.resolve();
    },
  };
  const projects = createProjects({root, state, validators});
  const generation = createGeneration({root, state, templates, getPort, n8nPort, defaultWebhook, webhookSecret, aiNote});
  const suggestAllowed = createRateLimit();
  const attachAllowed = createRateLimit({limit: 20});
  const transcribeAllowed = createRateLimit({limit: 10});

  async function api(req,res,url) {
    if (url.pathname === '/api/activity' && req.method === 'GET') return json(res, 200, {jobs: [...await generation.generationHistory(), ...state.jobs.map(jobView)].sort((a,b) => b.startedAt.localeCompare(a.startedAt))});
    if (url.pathname === '/api/health' && req.method === 'GET') {
      return json(res, 200, {service: 'motion-desk', status: 'ok', root, activeJobs: state.generationJobs.filter(job => job.status === 'running').length + state.jobs.filter(job => job.status === 'running').length});
    }
    if (url.pathname === '/api/n8n/status' && req.method === 'GET') {
      const n8nUserFolder = process.env.N8N_USER_FOLDER || path.join(root, 'n8n', 'data');
      const dataDir = path.join(n8nUserFolder, '.n8n', 'database.sqlite');
      const installed = await access(dataDir).then(() => true).catch(() => false);
      let running = false;
      for (const candidate of [`${n8nBase}/healthz`, `${n8nBase}/rest/settings`]) {
        try { const response = await fetch(candidate, {signal: AbortSignal.timeout(800)}); if (response.ok || response.status === 401) {running = true; break;} } catch { /* n8n is optional */ }
      }
      return json(res, 200, {installed, running, port: n8nPort, editorUrl: n8nEditorUrl(n8nPort), webhookUrl: defaultWebhook});
    }
    if (url.pathname === '/api/pipeline-events' && req.method === 'GET') {
      // Rows the n8n workflows write to Postgres (pipeline_events); none without a database.
      return json(res, 200, {events: await listPipelineEvents(db, {job: url.searchParams.get('job') || undefined, limit: url.searchParams.get('limit')})});
    }
    if (url.pathname === '/api/templates' && req.method === 'GET') {
      return json(res, 200, {audioModes: AUDIO_MODES, stages: GENERATION_STAGES, n8nConfigured: true, templates: templates.filter(({id}) => AGENT_TEMPLATES.includes(id)).map(({id, name, description, category, behavior, aspectRatio, defaultBgMusic}) => ({id, name, description, category, behavior, aspectRatio, defaultBgMusic: defaultBgMusic ?? null}))});
    }
    if (url.pathname === '/api/suggest' && req.method === 'POST') {
      if (!suggestAllowed(req.user?.username || 'local')) return json(res, 429, {error: 'Bạn xin gợi ý hơi nhanh, đợi một phút rồi thử lại.'});
      return json(res, 200, await suggestBriefs(await body(req, 1_000_000)));
    }
    if (url.pathname === '/api/attachments' && req.method === 'POST') {
      // Raw file body; the name comes in the query string. Returns the text the agents will read.
      if (!attachAllowed(req.user?.username || 'local')) return json(res, 429, {error: 'Bạn tải file hơi nhanh, đợi một phút rồi thử lại.'});
      const {images, ...file} = await extractAttachment(url.searchParams.get('name'), await readBuffer(req));
      // Pictures of a slide deck or PDF wait on the server; the composer sends `id` back with the video.
      if (!images.length) return json(res, 200, file);
      return json(res, 200, {...file, id: await holdImages(root, file.name, images), pictures: images.length});
    }
    if (url.pathname === '/api/transcribe' && req.method === 'POST') {
      if (!transcribeAllowed(req.user?.username || 'local')) return json(res, 429, {error: 'Bạn ghi âm hơi nhanh, đợi một phút rồi thử lại.'});
      return json(res, 200, await transcribeRequest(req));
    }
    if (url.pathname === '/api/generation' && req.method === 'POST') {
      const input = await body(req, 1_000_000);
      // Signed-in (public) callers cannot point the job at another webhook.
      if (req.user) delete input.n8nWebhook;
      // The brief keeps a short cut of each file; the full text goes to the RAG workflow (15),
      // which splits it into chunks the research agent searches.
      const documents = readAttachments(input.attachments);
      input.content = composeContent(String(input.content || ''), input.attachments);
      const held = (Array.isArray(input.attachments) ? input.attachments : []).map((item) => item?.id).filter(Boolean);
      delete input.attachments;
      const job = await generation.startGeneration(input, req.user?.name, {documents});
      // The media step runs minutes later, long after the pictures are in place.
      if (held.length) await attachSlides(root, job.slug, held).catch((error) => console.error('Cannot attach slide pictures:', error.message));
      return json(res, 202, {job});
    }
    if (url.pathname === '/api/generation' && req.method === 'GET') {
      return json(res, 200, {jobs: await generation.generationHistory()});
    }
    if (url.pathname === '/api/n8n/execution-failed' && req.method === 'POST') {
      // Called by the "Motion Agent · Error Handler" workflow (n8n Error Trigger).
      const event = await body(req);
      const job = state.generationJobs.find((item) => item.executionId && item.executionId === String(event.executionId));
      if (!job) return json(res, 404, {error: 'Không tìm thấy job cho execution này.'});
      if (job.status === 'running') {
        job.status = 'failed'; job.finishedAt = new Date().toISOString();
        generation.appendGenerationLog(job, `n8n lỗi tại node "${event.node || '?'}": ${event.message || 'không rõ'}`);
        state.persist(true);
      }
      return json(res, 200, {ok: true});
    }
    const pipelineMatch = url.pathname.match(/^\/api\/pipeline\/([^/]+)\/(artifact|voice|timeline|audio-finalize|render|approval|media|documents)$/);
    if (pipelineMatch) return generation.pipeline(req, res, pipelineMatch[1], pipelineMatch[2]);
    const resumeMatch = url.pathname.match(/^\/api\/generation\/([^/]+)\/resume$/);
    if (resumeMatch && req.method === 'POST') return json(res, 202, {job: await generation.resumeGeneration(resumeMatch[1], req.user?.name)});
    const approvalMatch = url.pathname.match(/^\/api\/generation\/([^/]+)\/approval$/);
    if (approvalMatch && req.method === 'POST') return generation.decideApproval(res, approvalMatch[1], await body(req));
    const cancelMatch = url.pathname.match(/^\/api\/generation\/([^/]+)\/cancel$/);
    if (cancelMatch && req.method === 'POST') return generation.cancelGeneration(res, cancelMatch[1], req.user?.name);
    const generationMatch = url.pathname.match(/^\/api\/generation\/([^/]+)(?:\/(event|jobs))?$/);
    if (generationMatch) {
      const job = state.generationJobs.find((item) => item.id === generationMatch[1]);
      if (!job) return json(res, 404, {error: 'Generation job không tồn tại'});
      if (generationMatch[2] === 'event' && req.method === 'POST') {
        // Only the n8n execution holding this job's runner token may move it (same rule as /api/pipeline).
        if (!job.runnerToken || req.headers['x-runner-token'] !== job.runnerToken) return json(res, 403, {error: 'Runner token không hợp lệ'});
        const event = await body(req);
        // Kiểm tra job còn đang chạy TRƯỚC khi áp dụng bất kỳ thay đổi nào từ
        // event, để một callback đến trễ không ghi đè stage của job đã kết thúc.
        if (job.status !== 'running') return json(res, 409, {error: 'Job đã kết thúc.'});
        if (typeof event.stage === 'string' && GENERATION_STAGES.includes(event.stage)) job.stage = event.stage;
        if (typeof event.status === 'string' && ['running', 'passed', 'failed'].includes(event.status)) job.status = event.status;
        if (job.status === 'passed' && !await isNonEmptyFile(path.join(root, 'videos', job.slug, 'output/video.mp4'))) job.status = 'failed';
        if (typeof event.progress === 'number' && Number.isFinite(event.progress)) job.progress = Math.max(0, Math.min(100, event.progress));
        if (event.message) generation.appendGenerationLog(job, String(event.message));
        await generation.refreshGeneration(job);
        if (job.status === 'failed') job.progress = Math.min(99, job.progress || 0);
        if (job.status !== 'running') job.finishedAt = new Date().toISOString();
        state.persist(job.status !== 'running');
        return json(res, 200, {ok: true});
      }
      if (generationMatch[2] === 'jobs' && req.method === 'GET') return json(res, 200, {job: await generation.refreshGeneration(job)});
      if (!generationMatch[2] && req.method === 'GET') return json(res, 200, {job: await generation.refreshGeneration(job)});
    }
    return projects.handle(req,res,url);
  }

  function shutdown() {
    for (const job of state.jobs) job.child?.kill('SIGTERM');
    for (const job of state.generationJobs) killRender(job.child, 'SIGTERM');
    return state.persist(true);
  }

  return {api, shutdown, state};
}
