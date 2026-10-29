import {describe, expect, it} from 'vitest';
import {readFile} from 'node:fs/promises';
import {validateAutoSpec} from './ui-pipeline.mjs';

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
