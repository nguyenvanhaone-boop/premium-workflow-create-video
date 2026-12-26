// Ownership, size and event logging of the generated n8n workflows (course requirement: every
// member owns three substantial workflows), plus the behaviour of the checks those workflows run.
import {describe, expect, it} from 'vitest';
import {readFile} from 'node:fs/promises';
import {validateAutoSpec} from './ui-pipeline.mjs';
import {byId, nodesOf, workflows} from './n8n-workflows.test-helper.js';

const read = (file) => readFile(new URL(file, import.meta.url), 'utf8');
const overview = JSON.parse(await read('../n8n/motion-agent-overview.json'));
const doc = await read('../docs/PHAN-CONG-LUONG-N8N.md');

// The IDs other code depends on (00 calls the others by ID, Kinora links runs to motionAgentPipeline).
const OWNERSHIP = {
  motionAgentPipeline: ['00', 'Hảo'], kinora05Approval: ['05', 'Hảo'], motionAgentErrors: ['13', 'Hảo'],
  kinora01Intake: ['01', 'Thái'], kinora02Research: ['02', 'Thái'], kinora03Write: ['03', 'Thái'],
  kinora04Review: ['04', 'Lâm'], kinora06Voice: ['06', 'Lâm'], kinora07Captions: ['07', 'Lâm'],
  kinora08Timing: ['08', 'Duy'], kinora09Media: ['09', 'Duy'], kinora10Director: ['10', 'Duy'],
  kinora11Spec: ['11', 'Khang'], kinora12Render: ['12', 'Khang'], kinora14Progress: ['14', 'Khang'],
  kinora15Ingest: ['15', 'Thái'],
};
const CODES = {
  motionAgentPipeline: '00-orchestrator', kinora01Intake: '01-intake', kinora02Research: '02-research', kinora03Write: '03-write',
  kinora04Review: '04-review', kinora05Approval: '05-approval', kinora06Voice: '06-voice', kinora07Captions: '07-captions',
  kinora08Timing: '08-timing', kinora09Media: '09-media', kinora10Director: '10-director', kinora11Spec: '11-spec',
  kinora12Render: '12-render', motionAgentErrors: '13-errors', kinora14Progress: '14-progress', kinora15Ingest: '15-ingest',
};
const isNote = (n) => n.type === 'n8n-nodes-base.stickyNote';
const steps = (w) => w.nodes.filter((n) => !isNote(n));
const pgNodes = (w) => w.nodes.filter((n) => n.type === 'n8n-nodes-base.postgres');
// Event-log nodes; the one other Postgres node is 15's fixed clean-up query (tested below).
const logNodes = (w) => pgNodes(w).filter((n) => n.parameters.operation === 'insert');

/** Runs a Code node with $json and named node outputs (refs), like n8n would. */
const run = (id, name, refs = {}, json = {}) => new Function('$json', '$', nodesOf(id)[name].parameters.jsCode)(json, (ref) => {
  if (!(ref in refs)) throw new Error(`unexpected reference to ${ref}`);
  return {first: () => ({json: refs[ref]}), last: () => ({json: refs[ref]}), isExecuted: true};
})[0].json;

