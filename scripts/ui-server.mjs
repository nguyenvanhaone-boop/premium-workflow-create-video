import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {createReadStream} from 'node:fs';
import {access, copyFile, mkdir, readdir, readFile, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {createServer as createViteServer} from 'vite';
import {assertSlug, inside, loadValidators, saveMotion, revisionOf, sourceIsActive, parseRange, editableFields} from './ui-core.mjs';
import {openJobStore, publicJob} from './ui-job-store.mjs';
import {AGENT_TEMPLATES, saveTimeline, saveVoice, startRender, writeArtifact} from './ui-pipeline.mjs';
import {finalizeAudio, partIndex} from './ui-long-video.mjs';
import {AUDIO_MODES, GENERATION_STAGES, spawnGenerationRunner, generationPrompt, generationStageFromLog, generationEvidence, isN8nWebhook, loadTemplates, nextAvailableGenerationSlug, validateGenerationInput} from './ui-generation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
let port = Number(process.env.UI_PORT || 4174);
const validators = await loadValidators(root);
const templates = await loadTemplates(root);
const jobs = [];
const generationStore = await openJobStore(path.join(root, 'n8n', 'data', 'motion-desk-jobs.json'));
const generationJobs = generationStore.jobs;
const persistGenerationJobs = () => generationStore.save(generationJobs).catch(error => console.error('Cannot save job history:', error.message));
let locked = false;
const n8nPort = Number(process.env.MOTION_N8N_PORT || 5689);
const defaultWebhook = process.env.N8N_WEBHOOK_URL || process.env.MOTION_N8N_WEBHOOK_URL || `http://127.0.0.1:${n8nPort}/webhook/motion-agent-generate`;
const json = (res, status, data) => {res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data));};
const body = async (req, limit = 256000) => {
  let content = '';
  for await (const chunk of req) {content += chunk; if (Buffer.byteLength(content) > limit) throw new Error('Payload quá lớn.');}
  return JSON.parse(content || '{}');
};
async function specData(slug) {
  assertSlug(slug);
  const dir = await inside(path.join(root,'videos'),path.join(root,'videos',slug));
  const raw = await readFile(await inside(dir,path.join(dir,'spec.json')),'utf8');
  return {dir, spec:JSON.parse(raw), revision:revisionOf(raw)};
}
async function mediaFiles(slug, dir) {
  const files = [];
  for (const folder of ['output','ui-output']) {
    const base = path.join(dir,folder);
    for (const entry of await readdir(base,{withFileTypes:true}).catch(()=>[])) {
      if (!entry.isFile() || !/\.(mp4|png|srt|md)$/.test(entry.name)) continue;
      const file = await inside(dir,path.join(base,entry.name));
      const info = await stat(file);
      // In-progress renders have no manifest and must never replace a complete export.
      const manifest = await readFile(file+'.json','utf8').then(JSON.parse).catch(()=>null);
      if (folder === 'ui-output' && !manifest) continue;
      files.push({name:entry.name, url:`/api/projects/${slug}/media/${folder}/${encodeURIComponent(entry.name)}`, type:path.extname(file).slice(1), modified:info.mtimeMs, revision:manifest?.revision ?? null});
    }
  }
  return files.sort((a,b)=>b.modified-a.modified);
}
async function summary(slug) {
  const {spec,dir} = await specData(slug);
  const files = await mediaFiles(slug,dir);
  const scenes = spec.scenes || [];
  return {slug,title:spec.video?.title || spec.title || spec.coreIdea || slug,templateId:spec.templateId || 'custom',fps:spec.fps || 30,width:spec.output?.width || spec.width || (String(spec.templateId).startsWith('news/') ? 1080 : 1920),height:spec.output?.height || spec.height || (String(spec.templateId).startsWith('news/') ? 1920 : 1080),totalFrames:spec.totalFrames || 0,output:spec.output || null,sceneCount:scenes.length,hasMotion:Boolean(spec.motion?.beats?.length),motionBeats:spec.motion?.beats?.length || 0,hasPreview:files.some(f=>f.type==='mp4'),previewUrl:files.find(f=>f.type==='mp4')?.url || null,modifiedAt:files[0]?.modified || null,renderEnabled:await sourceIsActive(root,slug)};
}
async function detail(slug) {
  const {dir,spec,revision} = await specData(slug);
  const files = await mediaFiles(slug,dir);
  const preview = files.find(f=>f.type==='mp4');
  const timeline = await readFile(path.join(root,'public',slug,'timeline.json'),'utf8').then(JSON.parse).catch(()=>null);
  return {...await summary(slug),spec,revision,files,previewUrl:preview?.url || null,previewRevision:preview?.revision || null,timeline,editable:Object.fromEntries((spec.motion?.beats || []).map(b=>[b.id,editableFields(b)]))};
}
async function authorized(slug) {
  if (!await sourceIsActive(root,slug)) throw new Error('Project này chỉ xem: source hiện tại không thuộc project đã chọn.');
}
async function exclusive(action) {
  if (locked || generationJobs.some(job => job.status === 'running')) throw Object.assign(new Error('Đang chạy một tác vụ khác. Chờ hoàn tất trước khi lưu hoặc render.'),{status:409});
  locked = true;
  try {return await action();} finally {locked = false;}
}
function run(args, job) {
  return new Promise((resolve,reject)=>{
    const child = spawn(process.execPath,args,{cwd:root,env:process.env});
    job.child = child;
    const log = chunk => {job.log.push(chunk.toString().replace(/\x1b\[[0-9;]*[a-zA-Z]/g,''));if(job.log.length>120)job.log.shift();};
    child.stdout.on('data',log);child.stderr.on('data',log);
    child.once('error',reject);
    child.once('close',code=>code===0 ? resolve() : reject(new Error(`Tiến trình kết thúc với mã ${code}.`)));
  });
}
const jobView = ({child,...job}) => job;
const generationView = publicJob;
async function refreshGeneration(job) { Object.assign(job, await generationEvidence(root, job)); return generationView(job); }

async function generationHistory() {
  return Promise.all(generationJobs.map(refreshGeneration));
}

function appendGenerationLog(job, chunk) {
  const lines = String(chunk).replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    job.log.push(line);
    const stage = generationStageFromLog(line);
    if (stage) {
      job.stage = stage;
      job.stageSource = 'marker';
      job.progress = Math.max(job.progress || 0, Math.round((GENERATION_STAGES.indexOf(stage) / Math.max(1, GENERATION_STAGES.length - 1)) * 100));
    }
    if (job.parentJobId) {
      const parent = generationJobs.find((item) => item.id === job.parentJobId);
      if (parent) {
        parent.stage = job.stage;
        parent.progress = Math.max(parent.progress || 0, Math.round((GENERATION_STAGES.indexOf(job.stage) / Math.max(1, GENERATION_STAGES.length - 1)) * 100));
        parent.log.push(`[local] ${line}`);
        if (parent.log.length > 160) parent.log.splice(0, parent.log.length - 160);
      }
    }
  }
  if (job.log.length > 160) job.log.splice(0, job.log.length - 160);
  persistGenerationJobs();
}

