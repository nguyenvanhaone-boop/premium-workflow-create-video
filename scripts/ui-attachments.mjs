// Files attached in the Studio composer become plain text the agents can read: documents are
// parsed locally, images are transcribed and described by a vision model (Gemini, then
// Cloudflare Workers AI). The pipeline only takes text, so this is the one place files enter it.
import path from 'node:path';
import yauzl from 'yauzl';
import {extractText, getDocumentProxy} from 'unpdf';
import {MAX_CONTENT_CHARS} from '../shared/brief-limit.mjs';
import {pdfImages, pptxImages} from './ui-slide-images.mjs';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
/** The whole job content (brief plus attachments) must fit the shared limit the workflow enforces. */
export const CONTENT_BUDGET = MAX_CONTENT_CHARS;
const MAX_TEXT = 40000;
/** A DOCX/PPTX part is mostly markup; 50 MB unpacked is far beyond any real deck and stops zip bombs. */
export const MAX_UNZIPPED_BYTES = 50 * 1024 * 1024;

const TEXT_TYPES = new Set(['.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.srt', '.vtt', '.html', '.htm', '.xml']);
const IMAGE_TYPES = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif'};
export const ACCEPTED = ['.pdf', '.docx', '.pptx', ...TEXT_TYPES, ...Object.keys(IMAGE_TYPES)];

const failure = (message, status = 400) => Object.assign(new Error(message), {status});
const tidy = (text) => String(text).replace(/\r/g, '').replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const decodeXml = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');

export async function readBuffer(req, limit = MAX_FILE_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw failure(`File quá lớn (tối đa ${limit / 1024 / 1024} MB).`, 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// ─── Documents ───────────────────────────────────────────────────────────────

/**
 * Reads the entries of a zip (DOCX/PPTX) whose names match `pattern`, in archive order.
 * Stops once the unpacked bytes pass `limit`, counting what is actually inflated rather than
 * trusting the sizes the archive declares.
 */
export function readZipEntries(buffer, pattern, limit = MAX_UNZIPPED_BYTES) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, {lazyEntries: true}, (error, zip) => {
      if (error) return reject(failure('File Office bị hỏng hoặc không đúng định dạng.'));
      const found = [];
      let total = 0;
      const tooBig = () => { zip.close(); reject(failure(`File Office giải nén quá lớn (tối đa ${limit / 1024 / 1024} MB).`, 413)); };
      zip.on('error', reject);
      zip.on('end', () => resolve(found));
      zip.on('entry', (entry) => {
        if (!pattern.test(entry.fileName)) return zip.readEntry();
        if (total + entry.uncompressedSize > limit) return tooBig();
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError) return reject(streamError);
          const parts = [];
          stream.on('error', reject);
          stream.on('data', (part) => {
            total += part.length;
            if (total > limit) { stream.destroy(); return tooBig(); }
            parts.push(part);
          });
          stream.on('end', () => { const data = Buffer.concat(parts); found.push({name: entry.fileName, xml: data.toString('utf8'), data}); zip.readEntry(); });
        });
      });
      zip.readEntry();
    });
  });
}

/** Text runs of one OOXML part, one line per paragraph. */
const ooxmlText = (xml, run, paragraph) => decodeXml(xml.split(`</${paragraph}>`)
  .map((part) => [...part.matchAll(new RegExp(`<${run}(?: [^>]*)?>([^<]*)</${run}>`, 'g'))].map((match) => match[1]).join(''))
  .join('\n'));

async function docxText(buffer) {
  const [doc] = await readZipEntries(buffer, /^word\/document\.xml$/);
  if (!doc) throw failure('Không tìm thấy nội dung trong file DOCX.');
  return ooxmlText(doc.xml, 'w:t', 'w:p');
}

/** Tells the agents which pages have a picture the video can show. */
const PICTURE = '[Có hình minh hoạ]';
const withPictures = (images) => { const pages = new Set(images.map((image) => image.page)); return (page) => (pages.has(page) ? `\n${PICTURE}` : ''); };

