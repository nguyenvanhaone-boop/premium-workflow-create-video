// Finds or draws one picture per scene for the n8n pipeline, in this order:
// 1. a picture from the user's own slides or PDF, on the page the scene cites
//    ("Bresenham · trang 12"; see ui-slide-images.mjs);
// 2. a real photo: Unsplash when UNSPLASH_ACCESS_KEY is set, then Wikimedia Commons
//    (both only when the picture's description matches the search words), then
//    Pexels when PEXELS_API_KEY is set;
// 3. a drawing in the template's look: OpenAI when OPENAI_API_KEY is set (a paid
//    API key, not a ChatGPT subscription), otherwise Cloudflare Workers AI (Flux).
// Files are only downloaded from those services' image hosts; drawn images come back inline.
// A scene about a named real person ("person") gets a found photo from the
// Media Agent (media-agent.mjs) and is never drawn: without a photo it gets a
// drawing with no people in it.
import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {downloadImage, findPersonPhoto} from './media-agent.mjs';
import {citedPages, readSlides} from './ui-slide-images.mjs';

const USER_AGENT = 'KinoraStudio/1.0 (student project; scene images)';
const MAX_QUERIES = 10;
const MAX_BYTES = 8 * 1024 * 1024;
// Commons serves resized images from thumb.wikimedia.org and originals from upload.wikimedia.org.
const IMAGE_HOSTS = new Set(['upload.wikimedia.org', 'thumb.wikimedia.org', 'images.pexels.com', 'images.unsplash.com']);
const EXT = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp'};

const plain = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const STOP = new Set(['the', 'and', 'with', 'for', 'from', 'into', 'over', 'under', 'near', 'of', 'in', 'on', 'at', 'by', 'to', 'a', 'an', 'photo', 'image', 'picture', 'view']);
const words = (text) => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));
/** True when enough search words (by their first five letters, so plurals count) appear in the text. */
export function matches(query, text) {
  const want = [...new Set(words(query))];
  if (!want.length) return false;
  const have = new Set(words(text).map((w) => w.slice(0, 5)));
  return want.filter((w) => have.has(w.slice(0, 5))).length >= Math.min(2, want.length);
}

async function searchCommons(query, fetchImpl) {
  const params = new URLSearchParams({action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: `${query} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '6', prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1280'});
  const response = await fetchImpl(`https://commons.wikimedia.org/w/api.php?${params}`, {headers: {'user-agent': USER_AGENT}, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(`Commons ${response.status}`);
  const pages = Object.values((await response.json()).query?.pages || {}).sort((a, b) => a.index - b.index);
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info || !EXT[info.mime] || info.width < 640) continue;
    const meta = info.extmetadata || {};
    // Commons search also matches categories and other files' links; only keep a picture that is about the words.
    if (!matches(query, `${page.title} ${plain(meta.ImageDescription?.value)} ${plain(meta.ObjectName?.value)}`)) continue;
    // Commons appends a "(more from this user)" link to many author names.
    const author = plain(meta.Artist?.value).replace(/\(\s*more from this user\s*\)/i, '').trim().slice(0, 50);
    const license = plain(meta.LicenseShortName?.value);
    return {url: info.thumburl || info.url, credit: [author, license, 'Wikimedia Commons'].filter(Boolean).join(' · ')};
  }
  return null;
}

