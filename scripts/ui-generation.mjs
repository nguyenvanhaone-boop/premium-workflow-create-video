import {build} from 'esbuild';
import {access, readdir, stat} from 'node:fs/promises';
import path from 'node:path';
import {MAX_CONTENT_CHARS} from '../shared/brief-limit.mjs';

export const AUDIO_MODES = ['template', 'full', 'music', 'sfx', 'voice-only'];
export {MAX_CONTENT_CHARS};
export const VIDEO_OPTIONS = {
  aspect: ['9:16', '16:9', '1:1'],
  quality: ['720p', '1080p'],
  voice: ['Achird', 'Charon', 'Kore', 'Puck', 'Aoede', 'Sulafat', 'Despina', 'Zephyr', 'Orus', 'Iapetus'],
  duration: [30, 45, 60, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600],
};

/** Normalise user-chosen output options; unknown values fall back to safe defaults. */
export function validateVideoOptions(input = {}) {
  const pick = (key, fallback) => (VIDEO_OPTIONS[key].includes(input[key]) ? input[key] : fallback);
  return {aspect: pick('aspect', '9:16'), quality: pick('quality', '1080p'), voice: pick('voice', 'Achird'), duration: pick('duration', 45), music: input.music !== false};
}

export const GENERATION_STAGES = ['setup', 'planner', 'teller', 'review', 'audio', 'transcribe', 'spec', 'render'];

export async function isNonEmptyFile(file) {
  return stat(file).then((info) => info.isFile() && info.size > 0).catch(() => false);
}

