import {describe, expect, it} from 'vitest';
import {crc32, deflateRawSync} from 'node:zlib';
import {CONTENT_BUDGET, MAX_UNZIPPED_BYTES, composeContent, extractAttachment, readZipEntries} from './ui-attachments.mjs';
import {mkdtemp, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {attachSlides, citedPages, encodePng, holdImages, imageSize, readSlides} from './ui-slide-images.mjs';

/** Minimal zip, enough for DOCX/PPTX fixtures: stored, or deflated with `{deflate: true}`. */
function zip(files, {deflate = false} = {}) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), data = deflate ? deflateRawSync(raw) : raw, fileName = Buffer.from(name), crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(deflate ? 8 : 0, 8); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(fileName.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(deflate ? 8 : 0, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(fileName.length, 28); central.writeUInt32LE(offset, 42);
    locals.push(local, fileName, data); centrals.push(central, fileName);
    offset += 30 + fileName.length + data.length;
  }
  const directory = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** One-page PDF whose text layer says `text`. */
function pdf(text) {
  const stream = `BT /F1 18 Tf 72 720 Td (${text}) Tj ET`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => { const at = body.length; body += `${i + 1} 0 obj\n${object}\nendobj\n`; return at; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.from(`${body}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

const ok = (data) => ({ok: true, status: 200, json: async () => data});

describe('composer attachments', () => {
  it('reads paragraphs from a Word document', async () => {
    const docx = zip({'[Content_Types].xml': '<Types/>', 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Cà phê &amp; trà</w:t></w:r><w:r><w:t xml:space="preserve"> đều có caffeine.</w:t></w:r></w:p><w:p><w:r><w:t>Dòng hai</w:t></w:r></w:p></w:body></w:document>'});
    expect(await extractAttachment('bao-cao.docx', docx)).toEqual({name: 'bao-cao.docx', kind: 'document', text: 'Cà phê & trà đều có caffeine.\nDòng hai', truncated: false, images: []});
  });

  it('keeps the pictures of a deck by slide, and drops logos repeated on every slide', async () => {
    const png = (w, h, shade) => encodePng({data: new Uint8Array(w * h * 3).fill(shade), width: w, height: h, channels: 3});
    expect(imageSize(png(320, 200, 9))).toEqual({width: 320, height: 200, ext: '.png'});
    const slide = (text) => `<p:sld><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:sld>`;
    const rels = (...targets) => `<Relationships>${targets.map((t, i) => `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${t}"/>`).join('')}<Relationship Id="rLayout" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`;
    const deck = zip({
      'ppt/slides/slide1.xml': slide('Mở đầu'), 'ppt/slides/slide2.xml': slide('Lưới pixel'), 'ppt/slides/slide3.xml': slide('Kết'),
      'ppt/slides/_rels/slide1.xml.rels': rels('logo.png'),
      'ppt/slides/_rels/slide2.xml.rels': rels('logo.png', 'grid.png', 'icon.png'),
      'ppt/slides/_rels/slide3.xml.rels': rels('logo.png'),
      'ppt/media/logo.png': png(400, 300, 1), 'ppt/media/grid.png': png(800, 450, 200), 'ppt/media/icon.png': png(64, 64, 50),
    });
    const result = await extractAttachment('bresenham.pptx', deck);
    // The logo is on every slide and the icon is tiny: only the grid is a picture worth showing.
    expect(result.images.map((image) => image.page)).toEqual([2]);
    expect(result.text).toBe('Slide 1:\nMở đầu\n\nSlide 2:\nLưới pixel\n[Có hình minh hoạ]\n\nSlide 3:\nKết');
    // Held until a video uses it, then moved into that video's public folder by page.
    const root = await mkdtemp(path.join(tmpdir(), 'kinora-slides-'));
    const id = await holdImages(root, 'bresenham.pptx', result.images);
    expect(await attachSlides(root, 'clip', [id, '../../etc'])).toBe(1);
    const [doc] = await readSlides(root, 'clip');
    expect(doc).toEqual({name: 'bresenham.pptx', pages: {2: [expect.stringMatching(/^clip\/slides\/0-page-2-\d+\.png$/)]}});
    expect((await readFile(path.join(root, 'public', doc.pages[2][0]))).equals(result.images[0].data)).toBe(true);
    expect(citedPages('CG.3 – 2D Graphics · trang 12–13')).toEqual([12, 13]);
    expect(citedPages('slide 4')).toEqual([4]);
    expect(citedPages('')).toEqual([]);
  });

  it('reads PowerPoint slides in slide order', async () => {
    const slide = (text) => `<p:sld><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:sld>`;
    const pptx = zip({'ppt/slides/slide10.xml': slide('Mười'), 'ppt/slides/slide2.xml': slide('Hai'), 'ppt/slides/slide1.xml': slide('Một')});
    expect((await extractAttachment('deck.pptx', pptx)).text).toBe('Slide 1:\nMột\n\nSlide 2:\nHai\n\nSlide 10:\nMười');
  });

  it('reads the text layer of a PDF', async () => {
    // Page markers let the Director cite "trang N" under a lecture scene.
    expect((await extractAttachment('paper.pdf', pdf('Caffeine blocks adenosine receptors'))).text).toBe('Trang 1:\nCaffeine blocks adenosine receptors');
  });

  it('reads plain text and strips HTML markup', async () => {
    expect((await extractAttachment('note.md', Buffer.from('﻿# Tiêu đề\n\n\n\nNội dung'))).text).toBe('# Tiêu đề\n\nNội dung');
    expect((await extractAttachment('page.html', Buffer.from('<style>p{}</style><p>Xin <b>chào</b></p>'))).text).toBe('Xin chào');
  });

  it('has a vision model read images, falling back to Cloudflare', async () => {
    const urls = [];
    const fetchImpl = async (url, init) => {
      urls.push(url);
      if (url.includes('generativelanguage')) return {ok: false, status: 429, json: async () => ({})};
      expect(JSON.parse(init.body).messages[0].content[1].image_url.url).toMatch(/^data:image\/png;base64,/);
      return ok({choices: [{message: {content: 'Biểu đồ: 60% học sinh ngủ dưới 7 giờ.'}}]});
    };
    const result = await extractAttachment('chart.png', Buffer.from('png-bytes'), {env: {GEMINI_API_KEY: 'g', CLOUDFLARE_ACCOUNT_ID: 'a', CLOUDFLARE_API_TOKEN: 't'}, fetchImpl});
    expect(result).toMatchObject({kind: 'image', text: 'Biểu đồ: 60% học sinh ngủ dưới 7 giờ.'});
    expect(urls).toHaveLength(2);
  });

  it('rejects unsupported, empty and scanned files with a clear message', async () => {
    await expect(extractAttachment('setup.exe', Buffer.from('x'))).rejects.toMatchObject({status: 415});
    await expect(extractAttachment('empty.txt', Buffer.alloc(0))).rejects.toThrow('File rỗng');
    await expect(extractAttachment('broken.docx', Buffer.from('not a zip'))).rejects.toThrow('File Office');
    await expect(extractAttachment('blank.txt', Buffer.from('   '))).rejects.toThrow('Không tìm thấy chữ');
  });

  it('refuses Office files that unpack past the size limit (zip bombs)', async () => {
    const bomb = zip({'word/document.xml': 'a'.repeat(MAX_UNZIPPED_BYTES + 1024)}, {deflate: true});
    expect(bomb.length).toBeLessThan(1024 * 1024);
    await expect(extractAttachment('bomb.docx', bomb)).rejects.toMatchObject({status: 413});
    // Many small parts that only add up past the limit are caught too.
    const slides = Object.fromEntries(Array.from({length: 4}, (_, i) => [`ppt/slides/slide${i + 1}.xml`, 'b'.repeat(400)]));
    await expect(readZipEntries(zip(slides, {deflate: true}), /^ppt\/slides\//, 1000)).rejects.toMatchObject({status: 413});
    await expect(readZipEntries(zip(slides, {deflate: true}), /^ppt\/slides\//, 2000)).resolves.toHaveLength(4);
  });

  it('puts the brief first and fits every file into the workflow budget', () => {
    expect(composeContent('Chỉ có mô tả', [])).toBe('Chỉ có mô tả');
    const content = composeContent('Tóm tắt cho học sinh', [{name: 'ngan.txt', text: 'Ghi chú ngắn.'}, {name: 'dai.pdf', text: 'a'.repeat(20000)}]);
    expect(content.length).toBeLessThanOrEqual(CONTENT_BUDGET);
    expect(content.startsWith('Tóm tắt cho học sinh\n\nTÀI LIỆU NGƯỜI DÙNG ĐÍNH KÈM')).toBe(true);
    expect(content).toContain('### ngan.txt\nGhi chú ngắn.');
    expect(content).toMatch(/### dai\.pdf\na+\n…\(đã rút gọn\)$/);
    expect(content.length).toBeGreaterThan(CONTENT_BUDGET - 50);
    expect(() => composeContent('x'.repeat(7900), [{name: 'a.txt', text: 'abc'}])).toThrow('Mô tả quá dài');
    expect(() => composeContent('x', Array.from({length: 6}, (_, i) => ({name: `${i}.txt`, text: 'a'})))).toThrow('Tối đa 5');
  });
});
