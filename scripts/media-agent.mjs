// Finds a real photo of a named person for a scene. Real people are never drawn by AI.
// Gemini drives the search with a few tools (Wikipedia, Wikimedia Commons, Openverse,
// Google Search, a page's preview image). The server keeps every candidate a tool
// returned and only accepts one the agent picks from that list whose page title,
// caption or file name names the person (no face recognition). Without a Gemini key,
// or when the agent comes back empty, the same tools run in a fixed order.
import {lookup as dnsLookup} from 'node:dns/promises';
import net from 'node:net';

const USER_AGENT = 'KinoraStudio/1.0 (student project; scene images)';
const MAX_TURNS = 6;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp'};

const plain = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const fold = (text) => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** True when `text` names the person: every part of the name as a word, or the whole name run together ("Sơn Tùng M-TP" in "son_tung_mtp.jpg"). */
export function namesPerson(name, text) {
  const parts = fold(name).split(' ').filter((part) => part.length >= 2 || /\d/.test(part));
  if (!parts.length) return false;
  const hay = fold(text);
  const words = ` ${hay} `;
  return parts.every((part) => words.includes(` ${part} `)) || hay.replace(/ /g, '').includes(fold(name).replace(/ /g, ''));
}

// ─── Fetching from the open web ──────────────────────────────────────────────

const PRIVATE = new net.BlockList();
for (const [address, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]]) PRIVATE.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [['::', 127], ['fc00::', 7], ['fe80::', 10]]) PRIVATE.addSubnet(address, prefix, 'ipv6');
// An IPv4 address written as IPv6 (::ffff:10.0.0.1) is checked as the IPv4 address it is.
const isPrivate = (address, family) => {
  const v4 = family === 6 && address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  return v4 ? PRIVATE.check(v4, 'ipv4') : PRIVATE.check(address, family === 6 ? 'ipv6' : 'ipv4');
};

/** Refuses anything but https to a public host, so a found link can never reach the VPS itself or its network. */
async function checkHost(url, lookup) {
  if (url.protocol !== 'https:') throw new Error(`Chỉ tải qua https: ${url.hostname}`);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || !host.includes('.')) throw new Error(`Không tải từ ${host}`);
  const addresses = await lookup(host, {all: true});
  if (!addresses.length || addresses.some(({address, family}) => isPrivate(address, family))) throw new Error(`Không tải từ ${host}`);
}

/** GET with every redirect hop checked the same way. */
export async function safeGet(href, {fetchImpl = fetch, lookup = dnsLookup, accept = '*/*', timeout = 15000} = {}) {
  let url = new URL(href);
  for (let hop = 0; hop < 4; hop++) {
    await checkHost(url, lookup);
    const response = await fetchImpl(url.href, {headers: {'user-agent': USER_AGENT, accept}, redirect: 'manual', signal: AbortSignal.timeout(timeout)});
    const next = response.status >= 300 && response.status < 400 && response.headers.get('location');
    if (!next) return response;
    url = new URL(next, url);
  }
  throw new Error('Quá nhiều chuyển hướng');
}

async function readCapped(response, limit) {
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > limit) throw new Error('Tệp quá lớn');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > limit) throw new Error('Tệp quá lớn');
  return bytes;
}

/** Downloads an image from the open web: {bytes, ext}. */
export async function downloadImage(href, options = {}) {
  const response = await safeGet(href, {...options, accept: 'image/*'});
  if (!response.ok) throw new Error(`Tải ảnh lỗi ${response.status}`);
  const type = (response.headers.get('content-type') || '').split(';')[0].trim();
  if (!IMAGE_TYPES[type]) throw new Error(`Không phải ảnh: ${type || 'không rõ'}`);
  return {bytes: await readCapped(response, MAX_IMAGE_BYTES), ext: IMAGE_TYPES[type]};
}

async function getJson(url, fetchImpl, timeout = 10000) {
  const response = await fetchImpl(url, {headers: {'user-agent': USER_AGENT, accept: 'application/json'}, signal: AbortSignal.timeout(timeout)});
  if (!response.ok) throw new Error(`${new URL(url).hostname} ${response.status}`);
  return response.json();
}

// ─── Tools ───────────────────────────────────────────────────────────────────
// Each returns candidates {title, caption, url, credit}; the agent sees them by id.