function startLocalGeneration(input, job) {
  const prompt = generationPrompt(input);
  // Current Codex CLI replaced the legacy --full-auto flag with --approve-for-me.
  // That approval mode already selects the non-interactive workspace policy.
  const child = spawnGenerationRunner(root, prompt);
  job.child = child;
  child.stdout.on('data', (chunk) => appendGenerationLog(job, chunk));
  child.stderr.on('data', (chunk) => appendGenerationLog(job, chunk));
  child.once('error', (error) => {
    job.status = 'failed';
    job.log.push(error.message);
    persistGenerationJobs();
  });
  child.once('close', async (code) => {
    job.exitCode = code;
    const output = path.join(root, 'videos', job.slug, 'output', 'video.mp4');
    const outputReady = await stat(output).then((info) => info.size > 0).catch(() => false);
    job.status = code === 0 && outputReady ? 'passed' : 'failed';
    if (code === 0 && !outputReady) job.log.push('Runner kết thúc nhưng chưa có output/video.mp4; chưa công nhận video hoàn tất.');
    job.stage = job.status === 'passed' ? 'render' : job.stage;
    if (job.status === 'passed') job.progress = 100;
    else job.progress = Math.min(99, job.progress || 0);
    job.finishedAt = new Date().toISOString();
    delete job.child;
    if (job.parentJobId) {
      const parent = generationJobs.find((item) => item.id === job.parentJobId);
      if (parent) {
        parent.status = job.status;
        parent.stage = job.stage;
        parent.progress = job.status === 'passed' ? 100 : parent.progress;
        parent.exitCode = code;
        parent.finishedAt = job.finishedAt;
        if (job.status === 'failed') parent.log.push(`[local] ${job.log[job.log.length - 1] || 'local child failed'}`);
      }
    }
    await refreshGeneration(job);
    persistGenerationJobs();
  });
}

