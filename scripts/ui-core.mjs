import {createHash, randomUUID} from 'node:crypto';
import {readFile, mkdir, writeFile, rename, realpath} from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';

export const ACTIVE_SLUG = '2026-10-01-bresenham-explained';
export const revisionOf = (raw) => createHash('sha256').update(raw).digest('hex');
export function assertSlug(slug) {
  if (typeof slug !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(slug)) throw new Error('Project không hợp lệ.');
}
export async function inside(root, file) {
  const [base, target] = await Promise.all([realpath(root), realpath(file)]);
  if (!target.startsWith(base + path.sep)) throw new Error('Đường dẫn nằm ngoài thư mục được phép.');
  return target;
}
export async function loadValidators(root) {
  const bundle = await build({stdin: {contents: 'export {resolveMotionCues} from "./src/motion/cues"; export {validateMotionVideo} from "./src/motion/qa";', resolveDir: root}, bundle: true, write: false, platform: 'node', format: 'esm', logLevel: 'silent'});
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
}
export function editableFields(beat) {
  return ['startFrame', 'anchor', ...(String(beat.sceneId) === '6' ? [] : ['durationInFrames']), ...(['candidates-enter', 'derive-expanded', 'derive-simplify'].includes(beat.id) ? ['easing'] : [])];
}
export function applyEdits(current, incoming, timeline, validators) {
  if (!incoming || incoming.version !== current.motion.version || !Array.isArray(incoming.beats) || incoming.beats.length !== current.motion.beats.length) throw new Error('Không được thêm/xóa hoặc đổi ID beat trong editor này.');
  const beats = current.motion.beats.map((original, index) => {
    const edited = incoming.beats[index];
    if (!edited || edited.id !== original.id) throw new Error('Không được đổi ID hoặc thứ tự beat.');
    const allowed = editableFields(original);
    for (const key of new Set([...Object.keys(original), ...Object.keys(edited)])) {
      if (!allowed.includes(key) && JSON.stringify(edited[key]) !== JSON.stringify(original[key])) throw new Error(`Không hỗ trợ sửa ${key} của ${original.id}.`);
    }
    if (original.anchor && !edited.anchor) throw new Error('Beat theo lời thoại cần giữ anchor.');
    return edited;
  });
  const motion = validators.resolveMotionCues({...current.motion, beats}, timeline, current.scenes, current.fps);
  const next = {...current, motion};
  validators.validateMotionVideo(next, timeline);
  // These named cues are state-machine boundaries, so their order is semantic.
  const find = (id) => motion.beats.find((beat) => beat.id === id)?.startFrame;
  if (find('decision-1-start') !== undefined) {
    const frames = Array.from({length: 7}, (_, index) => ['start','choose','pixel','update','settle'].map((phase) => find(`decision-${index + 1}-${phase}`))).flat();
    frames.push(find('simulation-complete'));
    if (frames.some((frame, i) => !Number.isInteger(frame) || (i > 0 && frame <= frames[i - 1]))) throw new Error('Các bước mô phỏng phải giữ thứ tự start → choose → pixel → update → settle.');
  }
  if (find('derive-expanded') !== undefined && find('derive-expanded') >= find('derive-simplify')) throw new Error('Công thức mở rộng phải xuất hiện trước bước rút gọn.');
  return next;
}
export async function saveMotion({root, slug, revision, motion, validators}) {
  assertSlug(slug);
  const dir = await inside(path.join(root, 'videos'), path.join(root, 'videos', slug));
  const file = await inside(dir, path.join(dir, 'spec.json'));
  const raw = await readFile(file, 'utf8');
  if (typeof revision !== 'string' || revision !== revisionOf(raw)) throw Object.assign(new Error('Spec đã thay đổi. Tải lại bản mới trước khi lưu.'), {status: 409});
  const current = JSON.parse(raw);
  const timelineFile = await inside(path.join(root, 'public'), path.join(root, 'public', slug, 'timeline.json'));
  const next = applyEdits(current, motion, JSON.parse(await readFile(timelineFile, 'utf8')), validators);
  const nextRaw = JSON.stringify(next, null, 2) + '\n';
  if (nextRaw === raw) return;
  const backupDir = path.join(dir, 'ui-backups');
  await mkdir(backupDir, {recursive: true});
  await inside(dir, backupDir);
  await writeFile(path.join(backupDir, `spec-${Date.now()}-${randomUUID()}.json`), raw, {flag: 'wx'});
  if (revisionOf(await readFile(file, 'utf8')) !== revision) throw Object.assign(new Error('Spec vừa thay đổi ở nơi khác. Hãy tải lại.'), {status: 409});
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, nextRaw, {flag: 'wx'});
  await rename(temporary, file);
}
export async function sourceIsActive(root, slug) {
  if (slug !== ACTIVE_SLUG) return false;
  const entry = await readFile(path.join(root, 'src/Root.tsx'), 'utf8');
  const content = await readFile(path.join(root, 'src/VideoContent.tsx'), 'utf8');
  return entry.includes(`const defaultSlug = '${slug}'`) && content.includes(`${slug}/spec.json`);
}
export function parseRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || size < 1) throw new Error('Invalid range');
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) throw new Error('Invalid range');
  return {start, end};
}
