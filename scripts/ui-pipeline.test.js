import {describe, expect, it} from 'vitest';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {renderTimeoutMs, superviseRender, validateAutoSpec} from './ui-pipeline.mjs';
import {allNodes, byId, nodesOf, workflows} from './n8n-workflows.test-helper.js';

const spec = nodesOf('kinora11Spec');
const director = nodesOf('kinora10Director');
const runCode = (node, json, refs) => new Function('$json', '$', node.parameters.jsCode)(json, (ref) => ({first: () => ({json: refs[ref]}), last: () => ({json: refs[ref]})}));

const job = {templateId: 'news/tech-dark', slug: 'demo', today: '23/10/2026', options: {aspect: '16:9', quality: '1080p', voice: 'Achird', music: false}};
const timing = {totalFrames: 90, scenes: [
  {type: 'hook', startFrame: 0, durationFrames: 30, audioSegment: {start: 0, end: 1, text: 'a'}},
  {type: 'body', startFrame: 30, durationFrames: 30, audioSegment: {start: 1, end: 2, text: 'b'}},
  {type: 'ending', startFrame: 60, durationFrames: 30, audioSegment: {start: 2, end: 3, text: 'c'}},
]};
const visual = (extra = {}) => ({headline: 'Tiêu đề {nhấn}', text: 'Tóm tắt', badge: 'analysis', tags: [], stat: null, ...extra});

describe('lecture slides', () => {
  const lecture = {...job, templateId: 'motion/lecture', options: {...job.options, aspect: '9:16'}};
  const assemble = (j, visuals) => runCode(spec['Assemble & Validate Spec'], {}, {Start: {job: j, data: {timing, visuals, media: {}, title: 'Demo'}}})[0].json.spec;

  it('carries the topic label and each scene source into the spec', () => {
    const built = assemble(lecture, [
      visual({kind: 'title', kicker: '  Bresenham  '}),
      visual({kind: 'steps', source: 'CG.3 – 2D Graphics · trang 12', items: [{label: 'Một'}, {label: 'Hai'}]}),
      visual({kind: 'title', source: '   '}),
    ]);
    expect(built.video.kicker).toBe('Bresenham');
    expect(built.scenes.map((s) => s.source)).toEqual([undefined, 'CG.3 – 2D Graphics · trang 12', undefined]);
    expect(validateAutoSpec(built, 'demo')).toEqual([]);
  });

  it('leaves both out when the Director gives none, and news scenes never carry a source', () => {
    expect(assemble(lecture, [visual(), visual(), visual()]).video).not.toHaveProperty('kicker');
    expect(assemble(job, [visual({source: 'x · trang 1'}), visual(), visual()]).scenes[0]).not.toHaveProperty('source');
  });

  it('offers source and kicker as optional Director fields and rejects a bad source', () => {
    const items = JSON.parse(director['Visual Schema'].parameters.inputSchema).properties.scenes.items;
    expect(items.properties).toHaveProperty('source');
    expect(items.properties).toHaveProperty('kicker');
    expect(items.required).not.toContain('source');
    // Diagrams: the kind, the element types and the grid are on offer, and the rules explain them.
    expect(items.properties.kind.enum).toContain('diagram');
    expect(items.properties.items.items.properties.type.enum).toEqual(['point', 'cell', 'text', 'line', 'arrow', 'measure', 'box', 'polygon', 'square']);
    expect(items.properties).toHaveProperty('grid');
    expect(director['Director Agent'].parameters.text).toContain('- diagram:');
    // Formulas and rules, with their own fields.
    expect(items.properties.kind.enum).toEqual(expect.arrayContaining(['formula', 'rule']));
    expect(Object.keys(items.properties)).toEqual(expect.arrayContaining(['lines', 'result', 'subject', 'cases']));
    expect(director['Director Agent'].parameters.text).toContain('KHÔNG dùng LaTeX');
    const built = assemble(lecture, [visual(), visual(), visual()]);
    built.scenes[0].source = 'x'.repeat(81);
    expect(validateAutoSpec(built, 'demo')).toEqual(['scene 0: source phải là chuỗi 1–80 ký tự']);
  });
});

