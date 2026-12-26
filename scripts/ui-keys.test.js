import {describe, expect, it} from 'vitest';
import {mkdtemp, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
import {POOL_PLACEHOLDER, classifyFailure, geminiDailyLimit, keyShapeError, createAiProxy, createKeyedFetch, createKeysApi, nextMidnight, openKeyStore, readRateHeaders, resetTime, syncEnv} from './ui-keys.mjs';
import {requiredRole} from './ui-auth.mjs';

const KEY_A = 'AIzaSyA-first-key-00000000000000000001'; // 39 characters, like a real key
const KEY_B = 'AIzaSyB-second-key-0000000000000000002';
const ENV_KEY = 'AIzaSyE-env-key-0000000000003';
const store = async () => openKeyStore(path.join(await mkdtemp(path.join(tmpdir(), 'kinora-keys-')), 'keys.json'), {secret: 'test-secret'});
const answer = (status, data = {}, headers = {}) => new Response(JSON.stringify(data), {status, headers: {'content-type': 'application/json', ...headers}});
const DAILY = {error: {code: 429, status: 'RESOURCE_EXHAUSTED', details: [{violations: [{quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]}]}};
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

describe('Khoá API', () => {
  it('stores keys encrypted and only ever shows their ends', async () => {
    const keys = await store();
    await keys.add('gemini', {label: 'Thái', key: KEY_A}, 'hao');
    await keys.flush();
    const [gemini] = keys.view({});
    expect(gemini.keys).toEqual([expect.objectContaining({label: 'Thái', hint: 'AIza…0001', addedBy: 'hao'})]);
    expect(JSON.stringify(keys.view({}))).not.toContain(KEY_A);
    await expect(keys.add('gemini', {key: KEY_A})).rejects.toThrow('đã có');
    await expect(keys.add('gemini', {key: 'short'})).rejects.toThrow('không hợp lệ');
    await expect(keys.add('cloudflare', {key: 'cf-token-0000000000'})).rejects.toThrow('Account ID');
  });

  it('never writes a key in plain text to disk', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'kinora-keys-'));
    const keys = await openKeyStore(path.join(dir, 'keys.json'), {secret: 'test-secret'});
    await keys.add('groq', {key: 'gsk_plain_text_key_123456'});
    const raw = await readFile(path.join(dir, 'keys.json'), 'utf8');
    expect(raw).not.toContain('gsk_plain_text_key_123456');
    const again = await openKeyStore(path.join(dir, 'keys.json'), {secret: 'test-secret'});
    expect(again.candidates('groq')[0].key).toBe('gsk_plain_text_key_123456');
  });

  it('skips a key sealed with another secret instead of failing every call', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'kinora-keys-'));
    const before = await openKeyStore(path.join(dir, 'keys.json'), {secret: 'old-secret'});
    await before.add('gemini', {label: 'Cũ', key: KEY_A});
    const after = await openKeyStore(path.join(dir, 'keys.json'), {secret: 'new-secret'});
    expect(after.candidates('gemini')).toEqual([]);
    expect(after.has('gemini')).toBe(false);
    expect(after.view({})[0].keys[0]).toMatchObject({label: 'Cũ', unreadable: true});
    const used = [];
    const response = await createKeyedFetch(after, async (url, init) => { used.push(new Headers(init.headers).get('x-goog-api-key')); return answer(200); })(GEMINI, {method: 'POST', headers: {'x-goog-api-key': ENV_KEY}, body: '{}'});
    expect(response.status).toBe(200);
    expect(used).toEqual([ENV_KEY]);
    await after.add('gemini', {label: 'Mới', key: KEY_B});
    expect(after.candidates('gemini').map((k) => k.key)).toEqual([KEY_B]);
  });

  it('knows a daily quota from a per-minute one and from a refused key', () => {
    const now = new Date('2026-11-05T03:00:00Z');
    const daily = classifyFailure('gemini', 429, JSON.stringify(DAILY), new Headers(), now);
    expect(daily).toMatchObject({kind: 'quota', daily: true});
    // Midnight in California is 08:00 UTC in November (15:00 in Vietnam).
    expect(daily.until.toISOString()).toBe('2026-11-05T08:00:00.000Z');
    expect(classifyFailure('gemini', 429, '{"retryDelay": "37s"}', new Headers(), now).until.getTime() - now.getTime()).toBe(37000);
    expect(classifyFailure('groq', 429, 'Rate limit reached on tokens per day (TPD)', new Headers(), now).until.toISOString()).toBe('2026-11-06T00:00:00.000Z');
    expect(classifyFailure('gemini', 400, '{"reason": "API_KEY_INVALID"}', new Headers(), now).kind).toBe('invalid');
    expect(classifyFailure('gemini', 400, '{"error": "bad schema"}', new Headers(), now)).toBeNull();
    expect(nextMidnight(new Date('2026-07-01T10:00:00Z'), 'America/Los_Angeles').toISOString()).toBe('2026-07-02T07:00:00.000Z');
  });

  it('moves to the next key when one runs out, and rests it only for that model', async () => {
    const keys = await store();
    await keys.add('gemini', {key: KEY_A}); await keys.add('gemini', {key: KEY_B});
    const used = [];
    const upstream = async (url, init) => { const key = new Headers(init.headers).get('x-goog-api-key'); used.push(key); return key === KEY_A ? answer(429, DAILY) : answer(200, {ok: true}); };
    const keyed = createKeyedFetch(keys, upstream, {now: () => new Date('2026-11-05T03:00:00Z')});
    const response = await keyed(GEMINI, {method: 'POST', headers: {'x-goog-api-key': ENV_KEY}, body: '{}'});
    expect(response.status).toBe(200);
    expect(used).toEqual([KEY_A, KEY_B]);
    // Key A now goes last for this model, but is still first for another.
    used.length = 0;
    await keyed(GEMINI, {method: 'POST', headers: {'x-goog-api-key': ENV_KEY}, body: '{}'});
    expect(used).toEqual([KEY_B]);
    used.length = 0;
    await keyed(GEMINI.replace('3.5-flash-lite', '3.1-flash-lite'), {method: 'POST', headers: {'x-goog-api-key': ENV_KEY}, body: '{}'});
    expect(used[0]).toBe(KEY_A);
    // Each model rests on its own: the first model's rest is recorded with its reset time.
    expect(keys.view({}, Date.parse('2026-11-05T03:00:00Z'))[0].keys[0].resting).toContainEqual({scope: 'gemini-3.5-flash-lite', until: '2026-11-05T08:00:00.000Z'});
  });

  it('falls back to the caller key last, and returns errors that another key cannot fix', async () => {
    const keys = await store();
    await keys.add('gemini', {key: KEY_A});
    const used = [];
    const upstream = async (url, init) => { const key = new Headers(init.headers).get('x-goog-api-key') || new URL(url).searchParams.get('key'); used.push(key); return key === ENV_KEY ? answer(200) : answer(429, DAILY); };
    const keyed = createKeyedFetch(keys, upstream);
    expect((await keyed(`${GEMINI}?key=${ENV_KEY}`, {method: 'POST', body: '{}'})).status).toBe(200);
    expect(used).toEqual([KEY_A, ENV_KEY]);
    const bad = createKeyedFetch(keys, async () => answer(400, {error: 'bad schema'}));
    used.length = 0;
    expect((await bad(GEMINI, {method: 'POST', body: '{}'})).status).toBe(400);
    // The placeholder is never sent anywhere as a key.
    const seen = [];
    await createKeyedFetch(keys, async (url, init) => { seen.push(new Headers(init.headers).get('x-goog-api-key')); return answer(200); })(GEMINI, {headers: {'x-goog-api-key': POOL_PLACEHOLDER}});
    expect(seen).toEqual([KEY_A]);
    // Other hosts pass through untouched.
    const other = [];
    await createKeyedFetch(keys, async (url, init) => { other.push(new Headers(init.headers).get('x-goog-api-key')); return answer(200); })('https://commons.wikimedia.org/w/api.php', {headers: {}});
    expect(other).toEqual([null]);
  });

  it('signs Unsplash calls with Client-ID', async () => {
    const keys = await store();
    await keys.add('unsplash', {key: 'unsplash-pool-key-00000000000000000'});
    const seen = [];
    await createKeyedFetch(keys, async (url, init) => { seen.push(new Headers(init.headers).get('authorization')); return answer(200); })('https://api.unsplash.com/search/photos?query=x', {headers: {authorization: 'Client-ID env-key'}});
    expect(seen).toEqual(['Client-ID unsplash-pool-key-00000000000000000']);
  });

  it('signs Cloudflare calls with the stored account and token', async () => {
    const keys = await store();
    await keys.add('cloudflare', {key: 'cf-token-000000000000', account: 'a'.repeat(32)});
    const calls = [];
    await createKeyedFetch(keys, async (url, init) => { calls.push([url, new Headers(init.headers).get('authorization')]); return answer(200); })(
      `https://api.cloudflare.com/client/v4/accounts/${POOL_PLACEHOLDER}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {method: 'POST', body: '{}'});
    expect(calls).toEqual([[`https://api.cloudflare.com/client/v4/accounts/${'a'.repeat(32)}/ai/run/@cf/black-forest-labs/flux-1-schnell`, 'Bearer cf-token-000000000000']]);
  });

  it('proxies n8n calls to the provider with the same path and body', async () => {
    const keys = await store();
    await keys.add('groq', {key: 'gsk_pool_key_0000000001'});
    const seen = [];
    const proxy = createAiProxy(createKeyedFetch(keys, async (url, init) => { seen.push({url, auth: new Headers(init.headers).get('authorization'), body: Buffer.from(init.body).toString()}); return answer(200, {text: 'xin chào'}); }));
    const req = Object.assign(Readable.from([Buffer.from('audio-bytes')]), {method: 'POST', headers: {'content-type': 'multipart/form-data; boundary=x', authorization: 'Bearer gsk_env'}});
    let status, sent;
    const res = {writeHead: (s) => { status = s; }, end: (b) => { sent = String(b); }};
    await proxy(req, res, new URL('http://ui:4174/api/ai/groq/openai/v1/audio/transcriptions'));
    expect(status).toBe(200);
    expect(JSON.parse(sent)).toEqual({text: 'xin chào'});
    expect(seen).toEqual([{url: 'https://api.groq.com/openai/v1/audio/transcriptions', auth: 'Bearer gsk_pool_key_0000000001', body: 'audio-bytes'}]);
  });

  it('refuses a paste that is not shaped like a key without sending it anywhere', async () => {
    expect(keyShapeError('gemini', KEY_A)).toBeNull();
    expect(keyShapeError('gemini', 'my-password-123')).toContain('AIza');
    expect(keyShapeError('gemini', 'AQ.Ab8RN6LxExampleNewStyleKey0123456789')).toBeNull();
    expect(keyShapeError('gemini', 'AQ.short')).toContain('AQ.');
    expect(keyShapeError('groq', 'gsk_' + 'a'.repeat(40))).toBeNull();
    expect(keyShapeError('groq', 'haonguyen0510')).toContain('gsk_');
    const keys = await store();
    let called = false;
    const api = createKeysApi({store: keys, env: {}, fetchImpl: async () => { called = true; return answer(200); }});
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({label: 'haonguyen0510', key: 'MatKhau@2026'}))]), {method: 'POST'});
    let status;
    await api(req, {writeHead: (s) => { status = s; }, end: () => {}}, new URL('http://x/api/keys/gemini'), {username: 'hao'});
    expect(status).toBe(400);
    expect(called).toBe(false);
  });

  it('only keeps a new key the provider accepts, and is admin only', async () => {
    const keys = await store();
    const call = async (method, pathname, data, fetchImpl) => {
      const api = createKeysApi({store: keys, env: {}, fetchImpl});
      const req = Object.assign(Readable.from(data ? [Buffer.from(JSON.stringify(data))] : []), {method});
      let status, sent;
      await api(req, {writeHead: (s) => { status = s; }, end: (b) => { sent = JSON.parse(b); }}, new URL(`http://x${pathname}`), {username: 'hao'});
      return {status, sent};
    };
    expect((await call('POST', '/api/keys/gemini', {key: KEY_A}, async () => answer(400, {error: {message: 'API key not valid'}}))).status).toBe(400);
    const quota = await call('POST', '/api/keys/gemini', {key: KEY_B, label: 'Duy'}, async () => answer(429, DAILY));
    expect(quota.status).toBe(201);
    expect(quota.sent.test.kind).toBe('quota');
    expect(requiredRole('GET', '/api/keys')).toBe('admin');
    expect(requiredRole('POST', '/api/ai/gemini/v1beta/models/x:generateContent')).toBe('admin');
  });

  it('marks a provider configured when only Studio has its keys', async () => {
    const keys = await store();
    const env = {GROQ_API_KEY: 'gsk_env'};
    const original = syncEnv(keys, env);
    expect(env.GEMINI_API_KEY).toBeUndefined();
    await keys.add('gemini', {key: KEY_A});
    syncEnv(keys, env, original);
    expect(env).toMatchObject({GEMINI_API_KEY: POOL_PLACEHOLDER, GROQ_API_KEY: 'gsk_env'});
  });
});

