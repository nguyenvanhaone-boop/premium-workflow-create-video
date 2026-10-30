import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {loadEnvFile} from './ui-env.mjs';

const envFile = (content) => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'kinora-env-')), '.env');
  writeFileSync(file, content);
  return file;
};

describe('loadEnvFile', () => {
  it('fills keys the environment does not have', () => {
    const env = {};
    expect(loadEnvFile(envFile('KINORA_WEBHOOK_SECRET=abc\n# comment\nGEMINI_API_KEY="k 1"\n'), env).sort()).toEqual(['GEMINI_API_KEY', 'KINORA_WEBHOOK_SECRET']);
    expect(env).toEqual({KINORA_WEBHOOK_SECRET: 'abc', GEMINI_API_KEY: 'k 1'});
  });

  it('keeps values that are already set', () => {
    const env = {KINORA_WEBHOOK_SECRET: 'from-docker'};
    loadEnvFile(envFile('KINORA_WEBHOOK_SECRET=from-file\n'), env);
    expect(env.KINORA_WEBHOOK_SECRET).toBe('from-docker');
  });

  it('does nothing when there is no .env', () => {
    const env = {};
    expect(loadEnvFile(path.join(tmpdir(), 'kinora-missing', '.env'), env)).toEqual([]);
    expect(env).toEqual({});
  });
});