describe('entertainment and real people', () => {
  const media = nodesOf('kinora09Media');
  const queries = (visuals) => JSON.parse(new Function('$', `return ${media['Fetch Media'].parameters.jsonBody.slice(3, -2)}`)(() => ({first: () => ({json: {data: {visuals}}})}))).queries;

  /** The Director prompt n8n would build for a template, from the node's expression. */
  const directorPrompt = (templateId) => {
    const expression = director['Director Agent'].parameters.text.replace(/^=\{\{/, '').replace(/\}\}$/, '');
    const $ = (name) => ({first: () => ({json: name === 'Start' ? {job: {templateId}, data: {}} : {scenes: [{type: 'hook', narration: 'x'}]}})});
    return new Function('$', `return ${expression}`)($);
  };

  it('offers the photo kind and a person field, and adds the pop rules only for motion/pop', () => {
    const items = JSON.parse(director['Visual Schema'].parameters.inputSchema).properties.scenes.items;
    expect(items.properties.kind.enum).toContain('photo');
    expect(items.properties).toHaveProperty('person');
    const text = director['Director Agent'].parameters.text;
    expect(text).toContain('- photo:');
    expect(text).toContain('KHÔNG BAO GIỜ vẽ');
    expect(directorPrompt('motion/pop')).toContain('RIÊNG CHO MẪU GIẢI TRÍ');
    expect(directorPrompt('motion/magazine')).toContain('RIÊNG CHO MẪU GIẢI TRÍ');
    expect(directorPrompt('motion/night')).not.toContain('RIÊNG CHO MẪU GIẢI TRÍ');
  });

  it('gives each genre look its own rules and none to the others', () => {
    expect(directorPrompt('motion/finance')).toContain('RIÊNG CHO MẪU TÀI CHÍNH');
    expect(directorPrompt('motion/product')).toContain('KHÔNG bịa giá');
    expect(directorPrompt('motion/versus')).toContain('compare là cảnh chính');
    expect(directorPrompt('motion/night')).not.toContain('RIÊNG CHO MẪU');
    expect(directorPrompt('news/tech-dark')).toContain('bản tin video');
  });

  it('adds the worked Bresenham example only for the lecture look', () => {
    const text = director['Director Agent'].parameters.text;
    expect(directorPrompt('motion/lecture')).toContain('RIÊNG CHO MẪU BÀI GIẢNG');
    expect(directorPrompt('motion/lecture-light')).toContain('RIÊNG CHO MẪU BÀI GIẢNG');
    expect(directorPrompt('motion/pop')).not.toContain('RIÊNG CHO MẪU BÀI GIẢNG');
    expect(text).toContain('trace bresenham values [0, 0, 7, 3]');
    expect(text).toContain('VÍ DỤ HÌNH HỌC');
    expect(JSON.parse(director['Visual Schema'].parameters.inputSchema).properties.scenes.items.properties.items.items.properties.type.enum).toEqual(expect.arrayContaining(['polygon', 'square']));
    expect(text).toContain('LUÔN có imagePrompt');
    expect(JSON.parse(director['Visual Schema'].parameters.inputSchema).properties.scenes.items.properties.algorithm.enum).toContain('bresenham');
  });

  it('sends each scene person to the media flow, with time for the agent', () => {
    expect(queries([
      {kind: 'title', imagePrompt: 'stage lights'},
      {kind: 'photo', person: 'Sơn Tùng M-TP', imageQuery: 'Son Tung concert'},
      {kind: 'flow', person: 'Bỏ qua'},
      {kind: 'title', imagePrompt: 'confetti'},
      {kind: 'image', source: 'Bresenham · trang 12'},
    ])).toEqual([
      {scene: 0, query: '', prompt: 'stage lights', person: '', page: ''},
      {scene: 1, query: 'Son Tung concert', prompt: '', person: 'Sơn Tùng M-TP', page: ''},
      {scene: 3, query: '', prompt: 'confetti', person: '', page: ''},
      // A scene citing a page of the attached deck asks for that page's picture.
      {scene: 4, query: '', prompt: '', person: '', page: 'Bresenham · trang 12'},
    ]);
    expect(media['Fetch Media'].parameters.options.timeout).toBeGreaterThanOrEqual(180000);
  });
});

describe('countdown order', () => {
  it('asks the writer and the critic to keep ranked figures in order', () => {
    // From a test video: a box-office countdown put 1.92 billion at fifth and 1.40 billion at third.
    const critic = Object.values(nodesOf('kinora04Review')).map((n) => n.parameters.text || '').join('\n');
    expect(critic).toContain('số tăng dần từ mục thứ N tới mục thứ nhất');
    expect(JSON.stringify(allNodes.map((n) => n.parameters))).toContain('số phải tăng dần từ mục thứ N tới mục thứ nhất');
  });
});