export async function loadTemplates(root) {
  const bundled = await build({
    stdin: {
      contents: 'export {TEMPLATE_REGISTRY} from "./src/templates/registry.ts";',
      resolveDir: root,
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    logLevel: 'silent',
  });
  const module = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
  return module.TEMPLATE_REGISTRY;
}

// Bỏ dấu tiếng Việt thay vì xoá luôn ký tự: "Một video" -> "mot video".
export function removeVietnameseTones(text) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function deriveGenerationSlug(content, date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  const words = removeVietnameseTones(content)
    .toLocaleLowerCase('en-US')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .split('-')
    .filter(Boolean)
    .slice(0, 8)
    .join('-');
  return `${day}-${words || 'video'}`;
}

export function validateGenerationInput(input, templates) {
  const content = typeof input?.content === 'string' ? input.content.trim() : '';
  if (content.length < 20) throw new Error('Content cần ít nhất 20 ký tự để tạo video.');
  if (content.length > MAX_CONTENT_CHARS) {
    throw new Error(`Content tối đa ${MAX_CONTENT_CHARS.toLocaleString('vi-VN')} ký tự (${MAX_CONTENT_CHARS}); đã nhận ${content.length} ký tự sau khi loại bỏ khoảng trắng đầu/cuối.`);
  }
  const templateId = typeof input?.templateId === 'string' && input.templateId ? input.templateId : 'news/tech-dark';
  const template = templates.find((item) => item.id === templateId);
  if (!template) throw new Error(`Template không tồn tại: ${templateId}`);
  const audioMode = input?.audioMode === undefined || input.audioMode === '' ? 'template' : input.audioMode;
  if (!AUDIO_MODES.includes(audioMode)) throw new Error(`Audio mode phải là: ${AUDIO_MODES.join(', ')}`);
  return {content, templateId, template, audioMode, options: validateVideoOptions(input?.options), slug: deriveGenerationSlug(content)};
}

export async function assertGenerationSlugAvailable(root, slug) {
  const target = path.join(root, 'videos', slug);
  if (await access(target).then(() => true).catch(() => false)) throw new Error(`Project đã tồn tại: videos/${slug}`);
  return slug;
}

/** Keep failed/superseded projects readable while allowing the same brief to run again. */
export async function nextAvailableGenerationSlug(root, slug) {
  if (!await access(path.join(root, 'videos', slug)).then(() => true).catch(() => false)) return slug;
  for (let attempt = 2; attempt <= 9999; attempt++) {
    const candidate = `${slug}-${attempt}`;
    if (!await access(path.join(root, 'videos', candidate)).then(() => true).catch(() => false)) return candidate;
  }
  throw new Error(`Không tìm được mã project trống cho: ${slug}`);
}

export async function generationStatus(root, slug) {
  const spec = path.join(root, 'videos', slug, 'spec.json');
  const video = path.join(root, 'videos', slug, 'output', 'video.mp4');
  const specExists = await isNonEmptyFile(spec);
  const outputReady = await isNonEmptyFile(video);
  return {specExists, outputReady};
}

export function generationStageFromLog(line) {
  const match = String(line).trim().match(/^\[motion-stage:(setup|planner|teller|review|audio|transcribe|spec|render)\]$/);
  return match?.[1] || null;
}

export async function generationEvidence(root, job) {
  const files = await projectArtifacts(root, job.slug);
  const exists = relative => Boolean(files[relative]?.size);
  const base = `videos/${job.slug}`;
  const completedStages = [];
  if (exists(`${base}/context.txt`)) completedStages.push('setup');
  if (exists(`${base}/plan.json`)) completedStages.push('planner');
  if (exists(`${base}/script/script.json`)) completedStages.push('teller');
  if (job.approval?.status === 'approved') completedStages.push('review');
  if (exists(`public/${job.slug}/voice.mp3`)) completedStages.push('audio');
  if (exists(`public/${job.slug}/timeline.json`)) completedStages.push('transcribe');
  if (exists(`${base}/spec.json`)) completedStages.push('spec');
  if (job.status === 'passed' && exists(`${base}/output/video.mp4`)) completedStages.push('render');
  const stage = job.status === 'passed' ? 'render' : job.stageSource === 'marker' ? job.stage
    : GENERATION_STAGES.find(item => !completedStages.includes(item)) || 'render';
  return {completedStages, stage, stageSource: job.stageSource === 'marker' ? 'marker' : 'artifacts',
    progress: Math.round(completedStages.length / GENERATION_STAGES.length * 100), resumable: canResume(job)};
}

/** A failed or interrupted run can continue from the voice step once its script was approved. */
export function canResume(job) {
  return ['failed', 'interrupted'].includes(job.status) && job.approval?.status === 'approved'
    && Array.isArray(job.approval.script?.scenes) && job.approval.script.scenes.length > 0 && !job.resumedBy;
}

/** Indexes of long-video audio parts whose voice and word timestamps are both saved. */
export async function completedAudioParts(root, slug) {
  const folder = path.join(root, 'public', slug, 'parts');
  const done = [];
  for (const entry of await readdir(folder, {withFileTypes: true}).catch(() => [])) {
    if (!entry.isDirectory() || !/^\d{4}$/.test(entry.name)) continue;
    const saved = await Promise.all(['voice.mp3', 'timeline.json'].map((file) => stat(path.join(folder, entry.name, file)).then((info) => info.size > 0).catch(() => false)));
    if (saved.every(Boolean)) done.push(Number(entry.name));
  }
  return done.sort((a, b) => a - b);
}

export function isN8nWebhook(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
}

export async function projectArtifacts(root, slug) {
  const files = {};
  for (const relative of [
    `videos/${slug}/context.txt`,
    `videos/${slug}/plan.json`,
    `videos/${slug}/script/script.json`,
    `videos/${slug}/audio.txt`,
    `videos/${slug}/spec.json`,
    `videos/${slug}/output/video.mp4`,
    `public/${slug}/voice.mp3`,
    `public/${slug}/timeline.json`,
  ]) {
    files[relative] = await stat(path.join(root, relative)).then((info) => ({size: info.size, modifiedAt: info.mtimeMs})).catch(() => null);
  }
  return files;
}