async function startGeneration(input) {
  if (generationJobs.some((job) => job.status === 'running') || locked) throw Object.assign(new Error('Đang có tác vụ khác chạy.'), {status: 409});
  const validatedInput = validateGenerationInput(input, templates);
  const validated = {...validatedInput, slug: await nextAvailableGenerationSlug(root, validatedInput.slug)};
  // The Codex runner is retired: every generation goes through the n8n Motion Agent workflow.
  const provider = 'n8n';
  if (!AGENT_TEMPLATES.includes(validated.templateId)) throw new Error(`Template chưa hỗ trợ pipeline n8n: ${validated.templateId}. Chọn: ${AGENT_TEMPLATES.join(', ')}`);
  const webhook = input.n8nWebhook || defaultWebhook;
  if (provider === 'n8n' && !isN8nWebhook(webhook)) throw new Error('Cần n8n webhook URL hợp lệ hoặc đặt N8N_WEBHOOK_URL.');
  if (generationJobs.some((job) => job.status === 'running') || locked) throw Object.assign(new Error('Đang có tác vụ khác chạy.'), {status: 409});
  const job = {id: randomUUID(), type: 'generation', provider, slug: validated.slug, brief: validated.content.slice(0, 280), options: validated.options, templateId: validated.templateId, audioMode: validated.audioMode, input: validated, runnerToken: randomUUID(), status: 'running', stage: 'setup', progress: 0, startedAt: new Date().toISOString(), log: []};
  generationJobs.unshift(job);
  persistGenerationJobs();
  if (provider === 'local') {
    startLocalGeneration(validated, job);
  } else {
    const base = process.env.UI_CALLBACK_BASE_URL || `http://127.0.0.1:${port}`;
    const callbackUrl = `${base}/api/generation/${job.id}/event`;
    try {
      const response = await fetch(webhook, {method: 'POST', signal: AbortSignal.timeout(15000), headers: {'content-type': 'application/json'}, body: JSON.stringify({jobId: job.id, slug: validated.slug, content: validated.content, templateId: validated.templateId, audioMode: validated.audioMode, options: validated.options, callbackUrl, runnerToken: job.runnerToken, pipelineUrl: `${base}/api/pipeline/${job.id}`, statusUrl: `${base}/api/generation/${job.id}`})});
      if (!response.ok) throw new Error(`n8n webhook trả về HTTP ${response.status}`);
      appendGenerationLog(job, 'n8n đã nhận generation job');
      job.startupTimer = setTimeout(() => {
        if (job.status === 'running' && !job.runnerStarted) {
          job.status = 'failed'; job.finishedAt = new Date().toISOString();
          job.log.push('n8n đã nhận webhook nhưng không gọi pipeline API trong 60 giây. Xem execution trong n8n.');
          persistGenerationJobs();
        }
      }, 60000);
      job.startupTimer.unref();
    } catch (error) {
      job.status = 'failed';
      job.finishedAt = new Date().toISOString();
      job.log.push(error instanceof Error ? error.message : String(error));
      persistGenerationJobs();
    }
  }
  return generationView(job);
}
async function startJob(slug, type, payload) {
  await authorized(slug);
  if (locked || generationJobs.some(job => job.status === 'running')) throw Object.assign(new Error('Đang có tác vụ chạy.'),{status:409});
  const {spec,revision,dir} = await specData(slug);
  if(payload.revision!==revision)throw Object.assign(new Error('Spec đã thay đổi. Tải lại trước khi chạy.'),{status:409});
  if(type==='still' && (!Number.isInteger(payload.frame)||payload.frame<0||payload.frame>=spec.totalFrames))throw new Error('Frame preview không hợp lệ.');
  // Recheck after filesystem awaits so concurrent requests cannot both start.
  if(locked || generationJobs.some(job => job.status === 'running'))throw Object.assign(new Error('Đang có tác vụ chạy.'),{status:409});
  locked=true;
  const job={id:randomUUID(),slug,type,status:'running',startedAt:new Date().toISOString(),log:[]};
  jobs.unshift(job);if(jobs.length>30)jobs.pop();
  void (async()=>{
    try {
      if(type==='resolve') {
        await copyFile(path.join(dir,'spec.json'),path.join(dir,'ui-backups',`spec-before-resolve-${job.id}.json`)).catch(async () => {
          await mkdir(path.join(dir,'ui-backups'),{recursive:true});
          await copyFile(path.join(dir,'spec.json'),path.join(dir,'ui-backups',`spec-before-resolve-${job.id}.json`));
        });
        await run(['scripts/motion-tools.mjs','resolve',slug],job);
        job.status='passed';
        return;
      }
      await run(['scripts/verify-motion.mjs',slug],job);
      if(type!=='verify') {
        const folder=path.join(dir,'ui-output');await mkdir(folder,{recursive:true});await inside(dir,folder);
        const output=path.join(folder,`${type}-${job.id}.${type==='still'?'png':'mp4'}`);
        const args=['node_modules/@remotion/cli/remotion-cli.js',type==='still'?'still':'render','src/Root.tsx','Video',output];
        args.push(...(type==='still' ? [`--frame=${payload.frame}`] : ['--codec=h264','--audio-codec=aac']));
        await run(args,job);
        if(type==='render')await run(['scripts/verify-motion.mjs',slug,output],job);
        if((await specData(slug)).revision!==revision)throw new Error('Spec thay đổi trong lúc render; output chưa được công nhận.');
        await writeFile(output+'.json',JSON.stringify({revision,type,frame:payload.frame,createdAt:new Date().toISOString()}));
        job.outputUrl=`/api/projects/${slug}/media/ui-output/${path.basename(output)}`;
      }
      job.status='passed';
    }catch(error){job.status='failed';job.log.push(error.message);}finally{delete job.child;job.finishedAt=new Date().toISOString();locked=false;}
  })();
  return jobView(job);
}
function pipelineLog(job, message) {
  appendGenerationLog(job, `[n8n] ${message}`);
}
async function pipeline(req, res, jobId, action) {
  const job = generationJobs.find((item) => item.id === jobId);
  if (!job) return json(res, 404, {error: 'Generation job không tồn tại'});
  if (req.headers['x-runner-token'] !== job.runnerToken) return json(res, 403, {error: 'Runner token không hợp lệ'});
  if (job.status !== 'running') return json(res, 409, {error: 'Job đã kết thúc.'});
  if (!job.runnerStarted) {job.runnerStarted = true; clearTimeout(job.startupTimer);}
  if (req.headers['x-n8n-execution']) {
    job.executionId = String(req.headers['x-n8n-execution']);
    job.executionUrl = `http://127.0.0.1:${n8nPort}/workflow/motionAgentPipeline/executions/${encodeURIComponent(job.executionId)}`;
  }
  if (action === 'render' && req.method === 'GET') return json(res, 200, {render: job.render || {status: 'idle'}, outputUrl: job.render?.status === 'passed' ? `/api/projects/${job.slug}/media/output/video.mp4` : null});
  if (action === 'voice' && req.method === 'GET') {
    const part = new URL(req.url, 'http://localhost').searchParams.get('part');
    const folder = part === null ? job.slug : `${job.slug}/parts/${partIndex(Number(part))}`;
    res.setHeader('content-disposition', 'attachment; filename="voice.mp3"');
    return stream(req, res, path.join(root, 'public', folder, 'voice.mp3'));
  }
  if (req.method !== 'POST') return json(res, 405, {error: 'Method not allowed'});
  const input = await body(req, action === 'voice' ? 40_000_000 : 2_000_000);
  if (action === 'artifact') {
    const written = await writeArtifact(root, job.slug, input.name, input.data);
    pipelineLog(job, `đã lưu ${written}`);
    persistGenerationJobs();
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
    persistGenerationJobs();
    return json(res, 202, {render});
  }
  if (action === 'approval') {
    if (input.script?.title) job.title = String(input.script.title).slice(0, 120);
    job.approval = {status: 'pending', resumeUrl: String(input.resumeUrl || ''), script: input.script ?? null, critic: input.critic ?? null, requestedAt: new Date().toISOString()};
    job.stage = 'review';
    pipelineLog(job, 'chờ người duyệt kịch bản trên dashboard');
    persistGenerationJobs();
    return json(res, 200, {ok: true});
  }
  return json(res, 404, {error: 'Not found'});
}
async function decideApproval(res, jobId, input) {
  const job = generationJobs.find((item) => item.id === jobId);
  if (!job?.approval || job.approval.status !== 'pending') return json(res, 409, {error: 'Job không chờ duyệt.'});
  const decision = input.decision === 'approve' ? 'approve' : 'reject';
  const feedback = typeof input.feedback === 'string' ? input.feedback.slice(0, 2000) : '';
  const response = await fetch(job.approval.resumeUrl, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({decision, feedback}), signal: AbortSignal.timeout(15000)});
  if (!response.ok) return json(res, 502, {error: `n8n không nhận quyết định (HTTP ${response.status}).`});
  job.approval = {...job.approval, status: decision === 'approve' ? 'approved' : 'rejected', feedback, decidedAt: new Date().toISOString()};
  appendGenerationLog(job, decision === 'approve' ? 'Người dùng đã duyệt kịch bản.' : `Người dùng yêu cầu viết lại: ${feedback || '(không ghi chú)'}`);
  persistGenerationJobs();
  return json(res, 200, {job: generationView(job)});
}
async function stream(req,res,file) {
  const info=await stat(file);
  const mime={'.mp3':'audio/mpeg','.mp4':'video/mp4','.png':'image/png','.srt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
  res.setHeader('content-type',mime[path.extname(file)]);res.setHeader('accept-ranges','bytes');
  let range;
  try{range=parseRange(req.headers.range,info.size);}catch{res.writeHead(416,{'content-range':`bytes */${info.size}`});return res.end();}
  if(range){res.writeHead(206,{'content-range':`bytes ${range.start}-${range.end}/${info.size}`,'content-length':range.end-range.start+1});}
  else res.setHeader('content-length',info.size);
  if(req.method==='HEAD')return res.end();
  const source=createReadStream(file,range || {});source.on('error',()=>res.destroy());res.on('close',()=>source.destroy());source.pipe(res);
}
async function api(req,res,url) {
  if (url.pathname === '/api/activity' && req.method === 'GET') return json(res, 200, {jobs: [...await generationHistory(), ...jobs.map(jobView)].sort((a,b) => b.startedAt.localeCompare(a.startedAt))});
  if (url.pathname === '/api/health' && req.method === 'GET') {
    return json(res, 200, {service: 'motion-desk', status: 'ok', root, activeJobs: generationJobs.filter(job => job.status === 'running').length + jobs.filter(job => job.status === 'running').length});
  }
  if (url.pathname === '/api/n8n/status' && req.method === 'GET') {
    const n8nUserFolder = process.env.N8N_USER_FOLDER || path.join(root, 'n8n', 'data');
    const dataDir = path.join(n8nUserFolder, '.n8n', 'database.sqlite');
    const installed = await access(dataDir).then(() => true).catch(() => false);
    let running = false;
    for (const candidate of [`http://127.0.0.1:${n8nPort}/healthz`, `http://127.0.0.1:${n8nPort}/rest/settings`]) {
      try { const response = await fetch(candidate, {signal: AbortSignal.timeout(800)}); if (response.ok || response.status === 401) {running = true; break;} } catch { /* n8n is optional */ }
    }
    return json(res, 200, {installed, running, port: n8nPort, editorUrl: `http://127.0.0.1:${n8nPort}`, webhookUrl: defaultWebhook});
  }
  if (url.pathname === '/api/templates' && req.method === 'GET') {
    return json(res, 200, {audioModes: AUDIO_MODES, stages: GENERATION_STAGES, n8nConfigured: true, templates: templates.filter(({id}) => AGENT_TEMPLATES.includes(id)).map(({id, name, description, category, behavior, aspectRatio, defaultBgMusic}) => ({id, name, description, category, behavior, aspectRatio, defaultBgMusic: defaultBgMusic ?? null}))});
  }
  if (url.pathname === '/api/generation' && req.method === 'POST') {
    return json(res, 202, {job: await startGeneration(await body(req))});
  }
  if (url.pathname === '/api/generation' && req.method === 'GET') {
    return json(res, 200, {jobs: await generationHistory()});
  }
  if (url.pathname === '/api/n8n/execution-failed' && req.method === 'POST') {
    // Called by the "Motion Agent · Error Handler" workflow (n8n Error Trigger).
    const event = await body(req);
    const job = generationJobs.find((item) => item.executionId && item.executionId === String(event.executionId));
    if (!job) return json(res, 404, {error: 'Không tìm thấy job cho execution này.'});
    if (job.status === 'running') {
      job.status = 'failed'; job.finishedAt = new Date().toISOString();
      appendGenerationLog(job, `n8n lỗi tại node "${event.node || '?'}": ${event.message || 'không rõ'}`);
    }
    return json(res, 200, {ok: true});
  }
  const pipelineMatch = url.pathname.match(/^\/api\/pipeline\/([^/]+)\/(artifact|voice|timeline|audio-finalize|render|approval)$/);
  if (pipelineMatch) return pipeline(req, res, pipelineMatch[1], pipelineMatch[2]);
  const approvalMatch = url.pathname.match(/^\/api\/generation\/([^/]+)\/approval$/);
  if (approvalMatch && req.method === 'POST') return decideApproval(res, approvalMatch[1], await body(req));
  const runnerMatch = url.pathname.match(/^\/api\/generation\/([^/]+)\/runner$/);
  if (runnerMatch && req.method === 'POST') {
    const parent = generationJobs.find((item) => item.id === runnerMatch[1]);
    if (!parent) return json(res, 404, {error: 'Generation parent job không tồn tại'});
    if (parent.provider !== 'n8n' || parent.status !== 'running') return json(res, 409, {error: 'Parent n8n job không còn chạy'});
    const input = await body(req);
    if (input.token !== parent.runnerToken) return json(res, 403, {error: 'Runner token không hợp lệ'});
    if (!parent.runnerStarted) {
      parent.runnerStarted = true;
      clearTimeout(parent.startupTimer);
      parent.executionId = String(input.executionId || '');
      parent.executionUrl = `http://127.0.0.1:${n8nPort}/workflow/motionDeskVideoGen/executions/${encodeURIComponent(parent.executionId)}`;
      parent.log.push('n8n đã khởi động local Codex runner.');
      startLocalGeneration(parent.input, parent);
      persistGenerationJobs();
    }
    return json(res, 202, {job: generationView(parent)});
  }
  const generationMatch = url.pathname.match(/^\/api\/generation\/([^/]+)(?:\/(event|jobs))?$/);
  if (generationMatch) {
    const job = generationJobs.find((item) => item.id === generationMatch[1]);
    if (!job) return json(res, 404, {error: 'Generation job không tồn tại'});
    if (generationMatch[2] === 'event' && req.method === 'POST') {
      const event = await body(req);
      if (typeof event.stage === 'string' && GENERATION_STAGES.includes(event.stage)) job.stage = event.stage;
      if (job.status !== 'running') return json(res, 409, {error: 'Job đã kết thúc.'});
      if (typeof event.status === 'string' && ['running', 'passed', 'failed'].includes(event.status)) job.status = event.status;
      if (job.status === 'passed' && !await stat(path.join(root, 'videos', job.slug, 'output/video.mp4')).then(info => info.size > 0).catch(() => false)) job.status = 'failed';
      if (typeof event.progress === 'number' && Number.isFinite(event.progress)) job.progress = Math.max(0, Math.min(100, event.progress));
      if (event.message) appendGenerationLog(job, String(event.message));
      await refreshGeneration(job);
      if (job.status === 'failed') job.progress = Math.min(99, job.progress || 0);
      if (job.status !== 'running') job.finishedAt = new Date().toISOString();
      persistGenerationJobs();
      return json(res, 200, {ok: true});
    }
    if (generationMatch[2] === 'jobs' && req.method === 'GET') return json(res, 200, {job: await refreshGeneration(job)});
    if (!generationMatch[2] && req.method === 'GET') return json(res, 200, {job: await refreshGeneration(job)});
  }
  if(url.pathname==='/api/projects' && req.method==='GET'){
    const projects=[];
    for(const entry of await readdir(path.join(root,'videos'),{withFileTypes:true}))if(entry.isDirectory())try{projects.push(await summary(entry.name));}catch{}
    projects.sort((a,b)=>Number(b.renderEnabled)-Number(a.renderEnabled));return json(res,200,{projects});
  }
  const parts=url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if(parts[1]!=='projects'||!parts[2])return json(res,404,{error:'Not found'});
  const slug=parts[2];assertSlug(slug);
  if(parts.length===3 && req.method==='GET')return json(res,200,await detail(slug));
  if(parts[3]==='jobs' && req.method==='GET')return json(res,200,{jobs:jobs.filter(j=>j.slug===slug).map(jobView)});
  if(parts[3]==='media' && ['GET','HEAD'].includes(req.method)){
    const {dir}=await specData(slug);
    if(parts.length!==6||!['output','ui-output'].includes(parts[4])||path.basename(parts[5])!==parts[5])throw new Error('Invalid media path');
    const files=await mediaFiles(slug,dir);
    if(!files.some(f=>f.url===url.pathname))return json(res,404,{error:'File chưa hoàn tất hoặc không tồn tại.'});
    return stream(req,res,await inside(dir,path.join(dir,parts[4],parts[5])));
  }
  if(req.method==='PUT' && parts.length===3){
    const data=await body(req);await authorized(slug);
    await exclusive(()=>saveMotion({root,slug,revision:data.revision,motion:data.motion,validators}));
    return json(res,200,await detail(slug));
  }
  if(req.method==='POST' && ['resolve','verify','still','render'].includes(parts[3]) && parts.length===4)return json(res,202,{job:await startJob(slug,parts[3],await body(req))});
  return json(res,404,{error:'Not found'});
}
const uiRoot=path.join(root,'ui');
const vite=await createViteServer({root:uiRoot,configFile:false,server:{middlewareMode:true,fs:{strict:true,allow:[uiRoot,path.join(root,'node_modules')],deny:['**/.env*','**/videos/**','**/public/**','**/scripts/**']}},appType:'spa',esbuild:{jsx:'automatic'}});
const server=createServer(async(req,res)=>{
  res.setHeader('x-content-type-options','nosniff');
  const allowed=new Set([`127.0.0.1:${port}`,`localhost:${port}`]);
  if(!allowed.has(req.headers.host)|| (req.headers.origin && ![...allowed].some(host=>req.headers.origin===`http://${host}`)))return json(res,403,{error:'Chỉ chấp nhận truy cập local cùng origin.'});
  try{
    const url=new URL(req.url,'http://127.0.0.1');
    if(url.pathname.startsWith('/api/'))return await api(req,res,url);
    vite.middlewares(req,res,()=>{res.statusCode=404;res.end();});
  }catch(error){json(res,error.status || 400,{error:error.message});}
});
async function listen(){
  while(true){
    try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.removeListener('error',reject);resolve();});});break;}
    catch(error){if(error.code!=='EADDRINUSE'||process.env.UI_PORT)throw error;port++;}
  }
  console.log(`Kinora Studio: http://127.0.0.1:${port}`);
}
await listen();
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{
  for(const job of jobs)job.child?.kill('SIGTERM');
  for(const job of generationJobs)job.child?.kill('SIGTERM');
  server.close();void Promise.all([vite.close(), persistGenerationJobs()]).finally(()=>process.exit(0));
});