describe('scene timing', () => {
  const node = nodesOf('kinora08Timing')['Compute Scene Timing'];
  const time = (narrations, heard) => {
    const words = heard.split(' ').map((word, i) => ({word, start: i * 0.5, end: i * 0.5 + 0.4}));
    return runCode(node, {}, {Start: {data: {script: {scenes: narrations.map((narration) => ({narration}))}, timeline: {duration: words.length * 0.5, words}}}})[0].json.scenes.map((s) => s.startFrame / 15);
  };

  it('starts each scene on the word where its narration is heard', () => {
    // Whisper writes numbers as digits and adds words the script does not have.
    expect(time(['Vì sao trời xanh?', 'Thứ năm, ánh sáng tán xạ.', 'Thứ tư, màu đỏ đi thẳng.'],
      'ừm à Vì sao trời xanh? Thứ 5, ánh sáng tán xạ. Thứ 4, màu đỏ đi thẳng.')).toEqual([0, 6, 12]);
  });

  it('falls back to the word counts when the words are not found', () => {
    expect(time(['một hai ba bốn', 'năm sáu bảy tám'], 'a b c d e f g h')).toEqual([0, 4]);
  });

  it('sends the TTS only the narration, with no spoken-style instruction in front', () => {
    const voice = nodesOf('kinora06Voice');
    const code = Object.values(voice).map((n) => n.parameters.jsCode || '').join('\n');
    expect(code).toContain('parts: [{text: part.narration}]');
    expect(code).not.toContain('Đọc bằng giọng');
  });
});

describe('scene illustrations', () => {
  it('copies the Director choice into the spec and defaults to none', () => {
    const output = {scenes: [visual({illustration: 'scanline'}), visual(), visual({illustration: 'confetti'})]};
    // 11 · Dựng spec receives the job profile and the earlier stages' results on its trigger.
    const built = runCode(spec['Assemble & Validate Spec'], {}, {Start: {job, data: {timing, visuals: output.scenes, media: {}, title: 'Demo'}}})[0].json.spec;
    expect(built.scenes.map(s => s.illustration.type)).toEqual(['scanline', 'none', 'none']);
    expect(validateAutoSpec(built, 'demo')).toEqual([]);
  });

  it('lets the Director schema and prompt offer only none or scanline', () => {
    const schema = JSON.parse(director['Visual Schema'].parameters.inputSchema);
    expect(schema.properties.scenes.items.properties.illustration.enum).toEqual(['none', 'scanline']);
    expect(schema.properties.scenes.items.required).not.toContain('illustration');
    // The rules are embedded with JSON.stringify, so their quotes arrive escaped.
    expect(director['Director Agent'].parameters.text).toContain('illustration: \\"scanline\\"');
  });

  it('rejects unknown illustrations but accepts specs written before the field existed', () => {
    const scene = (extra) => ({type: 'body', startFrame: 0, durationFrames: 30, body: {headline: 'x'}, ...extra});
    const spec = (scenes) => ({templateId: 'news/tech-dark', slug: 'demo', totalFrames: 60, scenes: scenes.map((s, i) => ({...s, startFrame: i * 30}))});
    expect(validateAutoSpec(spec([scene(), scene()]), 'demo')).toEqual([]);
    expect(validateAutoSpec(spec([scene({illustration: {type: 'scanline'}}), scene({illustration: {type: 'none'}})]), 'demo')).toEqual([]);
    expect(validateAutoSpec(spec([scene({illustration: {type: 'confetti'}}), scene()]), 'demo')).toEqual(['scene 0: illustration không hợp lệ']);
  });
});

describe('workflow expressions', () => {
  it('parse as JavaScript in every node', () => {
    const broken = [];
    const visit = (node, value) => {
      if (typeof value === 'string') {
        const whole = value.match(/^=\{\{([\s\S]*)\}\}$/);
        if (whole && !value.slice(3, -2).includes('{{')) {
          try { new Function('$', '$json', '$execution', '$now', `return (${whole[1]});`); }
          catch (error) { broken.push(`${node}: ${error.message}`); }
        }
      } else if (value && typeof value === 'object') Object.values(value).forEach((item) => visit(node, item));
    };
    for (const node of allNodes) visit(node.name, node.parameters);
    expect(broken).toEqual([]);
  });
});

