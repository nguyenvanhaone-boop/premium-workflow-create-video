import {describe, expect, it} from 'vitest';
import {MAX_CONTENT_CHARS, deriveGenerationSlug, generationStatus, nextAvailableGenerationSlug, validateGenerationInput} from './ui-generation.mjs';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const templates = [
  {id: 'creative/free-style', name: 'Free Style'},
  {id: 'news/tech-dark', name: 'Tech Dark'},
];

describe('UI generation input', () => {
  it('accepts the exact limit and rejects oversized content without truncating it', () => {
    const exact = 'x'.repeat(MAX_CONTENT_CHARS);
    expect(validateGenerationInput({content: exact}, templates).content).toHaveLength(MAX_CONTENT_CHARS);
    const oversized = 'x'.repeat(MAX_CONTENT_CHARS + 1);
    expect(() => validateGenerationInput({content: oversized}, templates)).toThrow(/8\.000.*8000.*8001/);
  });

  it('normalizes surrounding whitespace before applying the limit', () => {
    const exactAfterTrim = ` \n${'x'.repeat(MAX_CONTENT_CHARS)}\t `;
    expect(validateGenerationInput({content: exactAfterTrim}, templates).content).toHaveLength(MAX_CONTENT_CHARS);
    expect(() => validateGenerationInput({content: ` ${'x'.repeat(MAX_CONTENT_CHARS + 1)} `}, templates)).toThrow(/8001/);
  });

  it('derives a deterministic date-prefixed slug', () => {
    expect(deriveGenerationSlug('Một video về AI và motion', new Date('2026-10-01T00:00:00Z'))).toBe('2026-10-01-mot-video-ve-ai-va-motion');
  });

  it('keeps Vietnamese words readable by removing tones instead of letters', () => {
    const date = new Date('2026-10-26T00:00:00Z');
    expect(deriveGenerationSlug('Ba mẹo học lập trình hiệu quả cho sinh viên năm nhất.', date)).toBe('2026-10-26-ba-meo-hoc-lap-trinh-hieu-qua-cho');
    expect(deriveGenerationSlug('Vì sao bầu trời có màu xanh? Giải thích tán xạ Rayleigh', date)).toBe('2026-10-26-vi-sao-bau-troi-co-mau-xanh-giai');
    expect(deriveGenerationSlug('Đường đi ngắn nhất: thuật toán Dijkstra', date)).toBe('2026-10-26-duong-di-ngan-nhat-thuat-toan-dijkstra');
  });

  it('normalizes Vietnamese characters in generated slugs', () => {
    expect(deriveGenerationSlug('Đường đi của dữ liệu', new Date('2026-10-01T00:00:00Z'))).toBe('2026-10-01-duong-di-cua-du-lieu');
  });

  it('uses a fallback slug when content has no ASCII letters or numbers', () => {
    expect(deriveGenerationSlug('😀✨!!!', new Date('2026-10-01T00:00:00Z'))).toBe('2026-10-01-video');
  });

  it('validates template and audio mode before starting a job', () => {
    expect(validateGenerationInput({content: 'Nội dung đủ dài để tạo một video ngắn.', templateId: 'creative/free-style', audioMode: 'voice-only'}, templates).slug).toMatch(/^\d{4}-\d{2}-\d{2}-/);
    expect(() => validateGenerationInput({content: 'Nội dung đủ dài để tạo một video ngắn.', templateId: 'missing'}, templates)).toThrow('Template không tồn tại');
    expect(() => validateGenerationInput({content: 'ngắn'}, templates)).toThrow('ít nhất 20');
    expect(() => validateGenerationInput({content: ''}, templates)).toThrow('ít nhất 20');
  });

  it('allocates a new slug when retrying an existing project', async () => {
    const dir = await mkdtemp(tmpdir() + '/motion-slugs-');
    try {
      await writeFile(dir + '/marker', 'root');
      const {mkdir} = await import('node:fs/promises');
      await mkdir(dir + '/videos/2026-10-10-topic', {recursive: true});
      await mkdir(dir + '/videos/2026-10-10-topic-2', {recursive: true});
      expect(await nextAvailableGenerationSlug(dir, '2026-10-10-topic')).toBe('2026-10-10-topic-3');
      expect(await nextAvailableGenerationSlug(dir, '2026-10-10-new')).toBe('2026-10-10-new');
    } finally { await rm(dir, {recursive: true, force: true}); }
  });

  it('only marks output ready when the rendered video exists', async () => {
    const dir = await mkdtemp(tmpdir() + '/motion-status-');
    try {
      const {mkdir} = await import('node:fs/promises');
      await mkdir(dir + '/videos/demo/output', {recursive: true});
      expect((await generationStatus(dir, 'demo')).outputReady).toBe(false);
      await writeFile(dir + '/videos/demo/output/video.mp4', Buffer.from('video'));
      expect((await generationStatus(dir, 'demo')).outputReady).toBe(true);
    } finally { await rm(dir, {recursive: true, force: true}); }
  });
});

