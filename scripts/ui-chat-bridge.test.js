import {describe, expect, it} from 'vitest';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
import {createChatBridge, geminiToOpenAI, openAIToGemini} from './ui-chat-bridge.mjs';
import {createAiProxy, createKeyedFetch, createKeysApi, openKeyStore} from './ui-keys.mjs';

const OPENAI_KEY = 'sk-proj-test-key-000000000000000000';
const GEMINI = '/v1beta/models/gemini-3.5-flash-lite:generateContent';
const ask = {systemInstruction: {parts: [{text: 'Bạn là biên kịch.'}]}, contents: [{role: 'user', parts: [{text: 'Viết lời thoại về Bresenham.'}]}], generationConfig: {temperature: 0.4, maxOutputTokens: 2048}};
const store = async () => openKeyStore(path.join(await mkdtemp(path.join(tmpdir(), 'kinora-chat-')), 'keys.json'), {secret: 'test-secret'});
const answer = (status, data) => new Response(JSON.stringify(data), {status, headers: {'content-type': 'application/json'}});
const completion = (text) => answer(200, {model: 'gpt-5-mini-2026', choices: [{message: {role: 'assistant', content: text}, finish_reason: 'stop'}], usage: {prompt_tokens: 12, completion_tokens: 30, total_tokens: 42}});

describe('OpenAI cho viết kịch bản', () => {
  it('translates a plain text Gemini request and its answer', () => {
    expect(geminiToOpenAI(ask, 'gpt-4.1-mini')).toEqual({model: 'gpt-4.1-mini', messages: [{role: 'system', content: 'Bạn là biên kịch.'}, {role: 'user', content: 'Viết lời thoại về Bresenham.'}], temperature: 0.4, max_completion_tokens: 2048});
    // Reasoning models take no temperature, only an effort.
    expect(geminiToOpenAI(ask, 'gpt-5-mini')).toMatchObject({reasoning_effort: 'low'});
    expect(geminiToOpenAI(ask, 'gpt-5-mini')).not.toHaveProperty('temperature');
    const back = openAIToGemini({model: 'gpt-5-mini', choices: [{message: {content: '{"scenes": []}'}, finish_reason: 'length'}], usage: {prompt_tokens: 1, completion_tokens: 2, total_tokens: 3}});
    expect(back).toMatchObject({candidates: [{content: {role: 'model', parts: [{text: '{"scenes": []}'}]}, finishReason: 'MAX_TOKENS'}], usageMetadata: {totalTokenCount: 3}});
  });

  it('leaves speech, pictures, tools and schemas to Gemini', () => {
    expect(geminiToOpenAI({...ask, generationConfig: {responseModalities: ['AUDIO'], speechConfig: {}}}, 'gpt-5-mini')).toBeNull();
    expect(geminiToOpenAI({contents: [{role: 'user', parts: [{inlineData: {mimeType: 'image/png', data: 'x'}}, {text: 'đọc ảnh'}]}]}, 'gpt-5-mini')).toBeNull();
    expect(geminiToOpenAI({...ask, tools: [{functionDeclarations: []}]}, 'gpt-5-mini')).toBeNull();
    expect(geminiToOpenAI({...ask, generationConfig: {responseSchema: {type: 'object'}}}, 'gpt-5-mini')).toBeNull();
  });

  it('answers n8n with OpenAI only when switched on, and falls back to Gemini when OpenAI fails', async () => {
    const keys = await store();
    await keys.add('openai', {key: OPENAI_KEY});
    const calls = [];
    let openai = completion('Lời thoại từ OpenAI');
    const upstream = async (url, init) => {
      calls.push(url);
      if (url === 'https://api.openai.com/v1/chat/completions') { expect(new Headers(init.headers).get('authorization')).toBe(`Bearer ${OPENAI_KEY}`); return openai; }
      return answer(200, {candidates: [{content: {role: 'model', parts: [{text: 'Lời thoại từ Gemini'}]}}]});
    };
    const keyed = createKeyedFetch(keys, upstream);
    const proxy = createAiProxy(keyed, {bridge: createChatBridge({store: keys, keyedFetch: keyed, env: {}})});
    const call = async (pathname = GEMINI, body = ask) => {
      const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {method: 'POST', headers: {'content-type': 'application/json', 'x-goog-api-key': 'AIza-env'}});
      let status, sent, type;
      await proxy(req, {writeHead: (s, h) => { status = s; type = h['content-type']; }, end: (b) => { sent = String(b); }}, new URL(`http://ui:4174/api/ai/gemini${pathname}`));
      return {status, type, sent};
    };
    const text = (r) => JSON.parse(r.sent).candidates[0].content.parts[0].text;
    expect(text(await call())).toBe('Lời thoại từ Gemini');
    await keys.setSettings({chat: 'openai'});
    expect(text(await call())).toBe('Lời thoại từ OpenAI');
    // Speech still goes to Gemini.
    expect(text(await call('/v1beta/models/gemini-tts:generateContent', {...ask, generationConfig: {responseModalities: ['AUDIO']}}))).toBe('Lời thoại từ Gemini');
    // Out of credit: the same request goes to Gemini.
    openai = answer(429, {error: {code: 'insufficient_quota'}});
    expect(text(await call())).toBe('Lời thoại từ Gemini');
    // A streaming caller gets one server-sent event.
    openai = completion('Một lần');
    const streamed = await call('/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse');
    expect(streamed.type).toBe('text/event-stream');
    expect(JSON.parse(streamed.sent.replace(/^data: /, '')).candidates[0].content.parts[0].text).toBe('Một lần');
    expect(calls.filter((url) => url.includes('openai')).length).toBe(3);
  });

  it('only lets an admin switch to OpenAI once there is a key', async () => {
    const keys = await store();
    const api = createKeysApi({store: keys, env: {}, fetchImpl: async () => answer(200, {})});
    const patch = async (data) => {
      const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(data))]), {method: 'PATCH'});
      let status, sent;
      await api(req, {writeHead: (s) => { status = s; }, end: (b) => { sent = JSON.parse(b); }}, new URL('http://x/api/keys/settings'), {username: 'hao'});
      return {status, sent};
    };
    expect((await patch({chat: 'openai'})).status).toBe(400);
    await keys.add('openai', {key: OPENAI_KEY});
    const ok = await patch({chat: 'openai', chatModel: 'gpt-4.1-mini'});
    expect(ok.sent.settings).toEqual({chat: 'openai', chatModel: 'gpt-4.1-mini'});
    expect((await patch({chatModel: 'bad model; rm'})).status).toBe(400);
  });
});
