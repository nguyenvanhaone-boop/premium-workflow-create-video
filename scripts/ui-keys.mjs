// AI provider keys managed from Studio (Khoá API), so a key that runs out of
// quota can be replaced without editing .env or restarting anything.
//
// - Keys are kept in n8n/data/kinora-keys.json, encrypted with a key derived
//   from KINORA_WEBHOOK_SECRET, and never sent back to the browser.
// - Every call to a provider (from this server, and from n8n through
//   /api/ai/<provider>/…) tries the Studio keys in order, then the key the
//   caller brought (the one from .env). A key that answers "quota exhausted"
//   rests until its quota resets and the same request goes to the next key.
// - Gemini quotas are per model, so a Gemini key rests only for that model.
import {createCipheriv, createDecipheriv, randomBytes, randomUUID, scryptSync} from 'node:crypto';
import {mkdir, readFile, rename, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';

/** Placeholder put in process.env when a provider only has Studio keys, so "is it configured?" checks pass. */
export const POOL_PLACEHOLDER = 'kinora-key-pool';

export const PROVIDERS = {
  gemini: {label: 'Google Gemini', use: 'Viết kịch bản, chấm điểm, Director, đọc lời (TTS), tìm ảnh người thật, gợi ý', env: ['GEMINI_API_KEY'], origin: 'https://generativelanguage.googleapis.com', get: 'https://aistudio.google.com/app/apikey'},
  groq: {label: 'Groq', use: 'Nghe lại giọng đọc để căn thời gian (Whisper), nhập giọng nói, gợi ý', env: ['GROQ_API_KEY'], origin: 'https://api.groq.com', get: 'https://console.groq.com/keys'},
  cloudflare: {label: 'Cloudflare Workers AI', use: 'Vẽ ảnh minh hoạ, đọc ảnh đính kèm', env: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'], origin: 'https://api.cloudflare.com', get: 'https://dash.cloudflare.com/profile/api-tokens'},
  unsplash: {label: 'Unsplash', use: 'Ảnh chụp đẹp có sẵn cho cảnh minh hoạ (tìm trước Wikimedia Commons). Dùng Access Key của một app trên Unsplash Developers; bản demo được 50 lượt mỗi giờ', env: ['UNSPLASH_ACCESS_KEY'], origin: 'https://api.unsplash.com', get: 'https://unsplash.com/oauth/applications'},
  pexels: {label: 'Pexels', use: 'Ảnh chụp có sẵn cho cảnh minh hoạ', env: ['PEXELS_API_KEY'], origin: 'https://api.pexels.com', get: 'https://www.pexels.com/api/'},
  openai: {label: 'OpenAI (tạo ảnh, trả phí)', use: 'Vẽ ảnh minh hoạ khi slide không có hình và không tìm được ảnh thật. Cần khoá OpenAI API có nạp tiền; gói ChatGPT Plus không dùng được', env: ['OPENAI_API_KEY'], origin: 'https://api.openai.com', get: 'https://platform.openai.com/api-keys'},
};

const MINUTE = 60_000;
export const mask = (key) => (key.length <= 10 ? '••••' : `${key.slice(0, 4)}…${key.slice(-4)}`);

/** Next midnight in a time zone (Gemini quotas reset at midnight Pacific, the others at midnight UTC). */
export function nextMidnight(now, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'})
    .formatToParts(now).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
  const elapsed = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 + (now.getTime() % 1000);
  return new Date(now.getTime() - elapsed + 24 * 60 * MINUTE);
}

/**
 * What a failed answer means for the key: `quota` (rest until `until`), `invalid`
 * (the key itself is refused) or null (the request is at fault; another key will not help).
 */
export function classifyFailure(provider, status, text, headers, now = new Date()) {
  const body = String(text || '');
  if (status === 401 || /API_KEY_INVALID|API key not valid|invalid api key|Invalid API Key|Authentication error/i.test(body)) return {kind: 'invalid', until: new Date(now.getTime() + 30 * MINUTE)};
  if (status === 403 && provider !== 'cloudflare') return {kind: 'invalid', until: new Date(now.getTime() + 30 * MINUTE)};
  // OpenAI out of credit: nothing comes back until someone tops up, so rest the key for hours.
  if (/insufficient_quota|billing_hard_limit/i.test(body)) return {kind: 'quota', until: new Date(now.getTime() + 6 * 60 * MINUTE)};
  const daily = /per ?day|PerDay|daily|allocation|requests per day|RPD|TPD/i.test(body);
  if (status === 429 || (provider === 'cloudflare' && /allocation|exceeded/i.test(body))) {
    if (daily) return {kind: 'quota', until: nextMidnight(now, provider === 'gemini' ? 'America/Los_Angeles' : 'UTC'), daily: true};
    // Gemini puts the wait in the body ("retryDelay": "37s"), others in Retry-After.
    const retry = Number(headers?.get?.('retry-after') || body.match(/"retryDelay":\s*"(\d+)(?:\.\d+)?s"/)?.[1]);
    return {kind: 'quota', until: new Date(now.getTime() + (Number.isFinite(retry) && retry > 0 ? Math.min(retry, 600) * 1000 : MINUTE))};
  }
  return null;
}

/** The provider an upstream URL belongs to, or null. */
export function providerOf(url) {
  const href = String(url);
  return Object.keys(PROVIDERS).find((id) => href.startsWith(PROVIDERS[id].origin + '/') && (id !== 'cloudflare' || /\/accounts\/[^/]+\/ai\//.test(href))) || null;
}

/**
 * Rate-limit headers (x-ratelimit-limit|remaining|reset[-dimension]) as Groq, OpenAI, Pexels and
 * Unsplash send them, read into {dimension: {limit, remaining, resetAt, at}}. Gemini sends none.
 */
export function readRateHeaders(headers, now = new Date()) {
  const dims = {};
  for (const [name, value] of headers?.entries?.() || []) {
    const m = name.toLowerCase().match(/^x-ratelimit-(limit|remaining|reset)(?:-([a-z-]+))?$/);
    if (!m) continue;
    const dim = (dims[m[2] || 'requests'] ||= {});
    if (m[1] === 'reset') { const at = resetTime(value, now); if (at) dim.resetAt = at.toISOString(); }
    else if (Number.isFinite(Number(value)) && value !== '') dim[m[1]] = Number(value);
  }
  return Object.fromEntries(Object.entries(dims).filter(([, d]) => Number.isFinite(d.limit) && Number.isFinite(d.remaining) && d.limit > 0)
    .map(([dim, d]) => [dim, {...d, at: now.toISOString()}]));
}

/** "2m59.56s", "6ms", "1h0m", seconds, or a Unix time (Pexels) → the moment the limit resets. */
export function resetTime(value, now = new Date()) {
  const text = String(value || '').trim();
  if (/^\d+(\.\d+)?$/.test(text)) { const n = Number(text); return new Date(n > 1e9 ? n * 1000 : now.getTime() + n * 1000); }
  let ms = 0, matched = false;
  for (const [, n, unit] of text.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) { matched = true; ms += Number(n) * {ms: 1, s: 1000, m: MINUTE, h: 60 * MINUTE}[unit]; }
  return matched ? new Date(now.getTime() + ms) : null;
}

/** Gemini's 429 names the quota it hit; a per-day one carries its size ("quotaValue"). */
export function geminiDailyLimit(text) {
  let body;
  try { body = JSON.parse(String(text || '')); } catch { return null; }
  // Violations sit under error.details[].violations[]; walk the whole body so a changed layout still works.
  const found = [];
  const walk = (value) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') {
      if (/PerDay/.test(String(value.quotaId || '')) && Number(value.quotaValue) > 0) found.push(Number(value.quotaValue));
      Object.values(value).forEach(walk);
    }
  };
  walk(body);
  return found.length ? Math.min(...found) : null;
}

/** The day a usage count belongs to: Gemini quotas reset at midnight Pacific, the others at midnight UTC. */
const quotaDay = (provider, now) => new Intl.DateTimeFormat('en-CA', {timeZone: provider === 'gemini' ? 'America/Los_Angeles' : 'UTC'}).format(now);

/** How long each provider's header limits last, as each documents them (Groq: requests per day, tokens per minute). */
const PERIODS = {groq: {requests: 'ngày', tokens: 'phút'}, openai: {requests: 'phút', tokens: 'phút'}, pexels: {requests: 'tháng'}, unsplash: {requests: 'giờ'}};

/**
 * What a call is for, so header limits of different models are kept apart (Groq limits each model
 * on its own; Kinora uses one model per endpoint): "whisper", "chat", "image"…, or "*".
 */
export function featureOf(url) {
  const path = new URL(String(url)).pathname;
  if (/\/audio\/(transcriptions|translations)$/.test(path)) return 'whisper';
  if (/\/audio\/speech$/.test(path)) return 'tts';
  if (/\/chat\/completions$|\/responses$/.test(path)) return 'chat';
  if (/\/images\//.test(path)) return 'image';
  return '*';
}

/** Rate-limit scope: Gemini quotas are per model. */
const scopeOf = (provider, url) => (provider === 'gemini' && String(url).match(/\/models\/([^/:?]+)/)?.[1]) || '*';

/** The key a caller attached to a request, so it can be the last one tried. */
export function callerKey(provider, url, headers) {
  const u = new URL(String(url));
  const bearer = headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  const key = provider === 'gemini' ? headers.get('x-goog-api-key') || u.searchParams.get('key')
    : provider === 'pexels' ? headers.get('authorization')
    : provider === 'unsplash' ? headers.get('authorization')?.replace(/^Client-ID\s+/i, '').trim() : bearer;
  if (!key || key === POOL_PLACEHOLDER) return null;
  return {id: 'env', key, account: provider === 'cloudflare' ? u.pathname.match(/\/accounts\/([^/]+)\//)?.[1] : undefined};
}

/** The same request, signed with another key. */
export function signWith(provider, url, headers, {key, account}) {
  const u = new URL(String(url));
  const out = new Headers(headers);
  if (provider === 'gemini') { u.searchParams.delete('key'); out.set('x-goog-api-key', key); }
  else if (provider === 'pexels') out.set('authorization', key);
  else if (provider === 'unsplash') out.set('authorization', `Client-ID ${key}`);
  else out.set('authorization', `Bearer ${key}`);
  if (provider === 'cloudflare' && account) u.pathname = u.pathname.replace(/\/accounts\/[^/]+\//, `/accounts/${encodeURIComponent(account)}/`);
  return {url: u.href, headers: out};
}

/** Encrypted key file. Status (last use, resting until…) is kept beside each key. */
export async function openKeyStore(file, {secret}) {
  if (!secret) throw new Error('Thiếu KINORA_WEBHOOK_SECRET để mã hoá khoá API.');
  const cipherKey = scryptSync(secret, 'kinora-api-keys', 32);
  const seal = (text) => { const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', cipherKey, iv); const data = Buffer.concat([c.update(text, 'utf8'), c.final()]); return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.'); };
  const open = (sealed) => { const [iv, tag, data] = sealed.split('.').map((s) => Buffer.from(s, 'base64')); const d = createDecipheriv('aes-256-gcm', cipherKey, iv); d.setAuthTag(tag); return Buffer.concat([d.update(data), d.final()]).toString('utf8'); };

  const info = await stat(file).catch(() => null);
  const data = info ? JSON.parse(await readFile(file, 'utf8')) : {keys: []};
  if (!Array.isArray(data.keys)) throw new Error('Invalid key store');
  // Status of the .env keys (never the keys themselves: only their ends, counts and limits) is
  // kept too, so quota bars survive a restart. A different .env key starts from nothing (see view()).
  data.env ||= {};
  let pending = Promise.resolve(), timer = null;
  const persist = (soon = false) => {
    const write = () => { timer = null; const snapshot = JSON.stringify(data, null, 2); pending = pending.catch(() => {}).then(async () => { await mkdir(path.dirname(file), {recursive: true}); await writeFile(file + '.tmp', snapshot, {mode: 0o600}); await rename(file + '.tmp', file); }); return pending; };
    if (!soon) { clearTimeout(timer); return write(); }
    if (!timer) { timer = setTimeout(write, 2000); timer.unref?.(); }
    return pending;
  };
  const statusOf = (provider, id) => {
    if (id !== 'env') return data.keys.find((k) => k.provider === provider && k.id === id);
    return (data.env[provider] ||= {rest: {}});
  };

  // A key sealed with another KINORA_WEBHOOK_SECRET cannot be opened: it is skipped (and shown as such)
  // so the other keys and the .env key keep working.
  const readable = (k) => { try { return open(k.secret); } catch { return null; } };

  return {
    /** Studio keys for a provider in the order they are tried, decrypted, skipping those resting for this scope. */
    candidates(provider, scope = '*', now = Date.now()) {
      return data.keys.filter((k) => k.provider === provider && !k.disabled).flatMap((k) => {
        const key = readable(k);
        return key ? [{id: k.id, key, account: k.account, resting: Math.max(k.rest?.[scope] || 0, k.rest?.['*'] || 0) > now}] : [];
      });
    },
    /** Records what a key's call returned. */
    report(provider, id, scope, outcome, now = new Date()) {
      const k = statusOf(provider, id);
      if (!k) return;
      k.rest ||= {};
      if (outcome.rates && Object.keys(outcome.rates).length) k.rates = {...k.rates, [outcome.feature || '*']: outcome.rates};
      if (outcome.dailyLimit) k.dailyLimit = {...k.dailyLimit, [scope]: outcome.dailyLimit};
      if (outcome.ok) {
        k.lastOkAt = now.toISOString(); k.uses = (k.uses || 0) + 1; delete k.rest[scope];
        this.count(provider, id, scope, {requests: 1}, now);
      } else {
        k.lastError = {at: now.toISOString(), status: outcome.status, kind: outcome.kind, scope, message: String(outcome.message || '').slice(0, 200)};
        if (outcome.until) k.rest[outcome.kind === 'invalid' ? '*' : scope] = outcome.until.getTime();
      }
      persist(true);
    },
    /** Adds to a key's usage today (requests, tokens) for one model; a new day starts from zero. */
    count(provider, id, scope, {requests = 0, tokens = 0}, now = new Date()) {
      const k = statusOf(provider, id);
      if (!k) return;
      const day = quotaDay(provider, now);
      if (k.usage?.day !== day) k.usage = {day, models: {}};
      const m = (k.usage.models[scope] ||= {requests: 0, tokens: 0});
      m.requests += requests; m.tokens += tokens;
      persist(true);
    },
    resting(provider, id, scope = '*', now = Date.now()) { const k = statusOf(provider, id); return Math.max(k?.rest?.[scope] || 0, k?.rest?.['*'] || 0) > now; },
    has(provider) { return data.keys.some((k) => k.provider === provider && !k.disabled && readable(k)); },
    async add(provider, {label, key, account}, by) {
      if (!PROVIDERS[provider]) throw Object.assign(new Error('Nhà cung cấp không hợp lệ.'), {status: 400});
      const value = String(key || '').trim();
      if (value.length < 10 || value.length > 400 || /\s/.test(value)) throw Object.assign(new Error('Khoá API không hợp lệ.'), {status: 400});
      if (provider === 'cloudflare' && !/^[a-f0-9]{32}$/i.test(String(account || '').trim())) throw Object.assign(new Error('Cloudflare cần Account ID (32 ký tự hex).'), {status: 400});
      if (this.candidates(provider).some((k) => k.key === value)) throw Object.assign(new Error('Khoá này đã có trong danh sách.'), {status: 409});
      const entry = {id: randomUUID().slice(0, 8), provider, label: String(label || '').trim().slice(0, 40) || `Khoá ${data.keys.filter((k) => k.provider === provider).length + 1}`,
        hint: mask(value), secret: seal(value), account: provider === 'cloudflare' ? String(account).trim() : undefined, addedAt: new Date().toISOString(), addedBy: by, rest: {}};
      data.keys.push(entry);
      await persist();
      return entry;
    },
    async update(provider, id, patch) {
      const k = statusOf(provider, id);
      if (!k || id === 'env') throw Object.assign(new Error('Không tìm thấy khoá.'), {status: 404});
      if (patch.label !== undefined) k.label = String(patch.label).trim().slice(0, 40) || k.label;
      if (patch.disabled !== undefined) k.disabled = Boolean(patch.disabled);
      if (patch.clear) k.rest = {};
      if (patch.move) {
        const mine = data.keys.filter((x) => x.provider === provider);
        const at = mine.indexOf(k), to = at + (patch.move === 'up' ? -1 : 1);
        if (to >= 0 && to < mine.length) { const a = data.keys.indexOf(k), b = data.keys.indexOf(mine[to]); [data.keys[a], data.keys[b]] = [data.keys[b], data.keys[a]]; }
      }
      await persist();
    },
    async remove(provider, id) {
      const at = data.keys.findIndex((k) => k.provider === provider && k.id === id);
      if (at < 0) throw Object.assign(new Error('Không tìm thấy khoá.'), {status: 404});
      data.keys.splice(at, 1);
      await persist();
    },
    /** What the admin page shows: never the key, only its first and last characters. */
    view(env = process.env, now = Date.now()) {
      const row = (k, id, provider) => ({id, label: k.label, hint: k.hint, account: k.account ? mask(k.account) : undefined, disabled: Boolean(k.disabled), unreadable: id !== 'env' && !readable(k), addedAt: k.addedAt, addedBy: k.addedBy,
        lastOkAt: k.lastOkAt, lastError: k.lastError, uses: k.uses || 0, resting: Object.entries(k.rest || {}).filter(([, until]) => until > now).map(([scope, until]) => ({scope, until: new Date(until).toISOString()})),
        meters: meters(provider, k)});
      // What is left of each limit: from the provider's own headers, or (Gemini, which sends none)
      // counted here since the daily reset, against the daily limit learned from its first 429.
      const meters = (provider, k) => {
        const out = Object.entries(k.rates || {}).flatMap(([feature, dims]) => Object.entries(dims).map(([dim, r]) => {
          const reset = r.resetAt && Date.parse(r.resetAt) <= now;
          return {kind: dim, feature: feature === '*' ? undefined : feature, limit: r.limit, remaining: reset ? r.limit : Math.min(r.remaining, r.limit), period: PERIODS[provider]?.[dim], resetAt: reset ? undefined : r.resetAt, at: r.at};
        }));
        if (provider === 'gemini') {
          const today = k.usage?.day === quotaDay('gemini', new Date(now)) ? k.usage.models : {};
          const models = new Set([...Object.keys(today), ...Object.keys(k.dailyLimit || {})]);
          const resetAt = nextMidnight(new Date(now), 'America/Los_Angeles').toISOString();
          for (const model of [...models].filter((m) => m !== '*').sort()) {
            const used = today[model] || {requests: 0, tokens: 0};
            const limit = k.dailyLimit?.[model];
            const resting = Math.max(k.rest?.[model] || 0, k.rest?.['*'] || 0) > now;
            out.push({kind: 'model', model, used: used.requests, tokens: used.tokens, limit, remaining: resting ? 0 : limit ? Math.max(0, limit - used.requests) : undefined, period: 'ngày', resetAt});
          }
        }
        return out;
      };
      return Object.entries(PROVIDERS).map(([id, p]) => {
        const envKey = env[p.env[0]]?.trim();
        // Stored status belongs to the .env key whose ends it recorded; a new key starts clean.
        if (envKey && envKey !== POOL_PLACEHOLDER) {
          const seen = data.env[id]?.hint;
          if (seen && seen !== mask(envKey)) data.env[id] = {rest: {}, hint: mask(envKey)};
          else (data.env[id] ||= {rest: {}}).hint = mask(envKey);
        }
        const fromEnv = envKey && envKey !== POOL_PLACEHOLDER ? {...row({...statusOf(id, 'env'), label: 'Từ file .env', hint: mask(envKey)}, 'env', id), env: true} : null;
        return {id, label: p.label, use: p.use, get: p.get, needsAccount: id === 'cloudflare',
          keys: [...data.keys.filter((k) => k.provider === id).map((k) => row(k, k.id, id)), ...(fromEnv ? [fromEnv] : [])]};
      });
    },
    /** Studio-wide AI choices: `chat` is 'gemini' (default) or 'openai' for the script agents, `chatModel` the OpenAI model. */
    settings: () => ({chat: 'gemini', ...(data.settings || {})}),
    async setSettings(patch) {
      const next = {...(data.settings || {})};
      if (patch.chat !== undefined) {
        if (!['gemini', 'openai'].includes(patch.chat)) throw Object.assign(new Error('Chỉ chọn được Gemini hoặc OpenAI.'), {status: 400});
        next.chat = patch.chat;
      }
      if (patch.chatModel !== undefined) {
        const model = String(patch.chatModel).trim();
        if (model && !/^[a-z0-9][a-z0-9._:-]{1,60}$/i.test(model)) throw Object.assign(new Error('Tên model không hợp lệ.'), {status: 400});
        next.chatModel = model || undefined;
      }
      data.settings = next;
      await persist();
    },
    flush: () => persist(),
  };
}

/** Re-sendable request bodies; a stream can only go once. */
const replayable = (body) => body == null || typeof body === 'string' || body instanceof Uint8Array || body instanceof ArrayBuffer || body instanceof URLSearchParams
  || (typeof FormData !== 'undefined' && body instanceof FormData) || (typeof Blob !== 'undefined' && body instanceof Blob);

/**
 * fetch that signs provider calls with the Studio keys and moves on to the next
 * key when one is out of quota. Anything else goes straight to `fetchImpl`.
 */
export function createKeyedFetch(store, fetchImpl = globalThis.fetch, {now = () => new Date()} = {}) {
  return async function keyedFetch(input, init = {}) {
    if (typeof input !== 'string' && !(input instanceof URL)) return fetchImpl(input, init);
    const provider = providerOf(input);
    if (!provider) return fetchImpl(input, init);
    const headers = new Headers(init.headers);
    const scope = scopeOf(provider, input);
    const own = callerKey(provider, input, headers);
    const keys = [...store.candidates(provider, scope, now().getTime()), ...(own ? [{...own, resting: store.resting(provider, 'env', scope, now().getTime())}] : [])];
    if (!keys.length) return fetchImpl(input, init);
    // Resting keys go last: if every key is resting, still try them rather than fail without asking.
    const order = [...keys.filter((k) => !k.resting), ...keys.filter((k) => k.resting)];
    const once = !replayable(init.body);
    let last;
    for (const k of order) {
      const signed = signWith(provider, input, headers, k);
      const response = await fetchImpl(signed.url, {...init, headers: signed.headers});
      const rates = readRateHeaders(response.headers, now());
      const feature = featureOf(input);
      if (response.ok) {
        store.report(provider, k.id, scope, {ok: true, rates, feature}, now());
        // Gemini reports tokens only in the body (the last usageMetadata of a stream); read a copy.
        if (provider === 'gemini') response.clone().text().then((text) => {
          const tokens = Number([...text.matchAll(/"totalTokenCount":\s*(\d+)/g)].at(-1)?.[1]);
          if (tokens > 0) store.count(provider, k.id, scope, {tokens}, now());
        }).catch(() => {});
        return response;
      }
      const text = await response.clone().text().catch(() => '');
      const verdict = classifyFailure(provider, response.status, text, response.headers, now());
      if (!verdict) return response;
      store.report(provider, k.id, scope, {status: response.status, kind: verdict.kind, until: verdict.until, rates, feature, dailyLimit: provider === 'gemini' ? geminiDailyLimit(text) : null, message: text.replace(/\s+/g, ' ').slice(0, 200)}, now());
      last = response;
      if (once) break;
    }
    return last;
  };
}

/**
 * /api/ai/<provider>/<path>: n8n's Gemini and Groq calls come here (local
 * network only) and are sent on with the Studio keys.
 */
export function createAiProxy(keyedFetch, {bridge} = {}) {
  return async function proxy(req, res, url) {
    const [, , , provider, ...rest] = url.pathname.split('/');
    if (!['gemini', 'groq'].includes(provider) || !rest.length) { res.writeHead(404, {'content-type': 'application/json'}); return res.end(JSON.stringify({error: 'Không có nhà cung cấp này.'})); }
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 40_000_000) { res.writeHead(413); return res.end(); } chunks.push(chunk); }
    const headers = new Headers();
    for (const name of ['content-type', 'accept', 'x-goog-api-key', 'authorization', 'x-goog-api-client']) if (req.headers[name]) headers.set(name, String(req.headers[name]));
    // Plain text Gemini requests may be answered by OpenAI instead (ui-chat-bridge.mjs).
    if (provider === 'gemini' && bridge && req.method === 'POST') {
      const answered = await bridge(`/${rest.join('/')}`, url.search, Buffer.concat(chunks));
      if (answered) { res.writeHead(answered.status, {'content-type': answered.contentType, 'cache-control': 'no-store'}); return res.end(answered.body); }
    }
    const target = `${PROVIDERS[provider].origin}/${rest.join('/')}${url.search}`;
    const response = await keyedFetch(target, {method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks), signal: AbortSignal.timeout(300_000)});
    const out = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, {'content-type': response.headers.get('content-type') || 'application/json', 'cache-control': 'no-store'});
    res.end(out);
  };
}

/**
 * Rough shape of each provider's keys. Checked before anything is sent out, so a
 * wrong paste (or a password the browser filled in) never leaves Kinora.
 */
const KEY_SHAPES = {
  // Google issues both the classic AIza… keys and newer AQ.… keys.
  gemini: [/^(AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_.-]{20,})$/, 'Khoá Gemini bắt đầu bằng AIza hoặc AQ.'],
  groq: [/^gsk_[0-9A-Za-z]{20,}$/, 'Khoá Groq bắt đầu bằng gsk_.'],
  cloudflare: [/^[0-9A-Za-z_-]{30,}$/, 'API token Cloudflare gồm chữ, số, - và _, dài từ 30 ký tự.'],
  pexels: [/^[0-9A-Za-z]{40,}$/, 'Khoá Pexels gồm chữ và số, dài từ 40 ký tự.'],
  unsplash: [/^[0-9A-Za-z_-]{30,}$/, 'Dán Access Key của app Unsplash (không phải Secret key).'],
  openai: [/^sk-[0-9A-Za-z_-]{20,}$/, 'Khoá OpenAI bắt đầu bằng sk-.'],
};
export const keyShapeError = (provider, key) => (KEY_SHAPES[provider] && !KEY_SHAPES[provider][0].test(String(key || '').trim()) ? KEY_SHAPES[provider][1] : null);