/** How drawn pictures look in each template family, so they match the scene around them. */
export const IMAGE_STYLES = {
  'motion/paper': 'hand-drawn ink and watercolor illustration on cream paper, soft muted colors, simple shapes, gentle light',
  'motion/night': 'flat vector illustration, deep navy background, teal and violet accents, soft glow, clean shapes',
  'motion/lecture': 'clean flat diagram illustration, deep blue-grey background, warm gold and soft cyan accents, minimal shapes, textbook style',
  'motion/pop': 'bold pop-art illustration, saturated hot pink, yellow and violet, strong shapes, high contrast, playful',
  'motion/lecture-light': 'clean flat textbook diagram illustration on a white page, rust red and petrol blue accents, minimal shapes',
  'motion/magazine': 'glossy magazine editorial illustration, bright cream background, hot pink and turquoise accents, bold graphic shapes',
  'motion/cinema': 'cinematic film still, dark moody scene, warm amber light, shallow depth of field, film grain, quiet atmosphere',
  'motion/cinema-light': 'cinematic film still, soft warm daylight, cream and terracotta tones, gentle haze, film grain, calm atmosphere',
  'motion/calm': 'serene nature scene, soft morning mist, sage green and sand tones, gentle light, peaceful and minimal',
  'motion/podcast': 'moody studio illustration, dark charcoal background, warm orange light, soft shadows, intimate atmosphere',
  'motion/finance': 'clean financial editorial illustration, cream paper background, cobalt blue and green accents, charts and coins, minimal',
  'motion/finance-dark': 'dark trading screen style illustration, deep green-black background, neon green and red accents, data lines',
  'motion/sports': 'dynamic sports illustration, night stadium under floodlights, lime green and red accents, motion and energy',
  'motion/travel': 'vintage travel postcard illustration, warm cream paper, coral and teal colors, sunny landscape, inviting',
  'motion/auto': 'car showroom photography style, dark studio, single spotlight, polished floor reflections, champagne highlights',
  'motion/estate': 'architectural photography style, modern house interior with natural light, warm stone and bronze tones, clean lines',
  'motion/beauty': 'luxury beauty product still life, plum and espresso background, champagne gold highlights, silk fabric, soft glow',
  'motion/product': 'product photography on a sunlit studio shelf, warm beige walls, window light shadows, terracotta accents',
  'motion/whiteboard': 'simple black marker line drawing on a white background, a few red and blue marker accents, hand-drawn',
  'motion/atlas': 'vintage nautical chart illustration, navy blue sea, parchment land, gold compass details, cartographic style',
  'motion/versus': 'bold split-screen illustration, blue on the left and orange on the right, dark background, strong contrast',
  'motion/space': 'deep space illustration, dark starfield, cyan and violet nebula glow, futuristic and clean',
  news: 'editorial illustration, realistic lighting, calm colors, magazine style',
};
const FLUX = '@cf/black-forest-labs/flux-1-schnell';

const OPENAI_SIZES = {'9:16': '1024x1536', '16:9': '1536x1024', '1:1': '1024x1024'};

