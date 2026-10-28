import {describe, expect, it} from 'vitest';
import {MAX_CONTENT_CHARS, deriveGenerationSlug, nextAvailableGenerationSlug, validateGenerationInput} from './ui-generation.mjs';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';

const templates = [{id: 'creative/free-style', name: 'Free Style'}];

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
    expect(deriveGenerationSlug('Một video về AI và motion', new Date('2026-10-01T00:00:00Z'))).toBe('2026-10-01-mt-video-v-ai-v-motion');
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
});

describe('video options', () => {
  it('keeps valid choices and falls back to safe defaults for unknown ones', async () => {
    const {validateVideoOptions} = await import('./ui-generation.mjs');
    expect(validateVideoOptions({aspect: '16:9', quality: '720p', voice: 'Puck', duration: 30, music: false}))
      .toEqual({aspect: '16:9', quality: '720p', voice: 'Puck', duration: 30, music: false});
    expect(validateVideoOptions({aspect: '4:3', quality: '4k', voice: 'Nobody', duration: 999}))
      .toEqual({aspect: '9:16', quality: '1080p', voice: 'Achird', duration: 45, music: true});
    expect(validateVideoOptions(undefined).aspect).toBe('9:16');
  });
});
