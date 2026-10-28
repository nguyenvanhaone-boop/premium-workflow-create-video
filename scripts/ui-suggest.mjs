// Turns the user's rough idea into a few researched video briefs to pick from.
// 1. A small model turns the idea into search keywords (Vietnamese + English).
// 2. Free, keyless, reputable sources are searched in parallel: Wikipedia (vi, en) and
//    OpenAlex (peer-reviewed literature).
// 3. A model writes the briefs from those findings only, citing which sources each uses.
// Groq has its own free quota, separate from the Gemini models the workflow spends; Gemini
// and then Cloudflare Workers AI (10k free neurons a day) are the fallbacks. The user's own text is always the starting point.

import {readAttachments} from './ui-attachments.mjs';

export const MIN_IDEA = 5;
const MAX_IDEA = 2000;
const SOURCE_CHARS = 700;
const USER_AGENT = 'KinoraStudio/1.0 (student project; brief suggestions)';
const CF_MODEL = process.env.SUGGEST_CF_MODEL || '@cf/openai/gpt-oss-120b';
const MODELS = {
  keywords: [['groq', process.env.SUGGEST_GROQ_FAST_MODEL || 'openai/gpt-oss-20b'], ['gemini', process.env.SUGGEST_GEMINI_MODEL || 'gemini-3.5-flash-lite'], ['cloudflare', CF_MODEL]],
  write: [['groq', process.env.SUGGEST_GROQ_MODEL || 'openai/gpt-oss-120b'], ['groq', process.env.SUGGEST_GROQ_FAST_MODEL || 'openai/gpt-oss-20b'], ['gemini', process.env.SUGGEST_GEMINI_MODEL || 'gemini-3.5-flash-lite'], ['cloudflare', CF_MODEL]],
};

const durationText = (seconds) => seconds < 60 ? `${seconds} giây` : `${seconds / 60} phút`;
const failure = (message, status) => Object.assign(new Error(message), {status});
const clip = (text, max) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max).replace(/\s\S*$/, '')}…` : t; };

// ─── Models ──────────────────────────────────────────────────────────────────

/** OpenAI-compatible chat endpoints (Groq, Cloudflare Workers AI). */
async function askChat(label, url, model, prompt, key, fetchImpl, extra = {}) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {'content-type': 'application/json', authorization: `Bearer ${key}`},
    body: JSON.stringify({model, temperature: 0.7, max_tokens: 4096, response_format: {type: 'json_object'}, messages: [{role: 'user', content: prompt}], ...extra}),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`${label} ${model} ${response.status}`);
  return (await response.json()).choices?.[0]?.message?.content || '';
}

const askGroq = (model, prompt, key, fetchImpl) => askChat('Groq', 'https://api.groq.com/openai/v1/chat/completions', model, prompt, key, fetchImpl, {reasoning_effort: 'low'});
const askCloudflare = (model, prompt, {account, token}, fetchImpl) => askChat('Cloudflare', `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`, model, prompt, token, fetchImpl);

async function askGemini(model, prompt, key, fetchImpl) {
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-goog-api-key': key},
    body: JSON.stringify({contents: [{parts: [{text: prompt}]}], generationConfig: {temperature: 0.7, responseMimeType: 'application/json'}}),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Gemini ${model} ${response.status}`);
  return (await response.json()).candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
}

const parseJson = (text) => { const start = text.indexOf('{'); return JSON.parse(start >= 0 ? text.slice(start, text.lastIndexOf('}') + 1) : text); };

/** Tries each configured model in order until one returns JSON that `read` accepts. */
async function askJson(chain, prompt, read, {env, fetchImpl}) {
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim(), token = env.CLOUDFLARE_API_TOKEN?.trim();
  const keys = {groq: env.GROQ_API_KEY?.trim(), gemini: env.GEMINI_API_KEY?.trim(), cloudflare: account && token && {account, token}};
  const ask = {groq: askGroq, gemini: askGemini, cloudflare: askCloudflare};
  const usable = chain.filter(([provider]) => keys[provider]);
  if (!usable.length) throw failure('Chưa cấu hình GROQ_API_KEY, GEMINI_API_KEY hoặc Cloudflare Workers AI.', 503);
  const errors = [];
  for (const [provider, model] of usable) {
    try {
      const text = await ask[provider](model, prompt, keys[provider], fetchImpl);
      return read(parseJson(text));
    } catch (error) { errors.push(error.message); }
  }
  throw failure(`Không lấy được gợi ý lúc này (${errors.join('; ')}). Thử lại sau.`, 502);
}

