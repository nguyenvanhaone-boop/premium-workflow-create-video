import {describe, expect, it} from 'vitest';
import {downloadImage, findPersonPhoto, namesPerson, safeGet} from './media-agent.mjs';

const ok = (data) => ({ok: true, status: 200, headers: new Headers(), json: async () => data});
const publicDns = async () => [{address: '93.184.216.34', family: 4}];
const wiki = (title, source, description = 'Ca sĩ Việt Nam') => ok({query: {pages: {1: {index: 1, title, description, pageimage: `${title}.jpg`, thumbnail: {source, width: 1280}}}}});
const empty = ok({query: {pages: {}}});
/** A Gemini reply that calls one tool. */
const call = (name, args) => ok({candidates: [{content: {role: 'model', parts: [{functionCall: {name, args}, thoughtSignature: 'sig'}]}}]});

describe('person names', () => {
  it('matches with or without accents, case and punctuation', () => {
    expect(namesPerson('Sơn Tùng M-TP', 'Sơn Tùng M-TP')).toBe(true);
    expect(namesPerson('Sơn Tùng M-TP', 'File:Son_Tung_M-TP_1_(2021).png')).toBe(true);
    expect(namesPerson('Sơn Tùng M-TP', 'son_tung_mtp.jpg')).toBe(true);
    expect(namesPerson('Hoàng Thùy Linh', 'HOANG THUY LINH DIEU HANH A80')).toBe(true);
    expect(namesPerson('Lionel Messi', 'Leo Messi Argentina v Egypt')).toBe(false);
    expect(namesPerson('Mỹ Tâm', 'Tâm sự của tôi')).toBe(false);
    expect(namesPerson('', 'anything')).toBe(false);
  });
});

describe('web downloads', () => {
  it('only reaches public https hosts, on every redirect hop', async () => {
    const fetchImpl = async () => ok({});
    await expect(safeGet('http://example.com/a.jpg', {fetchImpl, lookup: publicDns})).rejects.toThrow('https');
    await expect(safeGet('https://127.0.0.1/a.jpg', {fetchImpl, lookup: publicDns})).rejects.toThrow('Không tải');
    await expect(safeGet('https://localhost/a.jpg', {fetchImpl, lookup: publicDns})).rejects.toThrow('Không tải');
    const internal = async () => [{address: '10.1.2.3', family: 4}];
    await expect(safeGet('https://intranet.example.com/a.jpg', {fetchImpl, lookup: internal})).rejects.toThrow('Không tải');
    const mapped = async () => [{address: '::ffff:169.254.169.254', family: 6}];
    await expect(safeGet('https://meta.example.com/', {fetchImpl, lookup: mapped})).rejects.toThrow('Không tải');
    const hops = [];
    const redirecting = async (url) => { hops.push(url); return {ok: false, status: 302, headers: new Headers({location: 'https://internal.example.com/x'})}; };
    const lookup = async (host) => [{address: host === 'internal.example.com' ? '192.168.1.5' : '93.184.216.34', family: 4}];
    await expect(safeGet('https://news.example.com/a', {fetchImpl: redirecting, lookup})).rejects.toThrow('internal.example.com');
    expect(hops).toEqual(['https://news.example.com/a']);
  });

  it('keeps only real images under the size limit', async () => {
    const reply = (type, bytes = 10) => async () => ({ok: true, status: 200, headers: new Headers({'content-type': type}), arrayBuffer: async () => new Uint8Array(bytes).buffer});
    expect((await downloadImage('https://cdn.example.com/a', {fetchImpl: reply('image/webp'), lookup: publicDns})).ext).toBe('.webp');
    await expect(downloadImage('https://cdn.example.com/a', {fetchImpl: reply('text/html'), lookup: publicDns})).rejects.toThrow('Không phải ảnh');
    await expect(downloadImage('https://cdn.example.com/a', {fetchImpl: reply('image/jpeg', 9 * 1024 * 1024), lookup: publicDns})).rejects.toThrow('quá lớn');
  });
});