describe('render timeout', () => {
  it('allows 8× the video length, at least 20 minutes, and honours RENDER_TIMEOUT_MS', () => {
    expect(renderTimeoutMs({totalFrames: 45 * 30, fps: 30}, {})).toBe(20 * 60_000);
    // Production: 3354 frames (111.8 s) needed about 11 minutes.
    expect(renderTimeoutMs({totalFrames: 3354, fps: 30}, {})).toBe(20 * 60_000);
    expect(renderTimeoutMs({totalFrames: 600 * 30, fps: 30}, {})).toBe(80 * 60_000);
    expect(renderTimeoutMs({totalFrames: 3600 * 30, fps: 30}, {})).toBe(8 * 3600_000);
    expect(renderTimeoutMs({totalFrames: 90, fps: 30}, {RENDER_TIMEOUT_MS: '1500'})).toBe(1500);
  });

  const run = async (script, timeoutMs) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'kinora-render-'));
    const output = path.join(dir, 'video.mp4');
    const job = {render: {status: 'running'}};
    const child = spawn(process.execPath, ['-e', script.replace('OUTPUT', JSON.stringify(output))], {stdio: ['ignore', 'pipe', 'pipe']});
    try { return {job, render: await superviseRender(child, job, output, timeoutMs)}; }
    finally { await rm(dir, {recursive: true, force: true}); }
  };

  it('kills a render that runs past the limit and reports why', async () => {
    const {job, render} = await run('setTimeout(() => {}, 60_000)', 200);
    expect(render.status).toBe('failed');
    expect(render.error).toMatch(/quá thời gian/);
    expect(job.child).toBeUndefined();
  });

  it('kills the processes a render started too, like Remotion\'s Chrome', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'kinora-render-'));
    const pidFile = path.join(dir, 'grandchild.pid');
    // The "render" starts a long-running grandchild (Chrome), then hangs.
    const script = `const c = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], {stdio: 'ignore'}); require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid)); setTimeout(() => {}, 60000);`;
    const child = spawn(process.execPath, ['-e', script], {stdio: ['ignore', 'pipe', 'pipe'], detached: true});
    try {
      const render = await superviseRender(child, {render: {status: 'running'}}, path.join(dir, 'video.mp4'), 500);
      expect(render.status).toBe('failed');
      const grandchild = Number(await readFile(pidFile, 'utf8'));
      await new Promise((r) => setTimeout(r, 100));
      expect(() => process.kill(grandchild, 0)).toThrow();
    } finally { await rm(dir, {recursive: true, force: true}); }
  });

  it('passes when the process exits cleanly with a non-empty video', async () => {
    const {render} = await run("require('fs').writeFileSync(OUTPUT, 'mp4')", 10_000);
    expect(render).toMatchObject({status: 'passed', error: undefined});
  });

  it('keeps the last lines of Remotion output when the render fails', async () => {
    const {render} = await run("console.error('Composition not found'); process.exit(1)", 10_000);
    expect(render.status).toBe('failed');
    expect(render.error).toContain('Composition not found');
  });
});

describe('render wait loop', () => {
  it('stops polling once the backstop is reached', () => {
    const condition = nodesOf('kinora12Render')['Still Rendering?'].parameters.conditions.conditions[0].leftValue.replace(/^=\{\{|\}\}$/g, '');
    const check = (status, runIndex, duration) => new Function('$json', '$runIndex', '$', `return ${condition}`)({render: {status}}, runIndex, () => ({first: () => ({json: {job: {options: {duration}}}})}));
    expect(check('running', 0, 45)).toBe(true);
    expect(check('running', 359, 45)).toBe(true);   // 1200 s / 5 s + 120
    expect(check('running', 360, 45)).toBe(false);
    expect(check('passed', 0, 45)).toBe(false);
    expect(check('running', 7319, 3600)).toBe(true); // 36000 s / 5 s + 120
    expect(check('running', 7320, 3600)).toBe(false);
    // Never gives up before the server's own limit (8× the actual length, at least 20 minutes),
    // even when the video runs 20 % longer than requested.
    for (const duration of [30, 45, 60, 180, 600, 3600]) {
      const serverSeconds = renderTimeoutMs({totalFrames: duration * 1.2 * 30, fps: 30}, {}) / 1000;
      expect(check('running', Math.ceil(serverSeconds / 5), duration), String(duration)).toBe(true);
    }
  });
});