async function pptxContent(buffer) {
  const entries = await readZipEntries(buffer, /^ppt\/(slides\/slide\d+\.xml|slides\/_rels\/slide\d+\.xml\.rels|media\/[^/]+)$/);
  const images = await pptxImages(entries).catch(() => []);
  const mark = withPictures(images);
  const number = (name) => Number(name.match(/(\d+)\.xml$/)[1]);
  const text = entries.filter((e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.name)).sort((a, b) => number(a.name) - number(b.name))
    .map((slide) => `Slide ${number(slide.name)}:\n${ooxmlText(slide.xml, 'a:t', 'a:p').trimEnd()}${mark(number(slide.name))}`).join('\n\n');
  return {text, images};
}

/** Text page by page, each under "Trang N:" (like "Slide N:" for decks), so scenes can cite the page. */
async function pdfContent(buffer) {
  let pages;
  try {
    ({text: pages} = await extractText(await getDocumentProxy(new Uint8Array(buffer)), {mergePages: false}));
  } catch { throw failure('Không đọc được file PDF (có thể bị mã hoá hoặc hỏng).'); }
  const images = await pdfImages(buffer).catch(() => []);
  const mark = withPictures(images);
  const text = pages.map((text, i) => [i + 1, text.trim()]).filter(([page, text]) => text || mark(page)).map(([page, text]) => `Trang ${page}:\n${text}${mark(page)}`).join('\n\n');
  return {text, images};
}

// ─── Images ──────────────────────────────────────────────────────────────────

const IMAGE_PROMPT = 'Đây là ảnh người dùng đính kèm làm tư liệu cho một video tiếng Việt. Hãy (1) chép lại nguyên văn mọi chữ, số liệu, bảng trong ảnh, rồi (2) mô tả ngắn gọn nội dung ảnh trong 2–4 câu. Trả lời bằng tiếng Việt, không thêm lời mở đầu.';

async function describeWithGemini(buffer, mime, key, fetchImpl) {
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.ATTACH_GEMINI_MODEL || 'gemini-3.5-flash-lite'}:generateContent`, {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-goog-api-key': key},
    body: JSON.stringify({contents: [{parts: [{inlineData: {mimeType: mime, data: buffer.toString('base64')}}, {text: IMAGE_PROMPT}]}], generationConfig: {temperature: 0.2}}),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`Gemini ${response.status}`);
  return (await response.json()).candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
}

async function describeWithCloudflare(buffer, mime, {account, token}, fetchImpl) {
  const response = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`, {
    method: 'POST',
    headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
    body: JSON.stringify({model: process.env.ATTACH_CF_MODEL || '@cf/meta/llama-4-scout-17b-16e-instruct', max_tokens: 2048, temperature: 0.2,
      messages: [{role: 'user', content: [{type: 'text', text: IMAGE_PROMPT}, {type: 'image_url', image_url: {url: `data:${mime};base64,${buffer.toString('base64')}`}}]}]}),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`Cloudflare ${response.status}`);
  return (await response.json()).choices?.[0]?.message?.content || '';
}

async function imageText(buffer, mime, {env, fetchImpl}) {
  const gemini = env.GEMINI_API_KEY?.trim();
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim(), token = env.CLOUDFLARE_API_TOKEN?.trim();
  const readers = [gemini && (() => describeWithGemini(buffer, mime, gemini, fetchImpl)), account && token && (() => describeWithCloudflare(buffer, mime, {account, token}, fetchImpl))].filter(Boolean);
  if (!readers.length) throw failure('Chưa cấu hình GEMINI_API_KEY hoặc Cloudflare Workers AI để đọc ảnh.', 503);
  const errors = [];
  for (const read of readers) {
    try { const text = tidy(await read()); if (text) return text; errors.push('trả về rỗng'); } catch (error) { errors.push(error.message); }
  }
  throw failure(`Không đọc được ảnh lúc này (${errors.join('; ')}). Thử lại sau.`, 502);
}