describe('video options', () => {
  it('keeps the server voice list unique and aligned with every preview asset', async () => {
    const {VIDEO_OPTIONS, validateVideoOptions} = await import('./ui-generation.mjs');
    const {VOICES} = await import('../ui/api.ts');
    const ids = VIDEO_OPTIONS.voice;
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(ids.length);
    expect(VOICES).toHaveLength(10);
    expect(new Set(VOICES.map((voice) => voice.id)).size).toBe(10);
    expect(new Set(ids)).toEqual(new Set(['Achird', 'Charon', 'Kore', 'Puck', 'Aoede', 'Sulafat', 'Despina', 'Zephyr', 'Orus', 'Iapetus']));
    expect(VOICES.map((voice) => voice.id).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      const file = new URL(`../ui/voices/${id.toLowerCase()}.mp3`, import.meta.url);
      const stat = await import('node:fs/promises').then(({stat}) => stat(file));
      expect(stat.isFile(), id).toBe(true);
      expect(stat.size, id).toBeGreaterThan(0);
      expect(validateVideoOptions({voice: id}).voice).toBe(id);
    }
  });

  it('keeps valid choices and falls back to safe defaults for unknown ones', async () => {
    const {validateVideoOptions} = await import('./ui-generation.mjs');
    expect(validateVideoOptions({aspect: '16:9', quality: '720p', voice: 'Puck', duration: 30, music: false}))
      .toEqual({aspect: '16:9', quality: '720p', voice: 'Puck', duration: 30, music: false});
    expect(validateVideoOptions({aspect: '4:3', quality: '4k', voice: 'Nobody', duration: 999}))
      .toEqual({aspect: '9:16', quality: '1080p', voice: 'Achird', duration: 45, music: true});
    expect(validateVideoOptions(undefined).aspect).toBe('9:16');
  });

  it.each(['Despina', 'Zephyr', 'Orus', 'Iapetus'])('preserves the selected voice %s', async (voice) => {
    const {validateVideoOptions} = await import('./ui-generation.mjs');
    expect(validateVideoOptions({voice}).voice).toBe(voice);
  });

  it.each(['Despina', 'Zephyr', 'Orus', 'Iapetus'])('ships a valid short MP3 for %s', (voice) => {
    const file = fileURLToPath(new URL(`../ui/voices/${voice.toLowerCase()}.mp3`, import.meta.url));
    const metadata = JSON.parse(execFileSync(process.env.FFPROBE_PATH || 'ffprobe',
      ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], {encoding: 'utf8'}));
    const audio = metadata.streams.find((stream) => stream.codec_type === 'audio');
    expect(metadata.format.format_name).toBe('mp3');
    expect(audio.codec_name).toBe('mp3');
    expect(Number(audio.bit_rate)).toBe(96000);
    expect(Number(audio.sample_rate)).toBe(24000);
    expect(audio.channels).toBe(1);
    expect(Number(metadata.format.duration)).toBeGreaterThan(0);
    expect(Number(metadata.format.duration)).toBeLessThanOrEqual(5);
    execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-f', 'null', '-']);
  });
});