describe('thanh hạn mức của khoá', () => {
  const NOW = new Date('2026-12-26T03:00:00Z');
  const GROQ = 'https://api.groq.com/openai/v1/chat/completions';
  const GROQ_KEY = 'gsk_' + 'a'.repeat(40);

  it('reads Groq, OpenAI and Pexels rate-limit headers', () => {
    const groq = new Headers({'x-ratelimit-limit-requests': '1000', 'x-ratelimit-remaining-requests': '812', 'x-ratelimit-reset-requests': '2m59.56s',
      'x-ratelimit-limit-tokens': '6000', 'x-ratelimit-remaining-tokens': '5400', 'x-ratelimit-reset-tokens': '7.66s'});
    expect(readRateHeaders(groq, NOW)).toEqual({
      requests: {limit: 1000, remaining: 812, resetAt: '2026-12-26T03:02:59.560Z', at: NOW.toISOString()},
      tokens: {limit: 6000, remaining: 5400, resetAt: '2026-12-26T03:00:07.660Z', at: NOW.toISOString()},
    });
    // Pexels: no dimension, reset as a Unix time.
    expect(readRateHeaders(new Headers({'X-Ratelimit-Limit': '20000', 'X-Ratelimit-Remaining': '19990', 'X-Ratelimit-Reset': '1798800000'}), NOW).requests)
      .toEqual({limit: 20000, remaining: 19990, resetAt: new Date(1798800000 * 1000).toISOString(), at: NOW.toISOString()});
    expect(readRateHeaders(new Headers({'content-type': 'application/json'}), NOW)).toEqual({});
    expect(resetTime('6ms', NOW).getTime() - NOW.getTime()).toBe(6);
    expect(resetTime('1h2m', NOW).getTime() - NOW.getTime()).toBe(62 * 60_000);
    expect(resetTime('soon', NOW)).toBeNull();
  });

  it('shows what is left of a Groq key from its last answer, full again once the limit reset', async () => {
    const keys = await store();
    await keys.add('groq', {label: 'Lâm', key: GROQ_KEY}, 'hao');
    const headers = {'x-ratelimit-limit-requests': '1000', 'x-ratelimit-remaining-requests': '812', 'x-ratelimit-reset-requests': '2m', 'x-ratelimit-limit-tokens': '6000', 'x-ratelimit-remaining-tokens': '0', 'x-ratelimit-reset-tokens': '10s'};
    const keyed = createKeyedFetch(keys, async () => answer(200, {}, headers), {now: () => NOW});
    await keyed(GROQ, {method: 'POST', body: '{}'});
    const meters = (at) => keys.view({}, at).find((p) => p.id === 'groq').keys[0].meters;
    expect(meters(NOW.getTime())).toEqual([
      expect.objectContaining({kind: 'requests', feature: 'chat', limit: 1000, remaining: 812, period: 'ngày'}),
      expect.objectContaining({kind: 'tokens', feature: 'chat', limit: 6000, remaining: 0, period: 'phút'}),
    ]);
    // 30 s later the per-minute tokens are back.
    expect(meters(NOW.getTime() + 30_000)[1]).toMatchObject({kind: 'tokens', remaining: 6000, resetAt: undefined});
    // Whisper is limited on its own: its numbers never overwrite the chat ones.
    await keyed('https://api.groq.com/openai/v1/audio/transcriptions', {method: 'POST', body: 'audio'});
    expect(meters(NOW.getTime()).map((m) => `${m.feature}:${m.kind}`)).toEqual(['chat:requests', 'chat:tokens', 'whisper:requests', 'whisper:tokens']);
  });

  it('counts Gemini calls and tokens per model, and learns the daily limit from the first 429', async () => {
    const keys = await store();
    await keys.add('gemini', {label: 'Thái', key: KEY_A}, 'hao');
    let reply = () => answer(200, {candidates: [], usageMetadata: {promptTokenCount: 900, totalTokenCount: 1200}});
    const keyed = createKeyedFetch(keys, async () => reply(), {now: () => NOW});
    await keyed(GEMINI, {method: 'POST', body: '{}'});
    await keyed(GEMINI, {method: 'POST', body: '{}'});
    await new Promise((r) => setTimeout(r, 20)); // tokens are read from a copy of the body
    const gemini = () => keys.view({}, NOW.getTime()).find((p) => p.id === 'gemini').keys[0].meters;
    expect(gemini()).toEqual([expect.objectContaining({kind: 'model', model: 'gemini-3.5-flash-lite', used: 2, tokens: 2400, limit: undefined, remaining: undefined, period: 'ngày'})]);
    const exhausted = {error: {code: 429, status: 'RESOURCE_EXHAUSTED', details: [{'@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaDimensions: {model: 'gemini-3.5-flash-lite'}, quotaValue: '1000'}]}]}};
    expect(geminiDailyLimit(JSON.stringify(exhausted))).toBe(1000);
    expect(geminiDailyLimit(JSON.stringify(DAILY))).toBeNull();
    reply = () => answer(429, exhausted);
    await keyed(GEMINI, {method: 'POST', body: '{}'});
    expect(gemini()[0]).toMatchObject({used: 2, limit: 1000, remaining: 0});
    // Next Pacific day: the count starts again, the limit is remembered.
    const tomorrow = new Date('2026-12-27T09:00:00Z').getTime();
    expect(keys.view({}, tomorrow).find((p) => p.id === 'gemini').keys[0].meters[0]).toMatchObject({used: 0, limit: 1000, remaining: 1000});
  });

  it('keeps the .env key counts across a restart, and starts clean for another .env key', async () => {
    const file = path.join(await mkdtemp(path.join(tmpdir(), 'kinora-keys-')), 'keys.json');
    const first = await openKeyStore(file, {secret: 'test-secret'});
    const keyed = createKeyedFetch(first, async () => answer(200, {usageMetadata: {totalTokenCount: 50}}), {now: () => NOW});
    await keyed(GEMINI, {method: 'POST', headers: {'x-goog-api-key': ENV_KEY}, body: '{}'});
    await new Promise((r) => setTimeout(r, 20));
    await first.flush();
    expect(await readFile(file, 'utf8')).not.toContain(ENV_KEY);
    const again = await openKeyStore(file, {secret: 'test-secret'});
    const envRow = (store, key) => store.view({GEMINI_API_KEY: key}, NOW.getTime()).find((p) => p.id === 'gemini').keys.find((k) => k.env);
    expect(envRow(again, ENV_KEY).meters[0]).toMatchObject({model: 'gemini-3.5-flash-lite', used: 1, tokens: 50});
    expect(envRow(again, 'AIzaSyF-other-env-key-000000000004').meters).toEqual([]);
  });

  it('records the limits a test call reports (Unsplash sends them on any call)', async () => {
    const keys = await store();
    const unsplash = 'u'.repeat(43);
    const fetchImpl = async () => answer(200, [], {'X-Ratelimit-Limit': '50', 'X-Ratelimit-Remaining': '47'});
    const keysApi = createKeysApi({store: keys, env: {}, fetchImpl});
    const call = (method, pathname, data) => new Promise((resolve) => {
      const req = Readable.from(data ? [JSON.stringify(data)] : []); req.method = method;
      const res = {writeHead(status) { this.status = status; }, end(text) { resolve({status: this.status, body: JSON.parse(text)}); }};
      void keysApi(req, res, new URL(`http://x${pathname}`), {username: 'hao'});
    });
    const added = await call('POST', '/api/keys/unsplash', {label: 'Hảo', key: unsplash});
    expect(added.status).toBe(201);
    const tested = await call('POST', `/api/keys/unsplash/${added.body.id}/test`);
    expect(tested.body.test).toEqual({ok: true});
    const row = tested.body.providers.find((p) => p.id === 'unsplash').keys[0];
    expect(row.meters).toEqual([expect.objectContaining({kind: 'requests', limit: 50, remaining: 47, period: 'giờ'})]);
  });
});