describe('workflow ownership', () => {
  it('ships the 16 pipeline workflows with unchanged IDs, plus the view-only overview', () => {
    expect(workflows.map((w) => w.id).sort()).toEqual(Object.keys(OWNERSHIP).sort());
    expect(overview.id).toBe('kinoraOverview');
    expect(overview.active).toBe(false);
    // 00 is the only one active in the JSON; the import publishes every one of the 16.
    expect(workflows.filter((w) => w.active).map((w) => w.id)).toEqual(['motionAgentPipeline']);
    expect(overview.nodes.some((n) => /trigger/i.test(n.type) && !n.disabled)).toBe(false);
  });

  it('names the owner in every workflow name, tag and top-left note', () => {
    for (const w of workflows) {
      const [no, owner] = OWNERSHIP[w.id];
      expect(w.name, w.id).toMatch(new RegExp(`^Kinora · ${no} .+ — ${owner}$`));
      expect(w.tags.map((t) => t.name), w.name).toEqual(['kinora', owner]);
      const about = w.nodes.find((n) => n.name === 'About');
      expect(about.parameters.content, w.name).toContain(`**Phụ trách:** ${owner}`);
      for (const label of ['Mục đích', 'Vào', 'Ra', 'Được gọi bởi', 'Gọi tới']) expect(about.parameters.content, `${w.name}: ${label}`).toContain(`**${label}:**`);
      // Top-left: no node starts above or left of the note.
      for (const n of w.nodes.filter((m) => m !== about)) {
        expect(n.position[0], `${w.name} → ${n.name}`).toBeGreaterThanOrEqual(about.position[0]);
        expect(n.position[1], `${w.name} → ${n.name}`).toBeGreaterThanOrEqual(about.position[1]);
      }
    }
  });

  it('gives each of the five members at least three workflows', () => {
    const owned = {};
    for (const w of workflows) (owned[w.name.split(' — ')[1]] ??= []).push(w.name.match(/· (\d\d)/)[1]);
    for (const list of Object.values(owned)) list.sort();
    expect(owned).toEqual({Hảo: ['00', '05', '13'], Thái: ['01', '02', '03', '15'], Lâm: ['04', '06', '07'], Duy: ['08', '09', '10'], Khang: ['11', '12', '14']});
  });

  it('keeps every workflow substantial: at least 8 nodes besides sticky notes', () => {
    for (const w of workflows) expect(steps(w).length, w.name).toBeGreaterThanOrEqual(8);
  });

  it('colours each workflow of the overview by its owner and lists every member', () => {
    const notes = overview.nodes.filter(isNote);
    for (const [owner] of Object.entries({Hảo: 1, Thái: 1, Lâm: 1, Duy: 1, Khang: 1})) {
      const legend = notes.find((n) => n.name === `Owner ${owner}`);
      expect(legend, owner).toBeDefined();
      const flows = notes.filter((n) => /^Flow \d\d$/.test(n.name) && n.parameters.content.endsWith(`· ${owner}`));
      expect(flows.length, owner).toBe({Hảo: 2, Thái: 4}[owner] ?? 3); // 00 is drawn as the arrows and gates between the boxes
      for (const f of flows) expect(f.parameters.color, f.name).toBe(legend.parameters.color);
    }
  });

  it('documents every workflow with its owner and node count', () => {
    for (const w of workflows) {
      const [no, owner] = OWNERSHIP[w.id];
      const row = doc.split('\n').find((line) => line.startsWith(`| ${owner} | ${no} |`));
      expect(row, w.name).toBeDefined();
      expect(row.split('|').map((cell) => cell.trim())[5], w.name).toBe(String(steps(w).length));
    }
  });
});

