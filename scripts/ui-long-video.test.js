import {describe, it, expect} from 'vitest';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {validateVideoOptions, VIDEO_OPTIONS} from './ui-generation.mjs';
import {mergeTimelines, finalizeAudio, partIndex, audioDuration} from './ui-long-video.mjs';

import {allNodes, byId, nodesOf} from './n8n-workflows.test-helper.js';

// Stage nodes have unique names across the workflows; shared names (Start, Return, models) are not looked up here.
const nodes = Object.fromEntries(allNodes.map(node => [node.name, node]));
const workflow = byId.motionAgentPipeline;
function code(name, json = {}, refs = {}, items = []) {
  const lookup = name => ({first: () => ({json: refs[name]}), last: () => ({json: refs[name]})});
  return new Function('$json', '$', '$input', '$now', '$runIndex', nodes[name].parameters.jsCode)(json, lookup, {all: () => items}, {setZone: () => ({toFormat: () => '10/10/2026'})}, 0);
}
const jobInput = duration => ({data: {jobId: 'test', slug: 'test', content: 'Test video content for duration validation', templateId: 'news/tech-dark', pipelineUrl: 'http://localhost/pipeline', callbackUrl: 'http://localhost/event', runnerToken: 'fixture', options: {duration}}});

describe('long video workflow', () => {
  it('preserves every duration from the API through the n8n intake', () => {
    for (const duration of VIDEO_OPTIONS.duration) {
      expect(validateVideoOptions({duration}).duration).toBe(duration);
      const job = code('Validate Job Input', jobInput(duration))[0].json;
      expect(job.options.duration).toBe(duration);
      expect(job.options.chapters).toBe(Math.ceil(duration / 60));
    }
    for (const duration of [3601, -1, '3600', NaN, Infinity]) expect(validateVideoOptions({duration}).duration).toBe(45);
  });
  it('builds 60 ordered writing parts and bounded speech/visual batches without dropping words', () => {
    const job = code('Validate Job Input', jobInput(3600))[0].json;
    const plan = {outline: Array.from({length: 60}, (_, i) => ({type: 'body', goal: `Part ${i}`}))};
    const writing = code('Split Writing Plan', {}, {Start: {job, data: {plan}}});
    expect(writing).toHaveLength(60);
    const drafts = writing.map((item, i) => ({json: {output: {title: 'Fixture', scenes: Array.from({length: 4}, (_, j) => ({type: 'body', narration: Array.from({length: 40}, (_, k) => `${i}-${j}-${k}`).join(' ')}))}}}));
    const script = code('Collect Script', {}, {Start: {job}}, drafts)[0].json.output;
    expect(script.scenes).toHaveLength(240);
    expect(script.scenes[0].type).toBe('hook');
    expect(script.scenes.at(-1).type).toBe('ending');
    const audio = code('Split Audio', {}, {Start: {data: {script}}});
    expect(audio.length).toBeGreaterThan(50);
    expect(audio.every(item => item.json.narration.split(/\s+/).length <= 180)).toBe(true);
    expect(audio.map(item => item.json.narration).join(' ')).toBe(script.scenes.map(s => s.narration).join(' '));
    const visuals = code('Split Visual Scenes', {}, {Start: {data: {scenes: script.scenes}}});
    expect(visuals).toHaveLength(40);
    expect(visuals.flatMap(v => v.json.scenes)).toEqual(script.scenes);
  });
  it('rejects a short outline instead of silently making a one-minute video', () => {
    const job = code('Validate Job Input', jobInput(3600))[0].json;
    expect(() => code('Split Writing Plan', {}, {Start: {job, data: {plan: {outline: [{}]}}}})).toThrow('60');
  });
  it('keeps every scene idea when grouping a short video into one writing part', () => {
    for (const duration of [30, 45, 60]) {
      const job = code('Validate Job Input', jobInput(duration))[0].json;
      const plan = {outline: ['Opening', 'Explanation', 'Conclusion'].map(goal => ({type: 'body', goal}))};
      const parts = code('Split Writing Plan', {}, {Start: {job, data: {plan}}});
      expect(parts).toHaveLength(1);
      expect(parts[0].json.goal.goal).toBe('Opening\nExplanation\nConclusion');
      expect(parts[0].json.minWords).toBe(job.options.minWords);
      expect(parts[0].json.maxWords).toBe(job.options.maxWords);
    }
  });
  it('groups extra outline ideas in order', () => {
    const job = code('Validate Job Input', jobInput(180))[0].json;
    const plan = {outline: Array.from({length: 7}, (_, i) => ({type: 'body', goal: `Idea ${i}`}))};
    const parts = code('Split Writing Plan', {}, {Start: {job, data: {plan}}});
    expect(parts).toHaveLength(3);
    expect(parts.flatMap(p => p.json.goal.goal.split('\n'))).toEqual(plan.outline.map(g => g.goal));
  });
  it('keeps an oversized rewrite and reports a warning instead of crashing the pipeline', () => {
    const job = code('Validate Job Input', jobInput(600))[0].json;
    const scenes = Array.from({length: 50}, (_, i) => ({type: 'body', narration: Array.from({length: 50}, (_, j) => `word-${i}-${j}`).join(' ')}));
    const drafts = Array.from({length: 10}, (_, i) => ({json: {output: {title: 'Fixture', scenes: scenes.slice(i * 5, (i + 1) * 5)}}}));
    const collected = code('Collect Script', {}, {Start: {job}}, drafts)[0].json;
    expect(collected.output.scenes).toHaveLength(50);
    expect(collected.wordCount).toBe(2500);
    expect(collected.lengthWarning).toMatch(/lệch thời lượng/);
    const critique = {score: 9, sensitive: false, issues: [], suggestion: ''};
    const refs = {'Draft For Review': collected, Start: {data: {attempt: 1}}};
    expect(code('Package Draft', {output: critique}, refs)[0].json.passed).toBe(false);
    refs.Start.data.attempt = 2;
    const review = code('Package Draft', {output: critique}, refs)[0].json;
    expect(review.passed).toBe(true);
    expect(review.critique.issues[0]).toBe(collected.lengthWarning);
    expect(() => code('Collect Script', {}, {Start: {job}}, drafts.slice(0, 1))).toThrow('Thiếu phần');
  });
  it('loops each batch through processing, then joins once and permits human rewrite', () => {
    const targets = (id, name, output = 0) => byId[id].connections[name].main[output].map(edge => edge.node);
    expect(targets('kinora03Write', 'Writer Parts', 1)).toEqual(['Script Writer']);
    expect(targets('kinora03Write', 'Script Writer')).toEqual(['Writer Parts']);
    expect(targets('kinora03Write', 'Writer Parts')).toEqual(['Collect Script']);
    expect(nodes['Writer Parts'].parameters.options.reset).toContain('Split Writing Plan');
    expect(targets('kinora06Voice', 'Audio Parts', 1)).toEqual(['Part Already Saved?']);
    expect(targets('kinora06Voice', 'Part Already Saved?', 0)).toEqual(['Audio Parts']);
    expect(targets('kinora06Voice', 'Part Already Saved?', 1)).toEqual(['Build TTS Request']);
    expect(targets('kinora06Voice', 'Save Voice')).toEqual(['Audio Parts']);
    expect(targets('kinora07Captions', 'Transcribe Parts', 1)).toEqual(['Part Already Transcribed?']);
    expect(targets('kinora07Captions', 'Save Timeline')).toEqual(['Transcribe Parts']);
    expect(targets('kinora07Captions', 'Transcribe Parts')).toEqual(['Join Audio & Timeline']);
    expect(targets('kinora10Director', 'Director Agent')).toEqual(['Visual Parts']);
    expect(targets('kinora10Director', 'Visual Parts')).toEqual(['Collect Visuals']);
    // Critic and reviewer rejections both loop back to the writer in the orchestrator.
    expect(targets('motionAgentPipeline', 'Quality Gate', 1)).toEqual(['Prepare Writer Input']);
    expect(targets('motionAgentPipeline', 'Approved?', 1)).toEqual(['Prepare Writer Input']);
    expect(workflow.settings.executionTimeout).toBe(86400);
    for (const node of allNodes.filter(node => node.type === 'n8n-nodes-base.code')) expect(() => new Function(node.parameters.jsCode)).not.toThrow();
  });
  it('lets a resumed run skip research, writing and approval and reuse saved audio parts', () => {
    const targets = (name, output = 0) => workflow.connections[name].main[output].map(edge => edge.node);
    expect(targets('01 Tiếp nhận & kiểm tra')).toEqual(['Resume?']);
    expect(targets('Resume?', 0)).toEqual(['Load Approved Script']);
    expect(targets('Resume?', 1)).toEqual(['15 Nạp tài liệu (RAG)']);
    expect(targets('15 Nạp tài liệu (RAG)')).toEqual(['02 Nghiên cứu & dàn ý']);
    expect(targets('Approved?', 0)).toEqual(['Approved Script']);
    expect(targets('Approved Script')).toEqual(['Script For Audio']);
    expect(targets('Load Approved Script')).toEqual(['Script For Audio']);
    expect(targets('Script For Audio')).toEqual(['06 Giọng đọc']);
    const script = {title: 'T', scenes: [{type: 'hook', narration: 'a b c'}]};
    const loaded = code('Load Approved Script', {}, {'01 Tiếp nhận & kiểm tra': {job: {resume: {script, doneParts: [0, 2]}}}})[0].json;
    expect(loaded).toEqual({script, doneParts: [0, 2]});
    expect(code('Script For Audio', loaded)[0].json.doneParts).toEqual([0, 2]);
    expect(code('Approved Script', {}, {'04 Kiểm duyệt': {script}})[0].json).toEqual({script, doneParts: []});
    // Calls after "Script For Audio" must not reach back to nodes a resumed run skips; the plan is optional.
    const skipped = ['04 Kiểm duyệt', '03 Viết kịch bản', 'Prepare Writer Input'];
    for (const name of ['06 Giọng đọc', '07 Phụ đề & timeline', '08 Căn thời gian cảnh', '10 Director', '09 Ảnh minh hoạ', '11 Dựng spec', '12 Render']) {
      const source = JSON.stringify(workflow.nodes.find((n) => n.name === name).parameters);
      for (const node of skipped) expect(source.includes(`$('${node}')`)).toBe(false);
      if (source.includes("$('02 Nghiên cứu & dàn ý')")) expect(source).toContain(".isExecuted");
    }
    expect(nodesOf('kinora07Captions')['Part Already Transcribed?'].parameters.conditions.conditions[0].leftValue).toContain('doneParts');
  });
  it('offsets timestamps by audio duration including pauses, not by the last spoken word', () => {
    const part = {duration: 60, words: [{word: 'test', start: 1, end: 58}], segments: [{text: 'test', start: 1, end: 58}]};
    const merged = mergeTimelines(Array.from({length: 60}, () => part));
    expect(merged.duration).toBe(3600);
    expect(merged.words.at(-1)).toEqual({word: 'test', start: 3541, end: 3598});
    expect(() => partIndex('../secret')).toThrow();
    expect(() => mergeTimelines([{...part, duration: NaN}])).toThrow();
  });
  it('clamps a last word Whisper places slightly after the end of its part', () => {
    // Production case: part 3 decoded to 27.00 s, Whisper ended the last word at 27.32 s.
    const late = {duration: 27, words: [{word: 'a', start: 26.8, end: 27.32}], segments: [{text: 'a', start: 26, end: 27.4}]};
    const merged = mergeTimelines([{duration: 43.36, words: [{word: 'b', start: 0, end: 43.02}]}, late]);
    expect(merged.words.at(-1)).toEqual({word: 'a', start: 43.36 + 26.8, end: 43.36 + 27});
    expect(merged.segments.at(-1).end).toBeCloseTo(70.36);
    expect(merged.duration).toBeCloseTo(70.36);
    // A transcript that runs well past its audio still fails: it belongs to another part.
    expect(() => mergeTimelines([{...late, words: [{word: 'a', start: 20, end: 29}]}])).toThrow('Invalid part timestamp');
  });
  it('joins real audio parts and keeps their timestamps after encoding', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'kinora-audio-'));
    try {
      for (let i = 0; i < 2; i++) {
        const dir = path.join(root, 'public', 'fixture', 'parts', partIndex(i));
        await mkdir(dir, {recursive: true});
        execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.5', '-ar', '24000', '-ac', '1', path.join(dir, 'voice.mp3')]);
        await writeFile(path.join(dir, 'timeline.json'), JSON.stringify({words: [{word: String(i), start: 0, end: 0.4}], segments: [], duration: 0.5}));
      }
      const timeline = await finalizeAudio(root, 'fixture', 2);
      expect(timeline.duration).toBeCloseTo(1, 2);
      expect(timeline.words[1].start).toBeCloseTo(0.5, 2);
      expect(await audioDuration(path.join(root, 'public/fixture/voice.mp3'))).toBeCloseTo(1, 0);
    } finally { await rm(root, {recursive: true, force: true}); }
  });
});