describe('Media Agent', () => {
  const env = {GEMINI_API_KEY: 'key'};

  it('lets Gemini search and pick, and only accepts a candidate that names the person', async () => {
    const replies = [
      call('wikipedia_image', {name: 'Mỹ Tâm', lang: 'vi'}),
      call('choose', {id: 'c1'}), // the page found is about someone else
      call('commons_search', {query: 'Mỹ Tâm concert'}),
      call('choose', {id: 'c9'}), // never returned by a tool
      call('choose', {id: 'c2'}),
    ];
    const sent = [];
    const fetchImpl = async (url, init) => {
      if (url.includes('generativelanguage')) { sent.push(JSON.parse(init.body)); return replies.shift(); }
      if (url.includes('vi.wikipedia.org')) return wiki('Tâm sự tuổi hồng', 'https://upload.wikimedia.org/x.jpg', 'Bài hát');
      if (url.includes('commons.wikimedia.org')) return ok({query: {pages: {5: {index: 1, title: 'File:My Tam 2019.jpg', imageinfo: [{mime: 'image/jpeg', width: 1600, thumburl: 'https://upload.wikimedia.org/mytam.jpg', extmetadata: {LicenseShortName: {value: 'CC BY 3.0'}}}]}}}});
      throw new Error(`unexpected ${url}`);
    };
    const found = await findPersonPhoto('Mỹ Tâm', {env, fetchImpl, lookup: publicDns});
    expect(found).toMatchObject({url: 'https://upload.wikimedia.org/mytam.jpg', credit: 'CC BY 3.0 · Wikimedia Commons'});
    expect(found.steps).toEqual(['wikipedia_image(Mỹ Tâm, vi)', 'choose(c1)', 'commons_search(Mỹ Tâm concert)', 'choose(c9)', 'choose(c2)']);
    // Refusals go back to the model, which keeps its own turn (thought signature included) in the history.
    const last = sent.at(-1).contents;
    expect(last.at(-2).parts[0].thoughtSignature).toBe('sig');
    expect(last.at(-1).parts[0].functionResponse.response.error).toContain('id không có');
    expect(sent[2].contents.at(-1).parts[0].functionResponse.response.error).toContain('không có tên');
    // Google Search is not offered unless switched on (the free tier has no quota for it).
    expect(sent[0].tools[0].functionDeclarations.map((t) => t.name)).not.toContain('web_search');
  });

  it('can follow Google Search to a page preview image when switched on', async () => {
    const replies = [call('web_search', {query: 'Mỹ Tâm'}), call('page_image', {page: 'p1'}), call('choose', {id: 'c1'})];
    const fetchImpl = async (url, init) => {
      if (url.includes(':generateContent')) {
        const body = JSON.parse(init.body);
        if (body.tools[0].google_search) return ok({candidates: [{groundingMetadata: {groundingChunks: [{web: {uri: 'https://news.example.com/my-tam', title: 'news.example.com'}}]}}]});
        expect(body.tools[0].functionDeclarations.map((t) => t.name)).toContain('web_search');
        return replies.shift();
      }
      if (url === 'https://news.example.com/my-tam') return {ok: true, status: 200, url, headers: new Headers({'content-type': 'text/html'}),
        arrayBuffer: async () => new TextEncoder().encode('<html><head><title>Mỹ Tâm mở màn liveshow</title><meta property="og:image" content="/img/mytam.jpg"></head></html>').buffer};
      throw new Error(`unexpected ${url}`);
    };
    const found = await findPersonPhoto('Mỹ Tâm', {env: {...env, MEDIA_WEB_SEARCH: '1'}, fetchImpl, lookup: publicDns});
    expect(found).toMatchObject({url: 'https://news.example.com/img/mytam.jpg', credit: 'news.example.com', title: 'Mỹ Tâm mở màn liveshow'});
  });

  it('searches in a fixed order without a Gemini key, or after the agent gives up', async () => {
    const fetchImpl = async (url) => url.includes('vi.wikipedia.org') ? empty
      : url.includes('en.wikipedia.org') ? wiki('Lionel Messi', 'https://upload.wikimedia.org/messi.jpg', 'Argentine footballer') : empty;
    const found = await findPersonPhoto('Lionel Messi', {env: {}, fetchImpl, lookup: publicDns});
    expect(found).toMatchObject({url: 'https://upload.wikimedia.org/messi.jpg', credit: 'Wikipedia (en) · Lionel Messi'});
    expect(found.steps).toEqual(['wikipedia_image(Lionel Messi, vi)', 'wikipedia_image(Lionel Messi, en)']);

    const quitting = async (url) => url.includes('generativelanguage') ? call('give_up', {reason: 'none'}) : fetchImpl(url);
    expect((await findPersonPhoto('Lionel Messi', {env, fetchImpl: quitting, lookup: publicDns})).url).toBe('https://upload.wikimedia.org/messi.jpg');
  });

  it('only takes JPEG photos from Commons, not charts or logos that carry the name', async () => {
    // From a test video: a PNG chart titled after the group was picked as a photo of it.
    const fetchImpl = async (url) => url.includes('commons.wikimedia.org') ? ok({query: {pages: {
      1: {index: 1, title: 'File:BLACKPINK 固定概念.png', imageinfo: [{mime: 'image/png', width: 1600, thumburl: 'https://upload.wikimedia.org/chart.png', extmetadata: {}}]},
      2: {index: 2, title: 'File:BLACKPINK 2019.jpg', imageinfo: [{mime: 'image/jpeg', width: 1600, thumburl: 'https://upload.wikimedia.org/photo.jpg', extmetadata: {}}]},
    }}}) : empty;
    expect((await findPersonPhoto('BLACKPINK', {env: {}, fetchImpl, lookup: publicDns})).url).toBe('https://upload.wikimedia.org/photo.jpg');
  });

  it('returns only the steps when nothing names the person', async () => {
    const fetchImpl = async (url) => url.includes('openverse') ? ok({results: [{title: 'Concert crowd', url: 'https://live.staticflickr.com/1.jpg', license: 'by'}]}) : empty;
    const result = await findPersonPhoto('Người Không Có Thật', {env: {}, fetchImpl, lookup: publicDns});
    expect(result.url).toBeUndefined();
    expect(result.steps.at(-1)).toBe('openverse_search(Người Không Có Thật)');
  });

  it('falls back to the fixed order when Gemini fails', async () => {
    const fetchImpl = async (url) => url.includes('generativelanguage') ? {ok: false, status: 429, json: async () => ({})}
      : url.includes('vi.wikipedia.org') ? wiki('Đen (rapper)', 'https://upload.wikimedia.org/den.jpg', 'Rapper') : empty;
    const found = await findPersonPhoto('Đen', {env, fetchImpl, lookup: publicDns});
    expect(found.url).toBe('https://upload.wikimedia.org/den.jpg');
    expect(found.steps[0]).toBe('agent lỗi: Gemini gemini-3.5-flash-lite 429');
  });
});