/** OpenAI image API (paid per image). The model and quality can be changed in .env. */
async function drawWithOpenAI(prompt, style, {key, aspect, env}, fetchImpl) {
  // OPENAI_BASE_URL points this at any OpenAI-compatible gateway; the default is OpenAI itself.
  const base = String(env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const response = await fetchImpl(`${base}/images/generations`, {
    method: 'POST',
    headers: {authorization: `Bearer ${key}`, 'content-type': 'application/json'},
    body: JSON.stringify({model: env.OPENAI_IMAGE_MODEL || 'gpt-image-1', prompt: `${style}. ${prompt}. No text, no letters, no watermark.`, size: OPENAI_SIZES[aspect] || OPENAI_SIZES['9:16'], quality: env.OPENAI_IMAGE_QUALITY || 'medium', n: 1}),
    signal: AbortSignal.timeout(150000),
  });
  if (!response.ok) throw new Error(`OpenAI ${response.status}`);
  const image = (await response.json()).data?.[0]?.b64_json;
  if (typeof image !== 'string' || !image) throw new Error('OpenAI không trả ảnh');
  const bytes = Buffer.from(image, 'base64');
  if (bytes.length > MAX_BYTES) throw new Error('Ảnh quá lớn');
  return bytes;
}

async function drawImage(prompt, style, {account, token}, fetchImpl) {
  const response = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${FLUX}`, {
    method: 'POST',
    headers: {authorization: `Bearer ${token}`, 'content-type': 'application/json'},
    // 8 steps (the model's maximum) instead of 4: slower, but far fewer smudged, fake-looking pictures.
    body: JSON.stringify({prompt: `${style}. ${prompt}. Detailed, natural light, sharp focus. No text, no letters, no watermark.`, steps: 8}),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`Workers AI ${response.status}`);
  const image = (await response.json()).result?.image;
  if (typeof image !== 'string' || !image) throw new Error('Workers AI không trả ảnh');
  const bytes = Buffer.from(image, 'base64');
  if (bytes.length > MAX_BYTES) throw new Error('Ảnh quá lớn');
  return bytes;
}

const UNSPLASH_ORIENTATION = {'16:9': 'landscape', '1:1': 'squarish', '9:16': 'portrait'};

/**
 * Unsplash search, as its API guidelines ask: the photo is credited to its
 * photographer on Unsplash, and its download is reported when it is used.
 */
async function searchUnsplash(query, key, aspect, fetchImpl) {
  const params = new URLSearchParams({query, per_page: '5', orientation: UNSPLASH_ORIENTATION[aspect] || 'portrait', content_filter: 'high'});
  const response = await fetchImpl(`https://api.unsplash.com/search/photos?${params}`, {headers: {authorization: `Client-ID ${key}`, 'accept-version': 'v1'}, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(`Unsplash ${response.status}`);
  const photo = ((await response.json()).results || []).find((p) => p?.urls?.regular && matches(query, `${p.alt_description || ''} ${p.description || ''} ${(p.tags || []).map((t) => t.title).join(' ')}`));
  if (!photo) return null;
  const url = new URL(photo.urls.regular);
  url.searchParams.set('fm', 'jpg');
  return {url: url.href, credit: `${String(photo.user?.name || 'Unsplash').slice(0, 50)} · Unsplash`,
    used: () => photo.links?.download_location && fetchImpl(photo.links.download_location, {headers: {authorization: `Client-ID ${key}`}, signal: AbortSignal.timeout(10000)}).catch(() => {})};
}

async function searchPexels(query, key, orientation, fetchImpl) {
  const params = new URLSearchParams({query, per_page: '3', orientation});
  const response = await fetchImpl(`https://api.pexels.com/v1/search?${params}`, {headers: {authorization: key}, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(`Pexels ${response.status}`);
  const photo = (await response.json()).photos?.[0];
  return photo ? {url: photo.src.large2x || photo.src.large, credit: `${photo.photographer} · Pexels`} : null;
}

async function download(url, file, fetchImpl) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !IMAGE_HOSTS.has(parsed.hostname)) throw new Error(`Không tải ảnh từ ${parsed.hostname}`);
  const response = await fetchImpl(url, {headers: {'user-agent': USER_AGENT}, signal: AbortSignal.timeout(20000), redirect: 'error'});
  if (!response.ok) throw new Error(`Tải ảnh lỗi ${response.status}`);
  const type = (response.headers.get('content-type') || '').split(';')[0];
  if (!EXT[type]) throw new Error(`Không phải ảnh: ${type}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new Error('Ảnh quá lớn');
  await writeFile(file + EXT[type], bytes);
  return EXT[type];
}

/**
 * queries: [{scene, query?, prompt?, person?, page?}] from the Director: `query` is an English search
 * phrase, `prompt` an English description of a picture, `person` the full name of a real person the
 * scene is about, `page` the scene's source in the attached document ("Bresenham · trang 12").
 * Returns {media: {[scene]: {src, credit, focus?}}, misses: [...], notes: [...], tally} where src is a
 * path under public/, `notes` says how each person's photo was found and `tally` counts pictures
 * from slides, real photos and drawings.
 */
export async function fetchSceneMedia(root, slug, queries, {aspect = '9:16', templateId = '', env = process.env, fetchImpl = fetch, lookup} = {}) {
  const text = (x) => (typeof x === 'string' ? x.trim().slice(0, 300) : '');
  const wanted = (Array.isArray(queries) ? queries : [])
    .filter((q) => Number.isInteger(q?.scene) && q.scene >= 0 && (text(q.query) || text(q.prompt) || text(q.person) || citedPages(q.page).length))
    .slice(0, MAX_QUERIES);
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim(), token = env.CLOUDFLARE_API_TOKEN?.trim();
  const style = IMAGE_STYLES[templateId] || (templateId.startsWith('news/') ? IMAGE_STYLES.news : IMAGE_STYLES['motion/night']);
  const dir = path.join(root, 'public', slug, 'media');
  await mkdir(dir, {recursive: true});
  const pexels = env.PEXELS_API_KEY?.trim(), unsplash = env.UNSPLASH_ACCESS_KEY?.trim();
  const orientation = aspect === '16:9' ? 'landscape' : aspect === '1:1' ? 'square' : 'portrait';
  const openai = env.OPENAI_API_KEY?.trim();
  const slides = await readSlides(root, slug);
  const media = {}, misses = [], notes = [];
  /** Where each picture came from, for the job log. */
  const tally = {slide: 0, photo: 0, drawn: 0};
  // Photos already used per person, so a person shown in several scenes gets a different photo each time.
  const shown = new Map();
  // Slide pictures already shown, so two scenes citing the same page get its different pictures when it has several.
  const usedSlides = new Set();
  const fetchOne = async (want) => {
    const q = text(want.query).slice(0, 100), prompt = text(want.prompt), person = text(want.person).slice(0, 60);
    const name = `scene-${want.scene}`;
    const fromSlides = async () => {
      for (const page of citedPages(want.page)) {
        for (const doc of slides) {
          const files = doc.pages[page] || [];
          const pick = files.find((file) => !usedSlides.has(file)) || files[0];
          if (!pick) continue;
          usedSlides.add(pick);
          media[want.scene] = {src: pick, credit: `Hình trong ${doc.name} · trang ${page}`.slice(0, 80)};
          tally.slide++;
          return true;
        }
      }
      return false;
    };
    const draw = async () => {
      if (!prompt || (!openai && !(account && token))) return false;
      // A real person is never drawn: the drawing for their scene must not show anyone.
      const ask = person ? `${prompt}. Only objects, places and scenery: no people, no faces, no human figures` : prompt;
      let bytes = null, by = 'AI';
      if (openai) bytes = await drawWithOpenAI(ask, style, {key: openai, aspect, env}, fetchImpl).then((b) => { by = 'OpenAI'; return b; }).catch((error) => { if (!(account && token)) throw error; return null; });
      if (!bytes) bytes = await drawImage(ask, style, {account, token}, fetchImpl);
      const file = `${name}${by === 'OpenAI' ? '.png' : '.jpg'}`;
      await writeFile(path.join(dir, file), bytes);
      media[want.scene] = {src: `${slug}/media/${file}`, credit: `Ảnh minh hoạ tạo bằng AI${by === 'OpenAI' ? ' (OpenAI)' : ''}`};
      tally.drawn++;
      return true;
    };
    const search = async () => {
      if (!q) return false;
      let found = unsplash ? await searchUnsplash(q, unsplash, aspect, fetchImpl).catch(() => null) : null;
      if (!found) found = await searchCommons(q, fetchImpl).catch(() => null);
      if (!found && pexels) found = await searchPexels(q, pexels, orientation, fetchImpl).catch(() => null);
      if (!found) return false;
      const ext = await download(found.url, path.join(dir, name), fetchImpl);
      await found.used?.();
      media[want.scene] = {src: `${slug}/media/${name}${ext}`, credit: found.credit};
      tally.photo++;
      return true;
    };
    const key = person.toLowerCase();
    const findPerson = async () => {
      const used = shown.get(key) || [];
      const found = await findPersonPhoto(person, {context: q, exclude: new Set(used.map((u) => u.url)), env, fetchImpl, lookup});
      if (!found.url) { notes.push(`${person}: không có ảnh ${used.length ? 'khác ' : ''}đúng người (${found.steps.join(' → ')})`); return false; }
      const {bytes, ext} = await downloadImage(found.url, {fetchImpl, lookup});
      await writeFile(path.join(dir, name + ext), bytes);
      notes.push(`${person}: ${found.credit} (${found.steps.join(' → ')})`);
      media[want.scene] = {src: `${slug}/media/${name}${ext}`, credit: found.credit, focus: 'top'};
      tally.photo++;
      shown.set(key, [...used, {url: found.url, media: media[want.scene]}]);
      return true;
    };
    // Last resort for someone already shown: the same photo again rather than nothing.
    const reuse = async () => {
      const first = shown.get(key)?.[0];
      if (!first) return false;
      media[want.scene] = first.media;
      return true;
    };
    // The user's own slide first, then a real photo, and only then a drawing. A person is never drawn.
    const order = person ? [fromSlides, findPerson, draw, reuse] : [fromSlides, search, draw];
    const errors = [];
    for (const step of order) {
      try { if (await step()) return; } catch (error) { errors.push(error.message); }
    }
    misses.push(`${want.scene}: ${errors.join('; ') || `không tìm thấy ảnh cho "${person || q || prompt.slice(0, 40)}"`}`);
  };
  // People one at a time (each search is several Gemini calls, which share a per-minute quota); everything else at once.
  const people = wanted.filter((want) => text(want.person));
  await Promise.all([
    ...wanted.filter((want) => !text(want.person)).map(fetchOne),
    (async () => { for (const want of people) await fetchOne(want); })(),
  ]);
  return {media, misses, notes, tally};
}
