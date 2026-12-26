// Pipeline API used by the n8n "Motion Agent" workflow. n8n owns the agent
// logic (planning, writing, critique, TTS/STT calls, spec); Motion Desk only
// persists artifacts, converts audio, renders and relays human approval.
import {spawn} from 'node:child_process';
import {mkdir, readFile, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {MOTION_TEMPLATES, validateMotionVisual} from './ui-motion.mjs';

export const AGENT_TEMPLATES = ['news/tech-dark', 'news/tech-light', 'news/current-affairs-dark', 'news/current-affairs-light', 'news/health-briefing-light', ...MOTION_TEMPLATES];

const ARTIFACTS = {
  context: (slug) => `videos/${slug}/context.txt`,
  plan: (slug) => `videos/${slug}/plan.json`,
  script: (slug) => `videos/${slug}/script/script.json`,
  critic: (slug) => `videos/${slug}/critic.json`,
  spec: (slug) => `videos/${slug}/spec.json`,
};

export async function writeArtifact(root, slug, name, data) {
  const relative = ARTIFACTS[name]?.(slug);
  if (!relative) throw new Error(`Artifact không hợp lệ: ${name}`);
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), {recursive: true});
  await writeFile(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  return relative;
}

function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-v', 'error', '-y', ...args], {stdio: ['pipe', 'ignore', 'pipe']});
    let err = '';
    child.stderr.on('data', (chunk) => { err += chunk; });
    child.once('error', reject);
    child.once('close', (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg lỗi: ${err.trim()}`)));
    child.stdin.end(input);
  });
}

/** Gemini TTS returns raw PCM (audio/L16;rate=24000) or WAV depending on the model; other providers return mp3. */
export async function saveVoice(root, slug, {audioBase64, mimeType = ''}) {
  if (typeof audioBase64 !== 'string' || audioBase64.length < 100) throw new Error('Thiếu audioBase64.');
  const audio = Buffer.from(audioBase64, 'base64');
  const dir = path.join(root, 'public', slug);
  await mkdir(dir, {recursive: true});
  const output = path.join(dir, 'voice.mp3');
  if (/L16|pcm/i.test(mimeType)) {
    const rate = Number(mimeType.match(/rate=(\d+)/)?.[1] || 24000);
    await ffmpeg(['-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', 'pipe:0', '-codec:a', 'libmp3lame', '-b:a', '128k', output], audio);
  } else if (/wav/i.test(mimeType)) {
    await ffmpeg(['-i', 'pipe:0', '-codec:a', 'libmp3lame', '-b:a', '128k', output], audio);
  } else {
    await writeFile(output, audio);
  }
  const info = await stat(output);
  return {path: `public/${slug}/voice.mp3`, bytes: info.size};
}

/** Normalise a Groq/OpenAI verbose_json transcription into the timeline.json contract. */
export async function saveTimeline(root, slug, transcript) {
  const words = (transcript.words || []).map((w) => ({word: String(w.word).trim(), start: Number(w.start), end: Number(w.end)})).filter((w) => w.word);
  const segments = (transcript.segments || []).map((s) => ({start: Number(s.start), end: Number(s.end), text: String(s.text).trim()}));
  if (!words.length) throw new Error('Transcript không có word timestamps (cần timestamp_granularities words).');
  const duration = Number(transcript.duration) || words[words.length - 1].end;
  const timeline = {duration, segments, words};
  await writeFile(path.join(root, 'public', slug, 'timeline.json'), JSON.stringify(timeline, null, 2));
  return {duration, words: words.length, segments: segments.length};
}

export function validateAutoSpec(spec, slug) {
  const errors = [];
  if (!spec || typeof spec !== 'object') return ['Spec không phải object.'];
  if (!AGENT_TEMPLATES.includes(spec.templateId)) errors.push(`templateId phải thuộc: ${AGENT_TEMPLATES.join(', ')}`);
  if (spec.slug !== slug) errors.push('slug không khớp job.');
  if (!Array.isArray(spec.scenes) || spec.scenes.length < 2) errors.push('Cần ít nhất 2 scene.');
  let cursor = 0;
  for (const [i, scene] of (spec.scenes || []).entries()) {
    if (!['hook', 'body', 'ending'].includes(scene.type)) errors.push(`scene ${i}: type không hợp lệ`);
    if (MOTION_TEMPLATES.includes(spec.templateId)) for (const problem of validateMotionVisual(scene.motion)) errors.push(`scene ${i}: ${problem}`);
    else if (!scene[scene.type]) errors.push(`scene ${i}: thiếu object ${scene.type}`);
    if (scene.illustration !== undefined && !['none', 'scanline'].includes(scene.illustration?.type)) errors.push(`scene ${i}: illustration không hợp lệ`);
    if (scene.source !== undefined && (typeof scene.source !== 'string' || !scene.source || scene.source.length > 80)) errors.push(`scene ${i}: source phải là chuỗi 1–80 ký tự`);
    if (!Number.isInteger(scene.durationFrames) || scene.durationFrames < 1) errors.push(`scene ${i}: durationFrames không hợp lệ`);
    if (scene.startFrame !== cursor) errors.push(`scene ${i}: startFrame phải là ${cursor}`);
    cursor += scene.durationFrames || 0;
  }
  if (spec.totalFrames !== cursor) errors.push(`totalFrames phải bằng ${cursor}`);
  return errors;
}

/**
 * Longest a render may run: 8× the video length, at least 20 minutes. Override with
 * RENDER_TIMEOUT_MS. On the 4-thread production VM a 111-second 1080p video took about 6 minutes
 * to draw and 5 more to encode (medium preset), past the old 4×/10-minute limit.
 */
export function renderTimeoutMs(spec, env = process.env) {
  if (Number(env.RENDER_TIMEOUT_MS) > 0) return Number(env.RENDER_TIMEOUT_MS);
  const seconds = (Number(spec?.totalFrames) || 0) / (Number(spec?.fps) || 30);
  return Math.max(20 * 60_000, Math.ceil(seconds * 8) * 1000);
}

/**
 * Tracks a render process on job.render and kills it after timeoutMs, so a hung
 * Remotion cannot hold the one-job-at-a-time lock until n8n's 24-hour limit.
 */
/**
 * Kills a render and everything it started. Remotion runs Chrome as child processes; killing
 * only the node process left Chrome running (seen in production, eating CPU for hours), so
 * renders are spawned detached, as the leader of their own process group, and the whole group
 * is killed.
 */
export function killRender(child, signal = 'SIGKILL') {
  if (!child?.pid) return;
  try { process.kill(-child.pid, signal); } catch { child.kill?.(signal); }
}

export function superviseRender(child, job, output, timeoutMs) {
  job.child = child;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; killRender(child); }, timeoutMs);
  timer.unref?.();
  child.once('error', error => {clearTimeout(timer); job.render = {...job.render, status: 'failed', error: error.message};});
  let tail = '';
  const keep = (chunk) => { tail = (tail + chunk).slice(-2000); };
  child.stdout?.on('data', keep);
  child.stderr?.on('data', keep);
  return new Promise((resolve) => child.once('close', async (code) => {
    clearTimeout(timer);
    delete job.child;
    // Chrome may outlive Remotion (crash, kill); never leave the group behind.
    try { process.kill(-child.pid, 'SIGKILL'); } catch {}
    const ok = !timedOut && code === 0 && await stat(output).then((info) => info.size > 0).catch(() => false);
    const error = ok ? undefined : timedOut
      ? `Render quá thời gian (${Math.round(timeoutMs / 60_000)} phút) nên đã bị dừng.`
      : tail.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').trim().split('\n').slice(-5).join('\n');
    job.render = {...job.render, status: ok ? 'passed' : 'failed', finishedAt: new Date().toISOString(), error};
    resolve(job.render);
  }));
}

// Encoding took almost as long as drawing the frames with x264's default "medium"; "veryfast"
// encodes several times faster for a slightly larger file at the same CRF.
const RENDER_X264_PRESET = 'veryfast';

export async function startRender(root, slug, job) {
  const spec = JSON.parse(await readFile(path.join(root, ARTIFACTS.spec(slug)), 'utf8'));
  const errors = validateAutoSpec(spec, slug);
  if (errors.length) throw new Error(`Spec không hợp lệ: ${errors.join('; ')}`);
  const dir = path.join(root, 'videos', slug);
  await mkdir(path.join(dir, 'output'), {recursive: true});
  const propsFile = path.join(dir, 'render-props.json');
  await writeFile(propsFile, JSON.stringify({slug, spec}));
  const output = path.join(dir, 'output', 'video.mp4');
  // 16:9 and 1:1 are composed natively (src/spec-video/Frames.tsx), not re-framed.
  const {quality = '1080p'} = spec.output || {};
  // The templates compose at 1080×1920; 720p renders the same composition at 2/3 scale.
  const scale = quality === '720p' ? 2 / 3 : 1;
  job.render = {status: 'running', startedAt: new Date().toISOString()};
  const child = spawn(process.execPath, ['node_modules/@remotion/cli/remotion-cli.js', 'render', 'src/spec-video/index.ts', 'SpecVideo', output, `--props=${propsFile}`, '--codec=h264', '--audio-codec=aac', `--x264-preset=${RENDER_X264_PRESET}`, `--scale=${scale}`], {cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'], detached: true});
  void superviseRender(child, job, output, renderTimeoutMs(spec));
  return job.render;
}
