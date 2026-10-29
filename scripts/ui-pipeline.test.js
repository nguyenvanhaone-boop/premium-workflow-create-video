import {describe, expect, it} from 'vitest';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {renderTimeoutMs, superviseRender, validateAutoSpec} from './ui-pipeline.mjs';

const workflow = JSON.parse(await readFile(new URL('../n8n/motion-agent-workflow.json', import.meta.url)));
const nodes = Object.fromEntries(workflow.nodes.map(node => [node.name, node]));
const runCode = (name, json, refs) => new Function('$json', '$', nodes[name].parameters.jsCode)(json, (ref) => ({first: () => ({json: refs[ref]}), last: () => ({json: refs[ref]})}));

const job = {templateId: 'news/tech-dark', slug: 'demo', today: '23/10/2026', options: {aspect: '16:9', quality: '1080p', voice: 'Achird', music: false}};
const timing = {totalFrames: 90, scenes: [
  {type: 'hook', startFrame: 0, durationFrames: 30, audioSegment: {start: 0, end: 1, text: 'a'}},
  {type: 'body', startFrame: 30, durationFrames: 30, audioSegment: {start: 1, end: 2, text: 'b'}},
  {type: 'ending', startFrame: 60, durationFrames: 30, audioSegment: {start: 2, end: 3, text: 'c'}},
]};
const visual = (extra = {}) => ({headline: 'Tiêu đề {nhấn}', text: 'Tóm tắt', badge: 'analysis', tags: [], stat: null, ...extra});

describe('scene illustrations', () => {
  it('copies the Director choice into the spec and defaults to none', () => {
    const output = {scenes: [visual({illustration: 'scanline'}), visual(), visual({illustration: 'confetti'})]};
    // Visuals come from "Collect Visuals"; $json is the "Fetch Media" response.
    const {spec} = runCode('Assemble & Validate Spec', {media: {}}, {'Validate Job Input': job, 'Compute Scene Timing': timing, 'Collect Visuals': {output}, 'Script For Audio': {script: {title: 'Demo'}}})[0].json;
    expect(spec.scenes.map(s => s.illustration.type)).toEqual(['scanline', 'none', 'none']);
    expect(validateAutoSpec(spec, 'demo')).toEqual([]);
  });

  it('lets the Director schema and prompt offer only none or scanline', () => {
    const schema = JSON.parse(nodes['Visual Schema'].parameters.inputSchema);
    expect(schema.properties.scenes.items.properties.illustration.enum).toEqual(['none', 'scanline']);
    expect(schema.properties.scenes.items.required).not.toContain('illustration');
    // The rules are embedded with JSON.stringify, so their quotes arrive escaped.
    expect(nodes['Director Agent'].parameters.text).toContain('illustration: \\"scanline\\"');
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
    for (const node of workflow.nodes) visit(node.name, node.parameters);
    expect(broken).toEqual([]);
  });
});

describe('render timeout', () => {
  it('allows 4× the video length, at least 10 minutes, and honours RENDER_TIMEOUT_MS', () => {
    expect(renderTimeoutMs({totalFrames: 45 * 30, fps: 30}, {})).toBe(10 * 60_000);
    expect(renderTimeoutMs({totalFrames: 3600 * 30, fps: 30}, {})).toBe(4 * 3600_000);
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
    const condition = nodes['Still Rendering?'].parameters.conditions.conditions[0].leftValue.replace(/^=\{\{|\}\}$/g, '');
    const check = (status, runIndex, duration) => new Function('$json', '$runIndex', '$', `return ${condition}`)({render: {status}}, runIndex, () => ({first: () => ({json: {options: {duration}}})}));
    expect(check('running', 0, 45)).toBe(true);
    expect(check('running', 179, 45)).toBe(true);   // 600 s / 5 s + 60
    expect(check('running', 180, 45)).toBe(false);
    expect(check('passed', 0, 45)).toBe(false);
    expect(check('running', 3659, 3600)).toBe(true); // 18000 s / 5 s + 60
    expect(check('running', 3660, 3600)).toBe(false);
  });
});

describe('callbacks to Kinora', () => {
  it('send the job runner token from every node that calls the callback or pipeline API', () => {
    const calls = workflow.nodes.filter((node) => /callbackUrl|pipelineUrl/.test(node.parameters?.url || ''));
    expect(calls.length).toBeGreaterThan(10);
    for (const node of calls) {
      const names = (node.parameters.headerParameters?.parameters || []).map((header) => header.name);
      expect(node.parameters.sendHeaders, node.name).toBe(true);
      expect(names, node.name).toContain('x-runner-token');
    }
  });
});