describe('event log in Postgres', () => {
  it('writes events from every workflow that must log, through the shared credential', () => {
    for (const id of ['kinora01Intake', 'kinora05Approval', 'kinora08Timing', 'kinora09Media', 'kinora11Spec', 'motionAgentErrors', 'kinora14Progress']) {
      expect(pgNodes(byId[id]).length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('only inserts into pipeline_events with parameters, and never stops a run when the database fails', () => {
    const all = [...workflows, overview].flatMap((w) => logNodes(w).map((n) => ({w, n})));
    expect(all.length).toBeGreaterThan(30);
    for (const {w, n} of all) {
      const where = `${w.name} → ${n.name}`;
      expect(n.credentials, where).toEqual({postgres: {id: 'kinoraPostgres', name: 'Kinora Postgres'}});
      expect(n.onError, where).toBe('continueRegularOutput');
      expect(n.executeOnce, where).toBe(true);
      expect(n.parameters.operation, where).toBe('insert');
      expect(n.parameters.query, where).toBeUndefined();
      expect(n.parameters.table.value, where).toBe('pipeline_events');
      const row = n.parameters.columns.value;
      expect(['info', 'warn', 'error'], where).toContain(row.level);
      expect(row.message, where).toMatch(/^=\{\{ String\(/);
      expect(Object.keys(row).every((column) => ['job_id', 'workflow', 'owner', 'stage', 'level', 'message', 'node'].includes(column)), where).toBe(true);
      if (w.id !== overview.id) {
        expect(row.workflow, where).toBe(CODES[w.id]);
        expect(row.owner, where).toBe(OWNERSHIP[w.id][1]);
      }
    }
  });

  it('never reads $json right after a log node, whose output is the insert result or its error', () => {
    for (const w of workflows) for (const n of pgNodes(w)) {
      for (const edge of (w.connections[n.name]?.main || []).flat()) {
        const next = w.nodes.find((m) => m.name === edge.node);
        expect(JSON.stringify(next.parameters), `${w.name}: ${n.name} → ${next.name}`).not.toContain('$json');
      }
    }
  });
});

describe('checks inside the workflows', () => {
  it('14 maps a stage to its progress, drops what Kinora would ignore and skips a report it cannot send', () => {
    const progress = (data, job = {callbackUrl: 'http://k/event', runnerToken: 't'}) => run('kinora14Progress', 'Chuẩn hoá tiến độ', {Start: {job, data}});
    expect(progress({stage: 'audio', message: '  Gemini   TTS  '})).toMatchObject({payload: {stage: 'audio', progress: 55, message: 'Gemini TTS'}, canSend: true, warnings: []});
    expect(progress({stage: 'render', progress: 40, status: 'passed'}).payload).toEqual({stage: 'render', progress: 100, status: 'passed'});
    const odd = progress({stage: 'dance', progress: 140, status: 'done'});
    expect(odd.payload).toEqual({progress: 100});
    expect(odd.warnings).toHaveLength(3);
    expect(progress({stage: 'spec'}, {})).toMatchObject({canSend: false, reason: 'thiếu callbackUrl, runnerToken'});
  });

  it('05 tells approval, rewrite, timeout and the rewrite cap apart', () => {
    const decide = (body, attempt = 2) => run('kinora05Approval', 'Đọc quyết định', {'Chuẩn bị bản duyệt': {attempt}}, body === undefined ? {} : {body});
    expect(decide({decision: 'approve'})).toMatchObject({outcome: 'approve', approved: true, feedback: ''});
    expect(decide({decision: 'reject', feedback: ' Ngắn hơn '})).toMatchObject({outcome: 'reject', approved: false, feedback: 'Người duyệt yêu cầu: Ngắn hơn'});
    expect(decide(undefined).outcome).toBe('timeout');
    expect(decide({decision: 'reject'}, 8).outcome).toBe('too-many');
    expect(() => run('kinora05Approval', 'Chuẩn bị bản duyệt', {Start: {data: {script: {title: 'T', scenes: []}}}})).toThrow('trống');
  });

  it('08 lengthens a scene that flashes by with frames from its neighbour', () => {
    const scene = (startFrame, durationFrames) => ({type: 'body', narration: 'x', startFrame, durationFrames, audioSegment: {start: 0, end: 0, text: 'x'}});
    const adjusted = run('kinora08Timing', 'Điều chỉnh cảnh ngắn/dài', {'Compute Scene Timing': {scenes: [scene(0, 90), scene(90, 20), scene(110, 700)], totalFrames: 810, duration: 27}});
    expect(adjusted.scenes.map((s) => [s.startFrame, s.durationFrames])).toEqual([[0, 90], [90, 36], [126, 684]]);
    expect(adjusted.scenes[2].audioSegment).toMatchObject({start: 4.2, end: 27});
    expect(adjusted.adjusted).toHaveLength(1);
    expect(adjusted.long).toEqual(['cảnh 3 dài 23s']);
    expect(adjusted.tooShort).toEqual([]);
    const stuck = run('kinora08Timing', 'Điều chỉnh cảnh ngắn/dài', {'Compute Scene Timing': {scenes: [scene(0, 10), scene(10, 36)], totalFrames: 46, duration: 1.5}});
    expect(stuck.tooShort).toEqual(['cảnh 1 (10 khung hình)']);
    const transcript = run('kinora08Timing', 'Kiểm tra transcript', {Start: {data: {script: {scenes: [{narration: 'a b'}]}, timeline: {words: []}}}});
    expect(transcript.errors).toContain('STT không trả về word timestamps');
  });

  it('09 counts the scenes left without a picture, also when the search failed', () => {
    const queries = [{scene: 0}, {scene: 2}, {scene: 4}];
    const check = (response) => run('kinora09Media', 'Kiểm tra ảnh từng cảnh', {'Fetch Media': response, 'Chọn cảnh cần ảnh': {queries}});
    expect(check({media: {0: {src: 'a'}, 4: {src: 'b'}}, misses: ['scene 2']})).toMatchObject({found: 2, missing: [2], failed: false});
    expect(check({error: {message: 'timeout'}})).toMatchObject({media: {}, found: 0, missing: [0, 2, 4], failed: true, error: 'timeout'});
  });

  it('11 refuses mismatched inputs and checks the spec with the rules Kinora renders by', () => {
    const job = {templateId: 'news/tech-dark', slug: 'demo', today: '23/10/2026', options: {aspect: '16:9', quality: '1080p', voice: 'Achird', music: false}};
    const timing = {totalFrames: 60, scenes: [
      {type: 'hook', startFrame: 0, durationFrames: 30, audioSegment: {start: 0, end: 1, text: 'a'}},
      {type: 'ending', startFrame: 30, durationFrames: 30, audioSegment: {start: 1, end: 2, text: 'b'}},
    ]};
    const visuals = [{headline: 'Một {hai}', text: 'a', badge: 'analysis', tags: []}, {headline: 'Ba', text: 'b', badge: 'ending', tags: []}];
    const inputs = (data) => run('kinora11Spec', 'Kiểm tra dữ liệu đầu vào', {Start: {job, data}});
    expect(inputs({timing, visuals, media: {}, title: 'Demo'}).errors).toEqual([]);
    expect(inputs({timing, visuals: visuals.slice(1), media: {}, title: 'Demo'}).errors).toEqual(['Director trả về 1 cảnh, cần 2']);
    const {spec} = run('kinora11Spec', 'Assemble & Validate Spec', {Start: {job, data: {timing, visuals, media: {}, title: 'Demo'}}});
    const check = (s) => run('kinora11Spec', 'Kiểm tra spec', {'Assemble & Validate Spec': {spec: s}, Start: {job}});
    expect(check(spec)).toMatchObject({errors: [], scenes: 2, seconds: 2});
    const broken = {...spec, totalFrames: 61, scenes: [{...spec.scenes[0], type: 'intro'}, spec.scenes[1]]};
    expect(check(broken).errors).toEqual(validateAutoSpec(broken, 'demo'));
    expect(check(broken).errors).toContain('scene 0: type không hợp lệ');
    expect(check(broken).errors).toContain('totalFrames phải bằng 60');
  });

  it('13 classifies a failure before telling Kinora', () => {
    const classify = (error, lastNodeExecuted = '04 Kiểm duyệt') => run('motionAgentErrors', 'Phân loại lỗi', {}, {execution: {id: 7, lastNodeExecuted, error}, workflow: {name: 'Kinora · 00 Điều phối — Hảo'}});
    expect(classify({message: 'Too Many Requests', httpCode: '429'})).toMatchObject({kind: 'quota', executionId: '7', node: '04 Kiểm duyệt'});
    expect(classify({message: 'timeout of 180000ms exceeded'}).kind).toBe('timeout');
    expect(classify({message: 'Hết thời gian chờ duyệt kịch bản.'}).kind).toBe('timeout');
    expect(classify({message: 'Forbidden - perhaps check your credentials?', description: 'Runner token không hợp lệ', httpCode: '403'}).kind).toBe('kinora');
    expect(classify({message: 'Spec không hợp lệ: scene 0: type không hợp lệ'}).kind).toBe('stopped');
    expect(classify({message: 'Cannot read properties of undefined'})).toMatchObject({kind: 'node', label: 'Lỗi node n8n'});
    // The request to Kinora keeps its contract: {executionId, node, message}.
    expect(nodesOf('motionAgentErrors')['Mark Job Failed'].parameters.url).toMatch(/\/api\/n8n\/execution-failed$/);
    expect(nodesOf('motionAgentErrors')['Mark Job Failed'].parameters.jsonBody).toContain('{executionId: ');
  });
});