/** A cheap call that tells whether a key works (and whether it is out of quota right now). */
export async function testKey(provider, {key, account}, fetchImpl = globalThis.fetch) {
  const call = {
    gemini: ['https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {'x-goog-api-key': key}],
    groq: ['https://api.groq.com/openai/v1/models', {authorization: `Bearer ${key}`}],
    cloudflare: [`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account || '')}/ai/models/search?per_page=1`, {authorization: `Bearer ${key}`}],
    pexels: ['https://api.pexels.com/v1/search?query=coffee&per_page=1', {authorization: key}],
    unsplash: ['https://api.unsplash.com/photos?per_page=1', {authorization: `Client-ID ${key}`}],
    openai: ['https://api.openai.com/v1/models', {authorization: `Bearer ${key}`}],
  }[provider];
  try {
    const response = await fetchImpl(call[0], {headers: call[1], signal: AbortSignal.timeout(15000)});
    // Some providers (Pexels, Unsplash) send their limits even on this cheap call.
    const rates = readRateHeaders(response.headers);
    if (response.ok) return {ok: true, rates};
    const text = await response.text().catch(() => '');
    const verdict = classifyFailure(provider, response.status, text, response.headers);
    return {ok: false, status: response.status, kind: verdict?.kind || 'error', until: verdict?.until, message: verdict?.kind === 'quota' ? 'Khoá đúng nhưng đang hết lượt dùng.' : verdict?.kind === 'invalid' ? 'Nhà cung cấp từ chối khoá này.' : `Lỗi ${response.status}.`};
  } catch (error) {
    return {ok: false, kind: 'error', message: `Không gọi được ${PROVIDERS[provider].label}: ${error.message}`};
  }
}

/** /api/keys (admin only): list, add, edit, test and remove keys. */
export function createKeysApi({store, env = process.env, fetchImpl = globalThis.fetch, onChange = () => {}}) {
  const send = (res, status, data) => { res.writeHead(status, {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}); res.end(JSON.stringify(data)); };
  const read = async (req) => { let text = ''; for await (const chunk of req) { text += chunk; if (text.length > 8000) throw Object.assign(new Error('Payload quá lớn.'), {status: 413}); } return JSON.parse(text || '{}'); };
  return async function keysApi(req, res, url, user) {
    try { return await handle(req, res, url, user); }
    catch (error) { if (!error.status) throw error; return send(res, error.status, {error: error.message}); }
  };
  async function handle(req, res, url, user) {
    const [, , , provider, id, action] = url.pathname.split('/');
    const all = () => ({providers: store.view(env), settings: store.settings()});
    if (!provider && req.method === 'GET') return send(res, 200, all());
    if (provider === 'settings' && !id && req.method === 'PATCH') {
      const patch = await read(req);
      if (patch.chat === 'openai' && !store.has('openai') && !env.OPENAI_API_KEY?.trim()) return send(res, 400, {error: 'Thêm khoá OpenAI trước khi dùng OpenAI cho viết kịch bản.'});
      await store.setSettings(patch);
      return send(res, 200, all());
    }
    if (!PROVIDERS[provider]) return send(res, 404, {error: 'Nhà cung cấp không hợp lệ.'});
    if (!id && req.method === 'POST') {
      const input = await read(req);
      const shape = keyShapeError(provider, input.key);
      if (shape) return send(res, 400, {error: `Khoá không đúng định dạng: ${shape} Khoá chưa được gửi đi đâu.`});
      const result = await testKey(provider, {key: String(input.key || '').trim(), account: String(input.account || '').trim()}, fetchImpl);
      // A key out of quota today is still worth keeping; a refused key is not.
      if (!result.ok && result.kind !== 'quota') return send(res, 400, {error: `Khoá chưa dùng được: ${result.message}`});
      const entry = await store.add(provider, input, user?.username || 'local');
      onChange();
      return send(res, 201, {id: entry.id, test: result, ...all()});
    }
    if (id && req.method === 'DELETE') { await store.remove(provider, id); onChange(); return send(res, 200, all()); }
    if (id && action === 'test' && req.method === 'POST') {
      const k = id === 'env' ? {key: env[PROVIDERS[provider].env[0]], account: env.CLOUDFLARE_ACCOUNT_ID} : store.candidates(provider).find((c) => c.id === id);
      if (!k?.key && store.view(env).find((p) => p.id === provider)?.keys.some((row) => row.id === id && row.unreadable)) return send(res, 409, {error: 'Khoá này không giải mã được (KINORA_WEBHOOK_SECRET đã đổi). Xoá rồi thêm lại khoá.'});
      if (!k?.key) return send(res, 404, {error: 'Không tìm thấy khoá.'});
      const result = await testKey(provider, k, fetchImpl);
      store.report(provider, id, '*', result.ok ? {ok: true, rates: result.rates} : {status: result.status, kind: result.kind, until: result.until, message: result.message});
      delete result.rates;
      delete result.until;
      if (result.ok && id !== 'env') await store.update(provider, id, {clear: true});
      return send(res, 200, {test: result, ...all()});
    }
    if (id && req.method === 'PATCH') { await store.update(provider, id, await read(req)); onChange(); return send(res, 200, all()); }
    return send(res, 405, {error: 'Method not allowed'});
  }
}

/**
 * Lets the rest of the server see a provider as configured when its only keys
 * are in Studio: the placeholder is replaced by a real key on every call.
 */
export function syncEnv(store, env = process.env, original = {}) {
  for (const [id, p] of Object.entries(PROVIDERS)) {
    for (const name of p.env) {
      if (!(name in original)) original[name] = env[name];
      const own = original[name]?.trim();
      if (own) continue;
      if (store.has(id)) env[name] = POOL_PLACEHOLDER; else delete env[name];
    }
  }
  return original;
}