// ─── Research ────────────────────────────────────────────────────────────────

async function getJson(url, fetchImpl) {
  const response = await fetchImpl(url, {headers: {'user-agent': USER_AGENT, accept: 'application/json'}, signal: AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error(`${new URL(url).host} ${response.status}`);
  return response.json();
}

async function searchWikipedia(lang, query, fetchImpl) {
  const params = new URLSearchParams({action: 'query', format: 'json', generator: 'search', gsrsearch: query, gsrlimit: '2', prop: 'extracts|info', exintro: '1', explaintext: '1', inprop: 'url', origin: '*'});
  const data = await getJson(`https://${lang}.wikipedia.org/w/api.php?${params}`, fetchImpl);
  return Object.values(data.query?.pages || {}).sort((a, b) => a.index - b.index)
    .filter((page) => page.extract?.trim())
    .map((page) => ({title: page.title, url: page.fullurl, publisher: `Wikipedia (${lang})`, text: clip(page.extract, SOURCE_CHARS)}));
}

const abstractText = (index) => Object.entries(index || {}).flatMap(([word, places]) => places.map((at) => [at, word])).sort((a, b) => a[0] - b[0]).map(([, word]) => word).join(' ');

async function searchOpenAlex(query, fetchImpl) {
  const params = new URLSearchParams({search: query, 'per-page': '2', filter: 'has_abstract:true,is_retracted:false,cited_by_count:>9', select: 'title,doi,id,publication_year,abstract_inverted_index,primary_location'});
  const data = await getJson(`https://api.openalex.org/works?${params}`, fetchImpl);
  return (data.results || []).map((work) => ({
    title: `${work.title}${work.publication_year ? ` (${work.publication_year})` : ''}`,
    url: work.doi || work.id,
    publisher: work.primary_location?.source?.display_name || 'OpenAlex',
    text: clip(abstractText(work.abstract_inverted_index), SOURCE_CHARS),
  })).filter((source) => source.text);
}

/** Searches every source in parallel; a source that fails or finds nothing is skipped. */
export async function research({vi, en}, fetchImpl = fetch) {
  const found = await Promise.allSettled([searchWikipedia('vi', vi, fetchImpl), searchWikipedia('en', en, fetchImpl), searchOpenAlex(en, fetchImpl)]);
  const seen = new Set();
  return found.flatMap((result) => result.status === 'fulfilled' ? result.value : [])
    .filter((source) => source.url && !seen.has(source.url) && seen.add(source.url));
}

// ─── Prompts ─────────────────────────────────────────────────────────────────

export const keywordPrompt = (idea) => [
  'Trích từ khoá tra cứu bách khoa/học thuật cho ý tưởng video dưới đây.',
  'Trả về đúng JSON: {"vi":"2–5 từ khoá tiếng Việt","en":"2–5 English keywords"}',
  `Ý tưởng: """${idea}"""`,
].join('\n');

export function suggestPrompt({idea, duration, aspect, look, sources}) {
  return [
    'Bạn là biên tập viên nội dung video giải thích/tin tức tiếng Việt, làm việc dựa trên nguồn.',
    'Người dùng đưa ra một ý tưởng thô. Hãy viết 4 bản mô tả (brief) theo 4 hướng tiếp cận khác nhau để đưa cho AI dựng phim.',
    'Giữ đúng chủ đề và mọi chi tiết người dùng đã nêu.',
    'Mỗi brief 3–5 câu: chủ đề, người xem, góc kể/cấu trúc, 1–3 dữ kiện cụ thể lấy từ NGUỒN bên dưới, và điều người xem cần nhớ.',
    'Nguồn có nhãn "Tài liệu đính kèm" là tài liệu chính người dùng đưa: ưu tiên bám sát nó.',
    'Chỉ dùng dữ kiện được viết rõ trong nguồn; con số nào không có nguyên văn trong nguồn thì KHÔNG được đưa vào. Nguồn không liên quan thì bỏ qua.',
    'Không ghi ký hiệu [1], [2] hay chữ "nguồn" trong brief; ghi số thứ tự nguồn vào trường sources.',
    `Video dài khoảng ${durationText(duration)}, khung ${aspect}${look ? `, phong cách "${look}"` : ''}; độ sâu nội dung phải vừa thời lượng này.`,
    'Các hướng nên khác nhau, ví dụ: giải thích dễ hiểu, kể chuyện, so sánh/đối lập, danh sách mẹo, lật lại hiểu lầm.',
    'Trả về đúng JSON: {"suggestions":[{"angle":"tên hướng ngắn, ≤ 5 từ","brief":"...","sources":[số thứ tự nguồn đã dùng]}]}',
    '',
    `Ý tưởng của người dùng: """${idea}"""`,
    '',
    'NGUỒN:',
    ...(sources.length ? sources.map((source, i) => `[${i + 1}] ${source.title} — ${source.publisher}\n${source.text}`) : ['(Không tìm thấy nguồn phù hợp; chỉ viết từ ý tưởng, không đưa số liệu.)']),
  ].join('\n');
}

export function readSuggestions(data, sources = []) {
  const list = (Array.isArray(data) ? data : data?.suggestions || []).map((item) => ({
    angle: clip(item?.angle, 60),
    brief: String(item?.brief || '').replace(/\s*\(?(?:nguồn\s*)?\[\d+(?:\s*[,–-]\s*\d+)*\]\)?/gi, '').replace(/\s+([.,;:])/g, '$1').trim().slice(0, 1500),
    sources: [...new Set((Array.isArray(item?.sources) ? item.sources : []).map(Number))]
      .filter((n) => Number.isInteger(n) && sources[n - 1])
      .map((n) => ({title: sources[n - 1].title, url: sources[n - 1].url, publisher: sources[n - 1].publisher})),
  })).filter((item) => item.brief.length >= 20);
  if (!list.length) throw new Error('AI không trả về gợi ý hợp lệ.');
  return list.slice(0, 4);
}

// ─── Entry point ─────────────────────────────────────────────────────────────

/** Returns up to 4 {angle, brief, sources} suggestions researched from the user's idea. */
export async function suggestBriefs(input, {env = process.env, fetchImpl = fetch} = {}) {
  const idea = String(input?.idea || '').trim().slice(0, MAX_IDEA);
  if (idea.length < MIN_IDEA) throw failure(`Nhập ý tưởng của bạn trước (ít nhất ${MIN_IDEA} ký tự).`, 400);
  const deps = {env, fetchImpl};
  const short = idea.slice(0, 200);
  const keywords = await askJson(MODELS.keywords, keywordPrompt(idea), (data) => ({vi: clip(data.vi, 120) || short, en: clip(data.en, 120) || short}), deps)
    .catch((error) => { if (error.status === 503) throw error; return {vi: short, en: short}; });
  // The user's own files come first, then what the research found.
  const attached = readAttachments(input.attachments).map((file) => ({title: file.name, url: `attachment:${file.name}`, publisher: 'Tài liệu đính kèm', text: clip(file.text, 1500)}));
  const sources = [...attached, ...await research(keywords, fetchImpl)];
  const prompt = suggestPrompt({
    idea,
    duration: Number(input.duration) || 45,
    aspect: ['9:16', '16:9', '1:1'].includes(input.aspect) ? input.aspect : '9:16',
    look: clip(input.look, 60),
    sources,
  });
  const suggestions = await askJson(MODELS.write, prompt, (data) => readSuggestions(data, sources), deps);
  return {suggestions, sources: sources.map(({title, url, publisher}) => ({title, url, publisher}))};
}

/** Small per-caller limiter so one account cannot burn the free quota. */
export function createRateLimit({limit = 6, windowMs = 60000, now = Date.now} = {}) {
  const hits = new Map();
  return (key) => {
    const t = now();
    const recent = (hits.get(key) || []).filter((at) => t - at < windowMs);
    if (recent.length >= limit) return false;
    recent.push(t); hits.set(key, recent);
    return true;
  };
}