describe('callbacks to Kinora', () => {
  it('send the job runner token from every node that calls the callback or pipeline API', () => {
    const calls = allNodes.filter((node) => /callbackUrl|pipelineUrl/.test(node.parameters?.url || ''));
    expect(calls.length).toBeGreaterThan(10);
    for (const node of calls) {
      const headers = Object.fromEntries((node.parameters.headerParameters?.parameters || []).map((header) => [header.name, header.value]));
      expect(node.parameters.sendHeaders, node.name).toBe(true);
      expect(headers['x-runner-token'], node.name).toBeDefined();
      // Kinora links the job to the orchestrator run, so sub-workflows must not send their own execution id.
      expect(headers['x-n8n-execution'], node.name).toContain('job.executionId');
    }
  });
});

describe('sub-workflows', () => {
  const main = byId.motionAgentPipeline;
  const calls = allNodes.filter((node) => node.type === 'n8n-nodes-base.executeWorkflow');

  it('give every team member at least three workflows', () => {
    const owners = {};
    for (const w of workflows) {
      const owner = (w.nodes.find((n) => n.name === 'About')?.parameters.content || w.description).match(/Phụ trách:\*\* (\S+)/)?.[1] || 'Khang';
      owners[owner] = (owners[owner] || 0) + 1;
    }
    expect(Object.keys(owners).sort()).toEqual(['Duy', 'Hảo', 'Khang', 'Lâm', 'Thái']);
    for (const count of Object.values(owners)) expect(count).toBeGreaterThanOrEqual(3);
  });

  it('only reference nodes of their own workflow', () => {
    const broken = [];
    for (const w of workflows) {
      const names = new Set(w.nodes.map((n) => n.name));
      for (const node of w.nodes) {
        for (const [, ref] of JSON.stringify(node.parameters).matchAll(/\$\('([^']+)'\)/g)) if (!names.has(ref)) broken.push(`${w.name} → ${node.name} → ${ref}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('call existing workflows with the job profile and their stage input', () => {
    expect(calls.length).toBeGreaterThan(15);
    for (const node of calls) {
      expect(byId[node.parameters.workflowId.value], node.name).toBeDefined();
      expect(Object.keys(node.parameters.workflowInputs.value), node.name).toEqual(['job', 'data']);
      const target = byId[node.parameters.workflowId.value];
      const trigger = target.nodes.find((n) => n.name === 'Start');
      expect(trigger.parameters.workflowInputs.values.map((v) => v.name), target.name).toEqual(['job', 'data']);
    }
  });

  it('never let a progress report stop the pipeline', () => {
    const reports = calls.filter((node) => node.parameters.workflowId.value === 'kinora14Progress');
    expect(reports.length).toBeGreaterThanOrEqual(6);
    for (const node of reports) expect(node.onError, node.name).toBe('continueRegularOutput');
  });

  it('report failures through the orchestrator only', () => {
    expect(main.settings.errorWorkflow).toBe('motionAgentErrors');
    for (const w of workflows.filter((w) => w.id !== main.id)) expect(w.settings.errorWorkflow, w.name).toBeUndefined();
  });

  it('hand the job profile from 01 to every stage in order', () => {
    const order = [];
    let name = 'Script For Audio';
    while (main.connections[name]) { name = main.connections[name].main[0][0].node; order.push(name); }
    expect(order).toEqual(['06 Giọng đọc', '07 Phụ đề & timeline', '08 Căn thời gian cảnh', '10 Director', '09 Ảnh minh hoạ', '11 Dựng spec', '12 Render']);
    const validate = new Function('$json', '$now', nodesOf('kinora01Intake')['Validate Job Input'].parameters.jsCode);
    const body = {jobId: 'j', slug: 'demo', content: 'Nội dung đủ dài cho một video', templateId: 'news/tech-dark', pipelineUrl: 'http://127.0.0.1:4174/api/pipeline/j', callbackUrl: 'http://127.0.0.1:4174/api/generation/j/event', runnerToken: 't'};
    const now = {setZone: () => ({toFormat: () => '31/10/2026'})};
    const intake = validate({data: {executionId: '42', body}}, now);
    expect(intake[0].json).toMatchObject({slug: 'demo', executionId: '42', today: '31/10/2026', intakeCheck: {errors: []}});
    // A short brief or a relative callback is refused with every reason, and keeps what 01 needs to tell Kinora.
    const refused = validate({data: {executionId: '42', body: {...body, content: 'Nội dung', callbackUrl: 'c'}}}, now)[0].json;
    expect(refused.intakeCheck.errors).toEqual(['callbackUrl phải là địa chỉ http(s)', 'Content cần ít nhất 20 ký tự để tạo video; đã nhận 8 ký tự.']);
    expect(refused).toMatchObject({jobId: 'j', runnerToken: 't'});
  });
});
