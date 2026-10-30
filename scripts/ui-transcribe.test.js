import {describe, expect, it, vi} from 'vitest';
import {MAX_AUDIO_BYTES, readAudioUpload, transcribeAudio} from './ui-transcribe.mjs';

async function multipart({name = 'brief.webm', type = 'audio/webm', bytes = 'audio'} = {}) {
  const form = new FormData();
  form.append('audio', new Blob([bytes], {type}), name);
  const request = new Request('http://kinora.local/api/transcribe', {method: 'POST', body: form});
  const buffer = Buffer.from(await request.arrayBuffer());
  return {headers: {'content-type': request.headers.get('content-type'), 'content-length': String(buffer.length)}, async *[Symbol.asyncIterator]() { yield buffer; }};
}

describe('voice transcription upload', () => {
  it('accepts a bounded supported audio multipart upload in memory', async () => {
    const upload = await readAudioUpload(await multipart());
    expect(upload.mime).toBe('audio/webm');
    expect(upload.filename).toBe('brief.webm');
    expect(upload.buffer.toString()).toBe('audio');
  });

  it('rejects missing, malformed, empty and unsupported uploads', async () => {
    await expect(readAudioUpload({headers: {}, async *[Symbol.asyncIterator]() { yield Buffer.from('x'); }})).rejects.toMatchObject({status: 400});
    const malformed = {headers: {'content-type': 'multipart/form-data; boundary=missing'}, async *[Symbol.asyncIterator]() { yield Buffer.from('not multipart'); }};
    await expect(readAudioUpload(malformed)).rejects.toMatchObject({status: 400});
    await expect(readAudioUpload(await multipart({bytes: ''}))).rejects.toMatchObject({status: 400});
    await expect(readAudioUpload(await multipart({type: 'text/plain'}))).rejects.toMatchObject({status: 415});
  });

  it('rejects an upload over 10 MB before calling the provider', async () => {
    const request = await multipart({bytes: Buffer.alloc(MAX_AUDIO_BYTES + 1)});
    await expect(readAudioUpload(request)).rejects.toMatchObject({status: 413});
  });
});

describe('Groq Whisper adapter', () => {
  const valid = {buffer: Buffer.from('audio'), mime: 'audio/webm', filename: 'brief.webm'};
  const response = (status, data = {}) => ({ok: status >= 200 && status < 300, status, json: async () => data});

  it('sends Vietnamese Whisper parameters and returns the text', async () => {
    const fetchImpl = vi.fn(async (url, init) => {
      expect(url).toContain('/audio/transcriptions');
      expect(init.method).toBe('POST');
      expect(init.headers.authorization).toBe('Bearer secret');
      expect(init.body).toBeInstanceOf(FormData);
      expect(init.body.get('model')).toBe('whisper-test');
      expect(init.body.get('language')).toBe('vi');
      return response(200, {text: '  Xin chào Kinora.  '});
    });
    await expect(transcribeAudio(valid, {env: {GROQ_API_KEY: 'secret', GROQ_STT_MODEL: 'whisper-test'}, fetchImpl})).resolves.toEqual({text: 'Xin chào Kinora.'});
  });

  it('maps configuration, auth, rate-limit, provider and empty responses', async () => {
    await expect(transcribeAudio(valid, {env: {}, fetchImpl: vi.fn()})).rejects.toMatchObject({status: 503});
    for (const [status, expected] of [[401, 502], [429, 429], [500, 502]]) {
      await expect(transcribeAudio(valid, {env: {GROQ_API_KEY: 'secret'}, fetchImpl: async () => response(status)})).rejects.toMatchObject({status: expected});
    }
    await expect(transcribeAudio(valid, {env: {GROQ_API_KEY: 'secret'}, fetchImpl: async () => response(200, {text: '  '})})).rejects.toMatchObject({status: 422});
  });

  it('treats the outro Whisper invents for silence or music as nothing heard', async () => {
    const text = 'Hãy subscribe cho kênh Ghiền Mì Gõ Để không bỏ lỡ những video hấp dẫn';
    await expect(transcribeAudio(valid, {env: {GROQ_API_KEY: 'secret'}, fetchImpl: async () => response(200, {text})})).rejects.toMatchObject({status: 422});
  });

  it('maps timeouts and network failures without exposing provider details', async () => {
    const timeout = Object.assign(new Error('deadline'), {name: 'TimeoutError'});
    await expect(transcribeAudio(valid, {env: {GROQ_API_KEY: 'secret'}, fetchImpl: async () => { throw timeout; }})).rejects.toMatchObject({status: 504});
    await expect(transcribeAudio(valid, {env: {GROQ_API_KEY: 'secret'}, fetchImpl: async () => { throw new Error('socket details'); }})).rejects.toMatchObject({status: 502});
  });
});
