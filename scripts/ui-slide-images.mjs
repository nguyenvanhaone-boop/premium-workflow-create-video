// Pictures inside the slides and PDFs people attach, kept page by page so a
// scene that takes its point from "trang 12" can show that page's own figure.
// Only real pictures are kept: icons, logos and backgrounds repeated on many
// pages are dropped. Files wait in n8n/data/attachments/<id>/ until a video
// is started with them, then move to public/<slug>/slides/.
import {createHash, randomUUID} from 'node:crypto';
import {copyFile, mkdir, readdir, readFile, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {deflateSync} from 'node:zlib';
import {extractImages, getDocumentProxy} from 'unpdf';

const MIN_W = 240, MIN_H = 160, MAX_PIXELS = 8_000_000, MAX_IMAGES = 30, MAX_FILE = 5 * 1024 * 1024;
/** A picture on more than this many pages is a logo or a background, not content. */
const MAX_REPEAT = 2;
const KEEP_HOURS = 24;

// ─── PNG ─────────────────────────────────────────────────────────────────────

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'ascii');
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
};

/** Raw pixels (1 grey, 3 RGB or 4 RGBA channels, 8 bits each) as a PNG file. */
export function encodePng({data, width, height, channels}) {
  const colour = {1: 0, 3: 2, 4: 6}[channels];
  if (colour === undefined) throw new Error(`Unsupported channel count ${channels}`);
  const stride = width * channels;
  const rows = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) { rows[y * (stride + 1)] = 0; Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(rows, y * (stride + 1) + 1); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = colour;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows, {level: 6})), chunk('IEND', Buffer.alloc(0))]);
}

/** Width and height of a PNG or JPEG, without decoding it. */
export function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504E47) return {width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), ext: '.png'};
  if (buf.length > 4 && buf[0] === 0xFF && buf[1] === 0xD8) {
    for (let i = 2; i + 9 < buf.length;) {
      if (buf[i] !== 0xFF) { i++; continue; }
      const marker = buf[i + 1], length = buf.readUInt16BE(i + 2);
      // Start-of-frame markers carry the size (C0–CF except C4, C8, CC).
      if (marker >= 0xC0 && marker <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marker)) return {height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), ext: '.jpg'};
      i += 2 + length;
    }
  }
  return null;
}

const big = ({width, height}) => width >= MIN_W && height >= MIN_H && width * height <= MAX_PIXELS;

/** Drops pictures repeated on many pages and caps the total. Input: [{page, data, ext}]. */
function keepContent(found) {
  const hash = (data) => createHash('sha1').update(data).digest('hex');
  const pagesOf = new Map();
  for (const item of found) { item.hash = hash(item.data); pagesOf.set(item.hash, new Set([...(pagesOf.get(item.hash) || []), item.page])); }
  const seen = new Set();
  return found.filter((item) => {
    if (pagesOf.get(item.hash).size > MAX_REPEAT || seen.has(`${item.page}:${item.hash}`) || item.data.length > MAX_FILE) return false;
    seen.add(`${item.page}:${item.hash}`);
    return true;
  }).slice(0, MAX_IMAGES);
}

/** Pictures of a PDF, page by page (embedded images, not page renders). */
export async function pdfImages(buffer) {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const found = [];
  for (let page = 1; page <= Math.min(pdf.numPages, 200) && found.length < MAX_IMAGES * 3; page++) {
    const images = await extractImages(pdf, page).catch(() => []);
    for (const image of images) {
      if (!big(image) || ![1, 3, 4].includes(image.channels)) continue;
      found.push({page, data: encodePng(image), ext: '.png'});
    }
  }
  return keepContent(found);
}

/** Pictures of a PPTX, slide by slide, from each slide's relationships to ppt/media. */
export async function pptxImages(entries) {
  const media = new Map(entries.filter((e) => e.name.startsWith('ppt/media/')).map((e) => [e.name, e.data]));
  const found = [];
  for (const rels of entries.filter((e) => /^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/.test(e.name))) {
    const page = Number(rels.name.match(/slide(\d+)\.xml\.rels$/)[1]);
    // Each <Relationship …/> names a part; image ones point at ../media/imageN.ext.
    const targets = Array.from(rels.xml.matchAll(/<Relationship\b[^>]*>/g), ([tag]) => [tag.match(/\bType="([^"]*)"/)?.[1] || '', tag.match(/\bTarget="([^"]*)"/)?.[1] || ''])
      .filter(([type, target]) => type.endsWith('/image') && target).map(([, target]) => target);
    for (const target of targets) {
      const data = media.get(path.posix.normalize(path.posix.join('ppt/slides', target)));
      const size = data && imageSize(data);
      if (size && big(size)) found.push({page, data, ext: size.ext});
    }
  }
  return keepContent(found.sort((a, b) => a.page - b.page));
}

// ─── Storage ─────────────────────────────────────────────────────────────────

const ID = /^[0-9a-f-]{36}$/;
const holding = (root) => path.join(root, 'n8n', 'data', 'attachments');

/** Keeps an upload's pictures until a video uses them. Returns the id the composer sends back. */
export async function holdImages(root, name, images) {
  const dir = holding(root);
  await mkdir(dir, {recursive: true});
  // Uploads nobody turned into a video are cleared after a day.
  for (const old of await readdir(dir).catch(() => [])) {
    const info = await stat(path.join(dir, old)).catch(() => null);
    if (info && Date.now() - info.mtimeMs > KEEP_HOURS * 3600_000) await rm(path.join(dir, old), {recursive: true, force: true});
  }
  const id = randomUUID();
  await mkdir(path.join(dir, id));
  const pages = {};
  for (const [i, image] of images.entries()) {
    const file = `page-${image.page}-${i}${image.ext}`;
    await writeFile(path.join(dir, id, file), image.data);
    (pages[image.page] ||= []).push(file);
  }
  await writeFile(path.join(dir, id, 'index.json'), JSON.stringify({name, pages}));
  return id;
}

/** Moves the pictures of the attachments a video was started with into its public folder. */
export async function attachSlides(root, slug, ids) {
  const docs = [];
  for (const id of ids.filter((x) => ID.test(String(x)))) {
    const from = path.join(holding(root), id);
    const index = JSON.parse(await readFile(path.join(from, 'index.json'), 'utf8').catch(() => 'null'));
    if (!index) continue;
    const to = path.join(root, 'public', slug, 'slides');
    await mkdir(to, {recursive: true});
    const pages = {};
    for (const [page, files] of Object.entries(index.pages)) {
      pages[page] = [];
      for (const file of files) { await copyFile(path.join(from, file), path.join(to, `${docs.length}-${file}`)); pages[page].push(`${slug}/slides/${docs.length}-${file}`); }
    }
    docs.push({name: index.name, pages});
  }
  if (docs.length) await writeFile(path.join(root, 'public', slug, 'slides', 'index.json'), JSON.stringify({docs}));
  return docs.length;
}

/** The slide pictures of a video, if it was made from attachments that had any. */
export async function readSlides(root, slug) {
  return JSON.parse(await readFile(path.join(root, 'public', slug, 'slides', 'index.json'), 'utf8').catch(() => '{"docs": []}')).docs;
}

/** "Bresenham · trang 12–13" or "slide 4" → the cited pages, in order. */
export function citedPages(source) {
  const match = String(source || '').match(/(?:trang|slide|page)\s*(\d+)(?:\s*[–-]\s*(\d+))?/i);
  if (!match) return [];
  const from = Number(match[1]), to = Number(match[2] || match[1]);
  return Array.from({length: Math.min(Math.max(to - from + 1, 1), 5)}, (_, i) => from + i);
}