async function wikipediaImage({name, lang}, {fetchImpl}) {
  const wiki = lang === 'en' ? 'en' : 'vi';
  const params = new URLSearchParams({action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: String(name || ''), gsrlimit: '3',
    prop: 'pageimages|description', piprop: 'thumbnail|name', pithumbsize: '1280'});
  const pages = Object.values((await getJson(`https://${wiki}.wikipedia.org/w/api.php?${params}`, fetchImpl)).query?.pages || {}).sort((a, b) => a.index - b.index);
  return pages.filter((page) => page.thumbnail?.source && page.thumbnail.width >= 300).map((page) => ({
    title: page.title, caption: [page.description, page.pageimage].filter(Boolean).join(' · '), url: page.thumbnail.source, credit: `Wikipedia (${wiki}) · ${page.title}`,
  }));
}

/**
 * Photos of people on Commons are JPEGs; PNGs there are mostly diagrams, logos and screenshots that merely
 * mention the name in their file name (a test video got a Japanese chart titled "BLACKPINK"), so only JPEGs are offered.
 */
async function commonsSearch({query}, {fetchImpl}) {
  const params = new URLSearchParams({action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: `${query || ''} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '6',
    prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1280'});
  const pages = Object.values((await getJson(`https://commons.wikimedia.org/w/api.php?${params}`, fetchImpl)).query?.pages || {}).sort((a, b) => a.index - b.index);
  return pages.map((page) => ({page, info: page.imageinfo?.[0]})).filter(({info}) => info && info.mime === 'image/jpeg' && info.width >= 400).map(({page, info}) => {
    const meta = info.extmetadata || {};
    const author = plain(meta.Artist?.value).replace(/\(\s*more from this user\s*\)/i, '').trim().slice(0, 40);
    return {title: page.title.replace(/^File:/, ''), caption: plain(meta.ImageDescription?.value).slice(0, 200), url: info.thumburl || info.url,
      credit: [author, plain(meta.LicenseShortName?.value), 'Wikimedia Commons'].filter(Boolean).join(' · ')};
  });
}

async function openverseSearch({query}, {fetchImpl}) {
  const params = new URLSearchParams({q: String(query || ''), page_size: '6', mature: 'false'});
  // The anonymous Openverse API is slow (often 20–50 s), so it gets a longer wait and comes after the Wikimedia sources.
  const results = (await getJson(`https://api.openverse.org/v1/images/?${params}`, fetchImpl, 30000)).results || [];
  return results.filter((r) => r.url && (!r.width || r.width >= 400)).map((r) => ({
    title: r.title || '', caption: (r.tags || []).map((t) => t.name).slice(0, 8).join(', '), url: r.url,
    credit: [String(r.creator || '').slice(0, 40), r.license && `CC ${String(r.license).toUpperCase()}`, 'Openverse'].filter(Boolean).join(' · '),
  }));
}

/** Google Search through Gemini: the pages it grounded its answer on (redirect links to the real pages). */
async function webSearch({query}, {gemini, model, fetchImpl}) {
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: {'content-type': 'application/json', 'x-goog-api-key': gemini},
    body: JSON.stringify({contents: [{role: 'user', parts: [{text: `Tìm các trang web có ảnh chân dung hoặc ảnh sự kiện của: ${query}. Liệt kê ngắn các trang tìm được.`}]}], tools: [{google_search: {}}]}),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Google Search qua Gemini ${response.status}`);
  const chunks = (await response.json()).candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  return chunks.map((chunk) => chunk.web).filter((web) => web?.uri).slice(0, 6).map((web) => ({title: web.title || '', url: web.uri}));
}

const meta = (html, key) => {
  const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i'))?.[0];
  return tag ? plain(tag.match(/content=["']([^"']*)["']/i)?.[1]) : '';
};

/** A page's own preview picture (og:image) with the page title and the picture's alt text. */
async function pageImage(page, {fetchImpl, lookup}) {
  const response = await safeGet(page.url, {fetchImpl, lookup, accept: 'text/html'});
  if (!response.ok) throw new Error(`Trang trả ${response.status}`);
  const html = (await readCapped(response, MAX_PAGE_BYTES)).toString('utf8');
  const image = meta(html, 'og:image') || meta(html, 'twitter:image');
  if (!image) return [];
  const final = new URL(response.url || page.url);
  const title = meta(html, 'og:title') || plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]).slice(0, 160);
  return [{title, caption: meta(html, 'og:image:alt'), url: new URL(image, final).href, credit: final.hostname.replace(/^www\./, '')}];
}

const TOOLS = [
  {name: 'wikipedia_image', description: 'Ảnh đại diện trên Wikipedia của bài viết về một người. Thử trước tiên; lang "vi" cho người Việt, "en" cho người nước ngoài hoặc khi vi không có.',
    parameters: {type: 'object', properties: {name: {type: 'string'}, lang: {type: 'string', enum: ['vi', 'en']}}, required: ['name', 'lang']}},
  {name: 'commons_search', description: 'Tìm ảnh trên Wikimedia Commons theo từ khoá (tên người, có thể kèm sự kiện).',
    parameters: {type: 'object', properties: {query: {type: 'string'}}, required: ['query']}},
  {name: 'openverse_search', description: 'Tìm ảnh giấy phép mở (Flickr và các kho khác) qua Openverse.',
    parameters: {type: 'object', properties: {query: {type: 'string'}}, required: ['query']}},
  {name: 'web_search', description: 'Tìm trang web (báo, trang chính thức) bằng Google Search. Trả về các trang; dùng page_image để lấy ảnh của một trang.',
    parameters: {type: 'object', properties: {query: {type: 'string'}}, required: ['query']}},
  {name: 'page_image', description: 'Lấy ảnh đại diện (og:image) của một trang mà web_search đã trả về.',
    parameters: {type: 'object', properties: {page: {type: 'string', description: 'id trang, ví dụ "p1"'}}, required: ['page']}},
  {name: 'choose', description: 'Chọn ảnh cuối cùng theo id (ví dụ "c3"). Chỉ chọn ảnh có tên người trong tiêu đề hoặc chú thích.',
    parameters: {type: 'object', properties: {id: {type: 'string'}}, required: ['id']}},
  {name: 'give_up', description: 'Dừng khi đã thử mà không có ảnh nào đúng người.', parameters: {type: 'object', properties: {reason: {type: 'string'}}}},
];

async function ask(model, body, gemini, fetchImpl) {
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: {'content-type': 'application/json', 'x-goog-api-key': gemini}, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Gemini ${model} ${response.status}`);
  const content = (await response.json()).candidates?.[0]?.content;
  if (!content?.parts?.length) throw new Error('Gemini không trả lời');
  return content;
}

const SEARCH_TOOLS = new Set(['web_search', 'page_image']);

/**
 * Finds a photo of `name`. Google Search (MEDIA_WEB_SEARCH=1) needs a paid Gemini tier:
 * the free tier has no quota for it, so without the flag the agent is not offered it. `context` is what the scene is about (an English search phrase).
 * `exclude` holds photo URLs already used for this person in the video: a later scene then gets another
 * photo, found without the agent (the first pick is the one worth Gemini calls).
 * Returns {url, credit, title, steps}, or just {steps} when nothing names the person; `steps` is a short log of what was tried.
 */
export async function findPersonPhoto(name, {context = '', exclude = new Set(), env = process.env, fetchImpl = fetch, lookup = dnsLookup} = {}) {
  const gemini = env.GEMINI_API_KEY?.trim();
  const model = env.MEDIA_AGENT_MODEL?.trim() || 'gemini-3.5-flash-lite';
  const web = Boolean(gemini) && env.MEDIA_WEB_SEARCH?.trim() === '1';
  const deps = {fetchImpl, lookup, gemini, model};
  const candidates = new Map(), pages = new Map(), steps = [];
  const keep = (list) => list.slice(0, 6).map((c) => {
    const id = `c${candidates.size + 1}`;
    candidates.set(id, c);
    return {id, title: c.title.slice(0, 120), caption: c.caption.slice(0, 160), source: c.credit.slice(0, 60)};
  });
  const accept = (c) => !exclude.has(c.url) && namesPerson(name, `${c.title} ${c.caption} ${decodeURIComponent(c.url.split('/').pop() || '')}`);

  const run = async (tool, args) => {
    steps.push(`${tool}(${Object.values(args || {}).join(', ').slice(0, 60)})`);
    switch (tool) {
      case 'wikipedia_image': return {candidates: keep(await wikipediaImage(args, deps))};
      case 'commons_search': return {candidates: keep(await commonsSearch(args, deps))};
      case 'openverse_search': return {candidates: keep(await openverseSearch(args, deps))};
      case 'web_search': {
        if (!web) return {error: 'không có Google Search'};
        return {pages: (await webSearch(args, deps)).map((page) => { const id = `p${pages.size + 1}`; pages.set(id, page); return {id, title: page.title}; })};
      }
      case 'page_image': {
        const page = pages.get(String(args?.page));
        if (!page) return {error: 'chỉ dùng id trang mà web_search trả về'};
        return {candidates: keep(await pageImage(page, deps))};
      }
      default: return {error: `không có công cụ ${tool}`};
    }
  };

  if (gemini && !exclude.size) {
    const contents = [{role: 'user', parts: [{text: `Tìm MỘT ảnh thật, rõ mặt của "${name}"${context ? ` (cảnh nói về: ${context})` : ''} cho video tiếng Việt.`}]}];
    const body = () => ({
      systemInstruction: {parts: [{text: 'Bạn là trợ lý tìm ảnh. Gọi công cụ để tìm ảnh thật của đúng người được hỏi: wikipedia_image trước, rồi commons_search, rồi openverse_search' + (web ? ', cuối cùng web_search rồi page_image' : '') + '. Chỉ choose ảnh có tên người trong tiêu đề, chú thích hoặc nguồn; ưu tiên ảnh chân dung hoặc ảnh người đó đang biểu diễn. Không có ảnh đúng thì give_up.'}]},
      contents, tools: [{functionDeclarations: TOOLS.filter((tool) => web || !SEARCH_TOOLS.has(tool.name))}], toolConfig: {functionCallingConfig: {mode: 'ANY'}}, generationConfig: {temperature: 0.2},
    });
    try {
      for (let turn = 0; turn < MAX_TURNS; turn++) {
        const content = await ask(model, body(), gemini, fetchImpl);
        contents.push(content);
        const calls = content.parts.filter((part) => part.functionCall).map((part) => part.functionCall);
        if (!calls.length) break;
        const replies = [];
        let picked = null, stop = false;
        for (const call of calls) {
          let response;
          if (call.name === 'choose') {
            const chosen = candidates.get(String(call.args?.id));
            steps.push(`choose(${call.args?.id})`);
            if (!chosen) response = {error: 'id không có trong kết quả đã tìm'};
            else if (!accept(chosen)) response = {error: `tiêu đề và chú thích không có tên "${name}", chọn ảnh khác`};
            else { picked = chosen; response = {ok: true}; }
          } else if (call.name === 'give_up') {
            steps.push('give_up'); stop = true; response = {ok: true};
          } else {
            response = await run(call.name, call.args || {}).catch((error) => ({error: error.message}));
          }
          replies.push({functionResponse: {name: call.name, response, ...(call.id ? {id: call.id} : {})}});
        }
        if (picked) return {...picked, steps};
        if (stop) break;
        contents.push({role: 'user', parts: replies});
      }
    } catch (error) {
      steps.push(`agent lỗi: ${error.message}`);
    }
  }

  // Fixed order when there is no agent or it found nothing: the first candidate that names the person.
  // Another photo of someone already shown: Commons first (many photos per person), with the scene's subject.
  const fixed = exclude.size
    ? [...(context ? [['commons_search', {query: `${name} ${context}`}]] : []), ['commons_search', {query: name}], ['wikipedia_image', {name, lang: 'en'}], ['openverse_search', {query: name}]]
    : [['wikipedia_image', {name, lang: 'vi'}], ['wikipedia_image', {name, lang: 'en'}], ['commons_search', {query: name}], ['openverse_search', {query: name}]];
  for (const [tool, args] of fixed) {
    const result = await run(tool, args).catch(() => null);
    const hit = (result?.candidates || []).map((c) => candidates.get(c.id)).find(accept);
    if (hit) return {...hit, steps};
  }
  return {steps};
}

/** The search tools on their own, for tests and for trying a source by hand. */
export const searchTools = {wikipediaImage, commonsSearch, openverseSearch, webSearch, pageImage};
