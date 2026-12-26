import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {publicJob} from './ui-job-store.mjs';
import {AGENT_TEMPLATES, killRender, saveTimeline, saveVoice, startRender, writeArtifact} from './ui-pipeline.mjs';
import {finalizeAudio, partIndex} from './ui-long-video.mjs';
import {GENERATION_STAGES, canResume, completedAudioParts, generationStageFromLog, generationEvidence, isN8nWebhook, nextAvailableGenerationSlug, validateGenerationInput} from './ui-generation.mjs';
import {body, json, stream, stripAnsi} from './ui-http.mjs';
import {fetchSceneMedia} from './ui-media.mjs';
import {n8nEditorUrl} from './ui-n8n.mjs';

const generationView = publicJob;

/** Generation jobs driven by the n8n workflow: start, progress events, pipeline API and approval. */
/** `aiNote()` says which models write the script (Khoá API settings), for the job log. */
export function createGeneration({root, state, templates, getPort, n8nPort, defaultWebhook, webhookSecret, aiNote = () => ''}) {
  async function refreshGeneration(job) {
    Object.assign(job, await generationEvidence(root, job));
    // Remember which status the evidence was read for, so a finished run is read from disk only once.
    job.evidenceStatus = job.status;
    return generationView(job);
  }

  /**
   * Only running jobs (or jobs whose status changed since they were last read)
   * touch the disk; finished jobs return the stages saved when they ended.
   */
  async function generationHistory() {
    return Promise.all(state.generationJobs.map((job) => {
      if (job.status === 'running' || job.evidenceStatus !== job.status || !job.completedStages) return refreshGeneration(job);
      job.resumable = canResume(job);
      return generationView(job);
    }));
  }

  function appendGenerationLog(job, chunk) {
    const lines = stripAnsi(chunk).split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      job.log.push(line);
      const stage = generationStageFromLog(line);
      if (stage) {
        job.stage = stage;
        job.stageSource = 'marker';
        job.progress = Math.max(job.progress || 0, Math.round((GENERATION_STAGES.indexOf(stage) / Math.max(1, GENERATION_STAGES.length - 1)) * 100));
      }
    }
    if (job.log.length > 160) job.log.splice(0, job.log.length - 160);
    state.persist();
  }

  async function startGeneration(input, createdBy, {documents = []} = {}) {
    if (state.busy()) throw Object.assign(new Error('Đang có tác vụ khác chạy.'), {status: 409});
    const validatedInput = validateGenerationInput(input, templates);
    const validated = {...validatedInput, slug: await nextAvailableGenerationSlug(root, validatedInput.slug)};
    // Every generation goes through the n8n Motion Agent workflow.
    const provider = 'n8n';
    if (!AGENT_TEMPLATES.includes(validated.templateId)) throw new Error(`Template chưa hỗ trợ pipeline n8n: ${validated.templateId}. Chọn: ${AGENT_TEMPLATES.join(', ')}`);
    const webhook = input.n8nWebhook || defaultWebhook;
    if (!isN8nWebhook(webhook)) throw new Error('Cần n8n webhook URL hợp lệ hoặc đặt N8N_WEBHOOK_URL.');
    if (state.busy()) throw Object.assign(new Error('Đang có tác vụ khác chạy.'), {status: 409});
    const job = {id: randomUUID(), type: 'generation', provider, slug: validated.slug, brief: validated.content.slice(0, 280), options: validated.options, templateId: validated.templateId, audioMode: validated.audioMode, input: validated, ...(createdBy ? {createdBy} : {}), runnerToken: randomUUID(), status: 'running', stage: 'setup', progress: 0, startedAt: new Date().toISOString(), log: []};
    // Full attachment text stays in memory only (publicJob drops it); workflow 15 fetches it once.
    if (documents.length) Object.assign(job, {documents, documentCount: documents.length});
    state.generationJobs.unshift(job);
    state.persist();
    await dispatch(job, webhook, {content: validated.content, documents: documents.length});
    return generationView(job);
  }

  /** Hands a job to the n8n webhook and fails it if n8n never calls back. */
  async function dispatch(job, webhook, payload) {
    const base = process.env.UI_CALLBACK_BASE_URL || `http://127.0.0.1:${getPort()}`;
    const callbackUrl = `${base}/api/generation/${job.id}/event`;
    try {
      const response = await fetch(webhook, {method: 'POST', signal: AbortSignal.timeout(15000), headers: {'content-type': 'application/json', 'x-kinora-webhook-secret': webhookSecret}, body: JSON.stringify({jobId: job.id, slug: job.slug, templateId: job.templateId, audioMode: job.audioMode, options: job.options, callbackUrl, runnerToken: job.runnerToken, pipelineUrl: `${base}/api/pipeline/${job.id}`, statusUrl: `${base}/api/generation/${job.id}`, ...payload})});
      if (!response.ok) throw new Error(`n8n webhook trả về HTTP ${response.status}`);
      appendGenerationLog(job, 'n8n đã nhận generation job');
      if (aiNote()) appendGenerationLog(job, aiNote());
      job.startupTimer = setTimeout(() => {
        if (job.status === 'running' && !job.runnerStarted) {
          job.status = 'failed'; job.finishedAt = new Date().toISOString();
          job.log.push('n8n đã nhận webhook nhưng không gọi pipeline API trong 60 giây. Xem execution trong n8n.');
          state.persist(true);
        }
      }, 60000);
      job.startupTimer.unref();
    } catch (error) {
      job.status = 'failed';
      job.finishedAt = new Date().toISOString();
      job.log.push(error instanceof Error ? error.message : String(error));
      state.persist(true);
    }
  }

  /**
   * Continues a failed or interrupted run from the voice step: same slug, the
   * script the user already approved, and only the audio parts not yet saved.
   */
  async function resumeGeneration(jobId, createdBy) {
    if (state.busy()) throw Object.assign(new Error('Đang có tác vụ khác chạy.'), {status: 409});
    const previous = state.generationJobs.find((item) => item.id === jobId);
    if (!previous) throw Object.assign(new Error('Generation job không tồn tại'), {status: 404});
    if (!canResume(previous)) throw Object.assign(new Error('Chỉ chạy tiếp được lượt lỗi hoặc gián đoạn đã có kịch bản được duyệt.'), {status: 409});
    const content = await readFile(path.join(root, 'videos', previous.slug, 'context.txt'), 'utf8').catch(() => previous.brief || previous.slug);
    const doneParts = await completedAudioParts(root, previous.slug);
    const job = {id: randomUUID(), type: 'generation', provider: 'n8n', slug: previous.slug, brief: previous.brief, title: previous.title, options: previous.options, templateId: previous.templateId, audioMode: previous.audioMode, resumeOf: previous.id, ...(createdBy ? {createdBy} : {}), runnerToken: randomUUID(), status: 'running', stage: 'audio', progress: 0, startedAt: new Date().toISOString(), log: [],
      approval: {status: 'approved', script: previous.approval.script, critic: previous.approval.critic ?? null, decidedAt: previous.approval.decidedAt}};
    state.generationJobs.unshift(job);
    appendGenerationLog(job, `Chạy tiếp lượt ${previous.id.slice(0, 8)}: dùng lại kịch bản đã duyệt, ${doneParts.length} phần audio đã có sẵn.`);
    await dispatch(job, defaultWebhook, {content, resume: {script: previous.approval.script, doneParts}});
    // Chỉ khoá lượt cũ (resumedBy) khi n8n đã nhận lượt mới. Nếu n8n từ chối,
    // bỏ lượt hỏng để lượt cũ vẫn là lượt duy nhất chạy tiếp được.
    if (job.status === 'failed') {
      state.generationJobs.splice(state.generationJobs.indexOf(job), 1);
      state.persist();
      throw Object.assign(new Error(`Chưa chạy tiếp được: ${job.log.at(-1)}`), {status: 502});
    }
    previous.resumedBy = job.id;
    state.persist();
    return generationView(job);
  }

  function pipelineLog(job, message) {
    appendGenerationLog(job, `[n8n] ${message}`);
  }
  async function pipeline(req, res, jobId, action) {
    const job = state.generationJobs.find((item) => item.id === jobId);
    if (!job) return json(res, 404, {error: 'Generation job không tồn tại'});
    if (req.headers['x-runner-token'] !== job.runnerToken) return json(res, 403, {error: 'Runner token không hợp lệ'});
    if (job.status !== 'running') return json(res, 409, {error: 'Job đã kết thúc.'});
    if (!job.runnerStarted) {job.runnerStarted = true; clearTimeout(job.startupTimer);}
    if (req.headers['x-n8n-execution']) {
      job.executionId = String(req.headers['x-n8n-execution']);
      job.executionUrl = `${n8nEditorUrl(n8nPort)}/workflow/motionAgentPipeline/executions/${encodeURIComponent(job.executionId)}`;
    }
    if (action === 'render' && req.method === 'GET') return json(res, 200, {render: job.render || {status: 'idle'}, outputUrl: job.render?.status === 'passed' ? `/api/projects/${job.slug}/media/output/video.mp4` : null});
    if (action === 'documents' && req.method === 'GET') return json(res, 200, {documents: job.documents || []});
    if (action === 'voice' && req.method === 'GET') {
      const part = new URL(req.url, 'http://localhost').searchParams.get('part');
      const folder = part === null ? job.slug : `${job.slug}/parts/${partIndex(Number(part))}`;
      res.setHeader('content-disposition', 'attachment; filename="voice.mp3"');
      return stream(req, res, path.join(root, 'public', folder, 'voice.mp3'));
    }
    if (req.method !== 'POST') return json(res, 405, {error: 'Method not allowed'});
    const input = await body(req, action === 'voice' ? 40_000_000 : 2_000_000);
    if (action === 'media') {
      const {media, misses, notes, tally} = await fetchSceneMedia(root, job.slug, input.queries, {aspect: job.options?.aspect, templateId: job.templateId});
      for (const note of notes) pipelineLog(job, `ảnh người thật · ${note}`);
      const from = [tally.slide && `${tally.slide} từ slide`, tally.photo && `${tally.photo} ảnh thật`, tally.drawn && `${tally.drawn} vẽ bằng AI`].filter(Boolean).join(', ');
      pipelineLog(job, `ảnh minh hoạ: ${Object.keys(media).length} cảnh${from ? ` (${from})` : ''}${misses.length ? ` · bỏ qua ${misses.length}: ${misses.join('; ').slice(0, 300)}` : ''}`);
      return json(res, 200, {media, misses});
    }
    if (action === 'artifact') {
      const written = await writeArtifact(root, job.slug, input.name, input.data);
      pipelineLog(job, `đã lưu ${written}`);
      state.persist();
      return json(res, 200, {ok: true, path: written});
    }
    if (action === 'voice') {
      const folder = input.part === undefined ? job.slug : `${job.slug}/parts/${partIndex(input.part)}`;
      const saved = await saveVoice(root, folder, input);
      pipelineLog(job, `voice.mp3 ${Math.round(saved.bytes / 1024)} KB`);
      return json(res, 200, {ok: true, ...saved});
    }
    if (action === 'timeline') {
      const folder = input.part === undefined ? job.slug : `${job.slug}/parts/${partIndex(input.part)}`;
      const saved = await saveTimeline(root, folder, input);
      pipelineLog(job, `timeline ${saved.duration.toFixed(1)}s · ${saved.words} từ`);
      return json(res, 200, {ok: true, ...saved});
    }
    if (action === 'audio-finalize') {
      // Idempotent while n8n retries a request whose response was interrupted.
      job.audioFinalize ??= finalizeAudio(root, job.slug, input.count).finally(() => {delete job.audioFinalize;});
      const timeline = await job.audioFinalize;
      pipelineLog(job, `đã ghép ${input.count} phần audio · ${timeline.duration.toFixed(1)} giây`);
      return json(res, 200, timeline);
    }
    if (action === 'render') {
      const render = await startRender(root, job.slug, job);
      job.stage = 'render';
      pipelineLog(job, 'bắt đầu render SpecVideo');
      state.persist();
      return json(res, 202, {render});
    }
    if (action === 'approval') {
      if (input.script?.title) job.title = String(input.script.title).slice(0, 120);
      job.approval = {status: 'pending', resumeUrl: String(input.resumeUrl || ''), script: input.script ?? null, critic: input.critic ?? null, requestedAt: new Date().toISOString()};
      job.stage = 'review';
      pipelineLog(job, 'chờ người duyệt kịch bản trên dashboard');
      state.persist();
      return json(res, 200, {ok: true});
    }
    return json(res, 404, {error: 'Not found'});
  }
  // Errors here use 409/503, never 502: Cloudflare replaces an origin's 502 body with its own
  // error page, so the operator would only see "HTTP 502" instead of the reason.
  async function decideApproval(res, jobId, input) {
    const job = state.generationJobs.find((item) => item.id === jobId);
    if (!job?.approval || job.approval.status !== 'pending') return json(res, 409, {error: 'Job không chờ duyệt.'});
    const decision = input.decision === 'approve' ? 'approve' : 'reject';
    const feedback = typeof input.feedback === 'string' ? input.feedback.slice(0, 2000) : '';
    let response;
    try {
      if (!job.approval.resumeUrl) throw new Error('thiếu địa chỉ resume');
      response = await fetch(job.approval.resumeUrl, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({decision, feedback}), signal: AbortSignal.timeout(15000)});
    } catch (error) {
      return json(res, 503, {error: `Không gọi được n8n (${error.message}). Thử lại sau, hoặc huỷ job này.`});
    }
    // n8n answers 404/409/410 once the Wait node is gone (its time limit passed or n8n lost the
    // execution): the run can never continue, so end it instead of leaving it "running" forever.
    if ([404, 409, 410].includes(response.status)) {
      endJob(job, 'failed', 'Hết thời gian chờ duyệt: n8n không còn chờ quyết định cho lượt chạy này.');
      return json(res, 409, {error: 'n8n không còn chờ duyệt lượt chạy này (đã hết thời gian chờ). Job đã được kết thúc, hãy tạo lại video.'});
    }
    if (!response.ok) return json(res, 503, {error: `n8n không nhận quyết định (HTTP ${response.status}). Thử lại sau, hoặc huỷ job này.`});
    job.approval = {...job.approval, status: decision === 'approve' ? 'approved' : 'rejected', feedback, decidedAt: new Date().toISOString()};
    appendGenerationLog(job, decision === 'approve' ? 'Người dùng đã duyệt kịch bản.' : `Người dùng yêu cầu viết lại: ${feedback || '(không ghi chú)'}`);
    state.persist();
    return json(res, 200, {job: generationView(job)});
  }

  function endJob(job, status, line) {
    job.status = status;
    job.finishedAt = new Date().toISOString();
    if (job.approval?.status === 'pending') job.approval = {...job.approval, status: 'rejected', resumeUrl: ''};
    // A late callback from the old n8n execution must not move the job again.
    job.runnerToken = randomUUID();
    // A cancelled job must not keep rendering (and holding the CPU) in the background.
    if (job.child) killRender(job.child);
    appendGenerationLog(job, line);
    state.persist(true);
  }

  /**
   * Cancels a running job so a new one can start (only one job runs at a time).
   * Kinora stops accepting the old execution's callbacks; an n8n execution still
   * working ends at its next call to Kinora, and one waiting for approval ends at
   * its own time limit.
   */
  function cancelGeneration(res, jobId, userName) {
    const job = state.generationJobs.find((item) => item.id === jobId);
    if (!job) return json(res, 404, {error: 'Generation job không tồn tại'});
    if (job.status !== 'running') return json(res, 409, {error: 'Job đã kết thúc.'});
    endJob(job, 'cancelled', `Job đã được huỷ${userName ? ` bởi ${userName}` : ''}.`);
    return json(res, 200, {job: generationView(job)});
  }

  return {appendGenerationLog, cancelGeneration, decideApproval, generationHistory, pipeline, refreshGeneration, resumeGeneration, startGeneration};
}