// ─── Entry points ────────────────────────────────────────────────────────────

/** Extracts readable text from one uploaded file. Returns {name, kind, text, truncated, images}. */
export async function extractAttachment(name, buffer, {env = process.env, fetchImpl = fetch} = {}) {
  const safeName = path.basename(String(name || 'file')).slice(0, 120);
  const ext = path.extname(safeName).toLowerCase();
  if (!buffer?.length) throw failure('File rỗng.');
  if (buffer.length > MAX_FILE_BYTES) throw failure('File quá lớn (tối đa 10 MB).', 413);
  let kind, text, images = [];
  if (ext === '.pdf') [kind, {text, images}] = ['document', await pdfContent(buffer)];
  else if (ext === '.docx') [kind, text] = ['document', await docxText(buffer)];
  else if (ext === '.pptx') [kind, {text, images}] = ['document', await pptxContent(buffer)];
  else if (TEXT_TYPES.has(ext)) [kind, text] = ['document', buffer.toString('utf8').replace(/^﻿/, '')];
  else if (IMAGE_TYPES[ext]) [kind, text] = ['image', await imageText(buffer, IMAGE_TYPES[ext], {env, fetchImpl})];
  else throw failure(`Chưa hỗ trợ loại file ${ext || 'này'}. Dùng: PDF, DOCX, PPTX, TXT, MD, CSV, JSON, SRT hoặc ảnh PNG/JPG/WEBP.`, 415);
  text = tidy(ext === '.html' || ext === '.htm' ? decodeXml(text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ')) : text);
  if (!text) throw failure(kind === 'document' && ext === '.pdf' ? 'PDF không có lớp chữ (có thể là bản scan). Hãy chụp trang thành ảnh rồi đính kèm.' : 'Không tìm thấy chữ trong file.');
  // `images` (pictures by page) stay on the server; see ui-slide-images.mjs.
  return {name: safeName, kind, text: text.slice(0, MAX_TEXT), truncated: text.length > MAX_TEXT, images};
}

/** Normalises the attachments sent with a generation or suggestion request. */
export function readAttachments(input) {
  const list = Array.isArray(input) ? input : [];
  if (list.length > MAX_ATTACHMENTS) throw failure(`Tối đa ${MAX_ATTACHMENTS} file đính kèm.`);
  return list.map((item) => ({name: path.basename(String(item?.name || 'file')).slice(0, 120), text: tidy(String(item?.text || '')).slice(0, MAX_TEXT)})).filter((item) => item.text);
}

/**
 * The job content the agents read: the user's brief, then each attachment, cut so the whole
 * fits in the workflow's budget. Each file gets an equal share; leftover space from short files
 * goes to longer ones.
 */
export function composeContent(brief, attachments, budget = CONTENT_BUDGET) {
  const files = readAttachments(attachments);
  const head = brief.trim();
  if (!files.length) return head;
  const intro = '\n\nTÀI LIỆU NGƯỜI DÙNG ĐÍNH KÈM (nguồn chính, ưu tiên hơn kiến thức chung):';
  const labels = files.map((file) => `\n\n### ${file.name}\n`);
  const cut = '\n…(đã rút gọn)';
  let room = budget - head.length - intro.length - labels.join('').length;
  if (room < 200 * files.length) throw failure('Mô tả quá dài để kèm tài liệu. Rút gọn mô tả hoặc bớt file.');
  const shares = new Array(files.length).fill(0);
  let open = files.map((_, i) => i);
  while (open.length && room > 0) {
    const each = Math.floor(room / open.length);
    if (each <= 0) break;
    open = open.filter((i) => {
      const take = Math.min(each, files[i].text.length - shares[i]);
      shares[i] += take; room -= take;
      return shares[i] < files[i].text.length;
    });
  }
  return head + intro + files.map((file, i) => labels[i] + (shares[i] < file.text.length ? file.text.slice(0, Math.max(0, shares[i] - cut.length)).trimEnd() + cut : file.text)).join('');
}
