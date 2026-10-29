// Finds and saves one illustrative image per scene for the n8n pipeline.
// Wikimedia Commons comes first (freely licensed, good for real places, people
// and objects); Pexels is used when PEXELS_API_KEY is set and Commons has
// nothing. Files are only downloaded from those services' image hosts.
import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';

const USER_AGENT = 'KinoraStudio/1.0 (student project; scene images)';
const MAX_QUERIES = 8;
const MAX_BYTES = 8 * 1024 * 1024;
// Commons serves resized images from thumb.wikimedia.org and originals from upload.wikimedia.org.
const IMAGE_HOSTS = new Set(['upload.wikimedia.org', 'thumb.wikimedia.org', 'images.pexels.com']);
const EXT = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp'};

const plain = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

async function searchCommons(query, fetchImpl) {
  const params = new URLSearchParams({action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: `${query} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '6', prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1280'});
  const response = await fetchImpl(`https://commons.wikimedia.org/w/api.php?${params}`, {headers: {'user-agent': USER_AGENT}, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(`Commons ${response.status}`);
  const pages = Object.values((await response.json()).query?.pages || {}).sort((a, b) => a.index - b.index);
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info || !EXT[info.mime] || info.width < 640) continue;
    const meta = info.extmetadata || {};
    // Commons appends a "(more from this user)" link to many author names.
    const author = plain(meta.Artist?.value).replace(/\(\s*more from this user\s*\)/i, '').trim().slice(0, 50);
    const license = plain(meta.LicenseShortName?.value);
    return {url: info.thumburl || info.url, credit: [author, license, 'Wikimedia Commons'].filter(Boolean).join(' · ')};
  }
  return null;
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
 * queries: [{scene, query}] with English search phrases from the Director.
 * Returns {media: {[scene]: {src, credit}}, misses: [...]} where src is a path under public/.
 */
export async function fetchSceneMedia(root, slug, queries, {aspect = '9:16', env = process.env, fetchImpl = fetch} = {}) {
  const wanted = (Array.isArray(queries) ? queries : [])
    .filter((q) => Number.isInteger(q?.scene) && q.scene >= 0 && typeof q.query === 'string' && q.query.trim())
    .slice(0, MAX_QUERIES);
  const dir = path.join(root, 'public', slug, 'media');
  await mkdir(dir, {recursive: true});
  const pexels = env.PEXELS_API_KEY?.trim();
  const orientation = aspect === '16:9' ? 'landscape' : aspect === '1:1' ? 'square' : 'portrait';
  const media = {}, misses = [];
  await Promise.all(wanted.map(async ({scene, query}) => {
    const q = query.trim().slice(0, 100);
    const name = `scene-${scene}`;
    try {
      let found = await searchCommons(q, fetchImpl).catch(() => null);
      if (!found && pexels) found = await searchPexels(q, pexels, orientation, fetchImpl).catch(() => null);
      if (!found) { misses.push(`${scene}: không tìm thấy ảnh cho "${q}"`); return; }
      const ext = await download(found.url, path.join(dir, name), fetchImpl);
      media[scene] = {src: `${slug}/media/${name}${ext}`, credit: found.credit};
    } catch (error) { misses.push(`${scene}: ${error.message}`); }
  }));
  return {media, misses};
}
