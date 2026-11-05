import {afterAll, describe, expect, it} from 'vitest';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {mkdir, writeFile} from 'node:fs/promises';
import {fetchSceneMedia, matches} from './ui-media.mjs';

const dirs = [];
const root = async () => { const dir = await mkdtemp(path.join(tmpdir(), 'kinora-media-')); dirs.push(dir); return dir; };
afterAll(() => Promise.all(dirs.map((dir) => rm(dir, {recursive: true, force: true}))));

const ok = (data) => ({ok: true, status: 200, json: async () => data});
const image = (type = 'image/jpeg') => ({ok: true, status: 200, headers: new Headers({'content-type': type}), arrayBuffer: async () => new TextEncoder().encode('jpeg-bytes').buffer});
/** A Commons answer; its title has to name what was searched for. */
const commons = (url, width = 1280, title = 'File:Coffee beans and the Eiffel Tower at night.jpg') => ok({query: {pages: {7: {index: 1, title, imageinfo: [{mime: 'image/jpeg', width, thumburl: url, extmetadata: {Artist: {value: '<a href="#">Jane</a> (<a href="#">more from this user</a>)'}, LicenseShortName: {value: 'CC BY-SA 4.0'}}}]}}}});

describe('scene images', () => {
  it('saves a Commons image under public/<slug>/media with its credit', async () => {
    const dir = await root();
    const fetchImpl = async (url) => url.startsWith('https://commons.wikimedia.org') ? commons('https://upload.wikimedia.org/a.jpg') : image();
    const {media, misses} = await fetchSceneMedia(dir, 'clip', [{scene: 2, query: 'coffee beans'}], {env: {}, fetchImpl});
    expect(misses).toEqual([]);
    expect(media).toEqual({2: {src: 'clip/media/scene-2.jpg', credit: 'Jane · CC BY-SA 4.0 · Wikimedia Commons'}});
    expect(await readFile(path.join(dir, 'public/clip/media/scene-2.jpg'), 'utf8')).toBe('jpeg-bytes');
  });

  it('accepts Commons thumbnails served from thumb.wikimedia.org', async () => {
    const dir = await root();
    const fetchImpl = async (url) => url.startsWith('https://commons.wikimedia.org') ? commons('https://thumb.wikimedia.org/x/1280px-a.jpg') : image();
    expect((await fetchSceneMedia(dir, 'clip', [{scene: 0, query: 'coffee'}], {env: {}, fetchImpl})).media[0].src).toBe('clip/media/scene-0.jpg');
  });

  it('falls back to Pexels only when a key is set', async () => {
    const dir = await root();
    const fetchImpl = async (url) => url.startsWith('https://commons') ? ok({query: {pages: {}}}) : url.startsWith('https://api.pexels.com') ? ok({photos: [{photographer: 'Ann', src: {large2x: 'https://images.pexels.com/p.jpeg'}}]}) : image();
    expect((await fetchSceneMedia(dir, 'clip', [{scene: 1, query: 'city'}], {env: {}, fetchImpl})).media).toEqual({});
    expect((await fetchSceneMedia(dir, 'clip', [{scene: 1, query: 'city'}], {env: {PEXELS_API_KEY: 'k'}, fetchImpl})).media[1]).toEqual({src: 'clip/media/scene-1.jpg', credit: 'Ann · Pexels'});
  });

  it('never downloads from other hosts or non-image responses', async () => {
    const dir = await root();
    const evil = async (url) => url.startsWith('https://commons') ? commons('https://169.254.169.254/latest/meta-data') : image();
    const result = await fetchSceneMedia(dir, 'clip', [{scene: 0, query: 'coffee'}], {env: {}, fetchImpl: evil});
    expect(result.media).toEqual({});
    expect(result.misses[0]).toContain('169.254.169.254');
    const html = async (url) => url.startsWith('https://commons') ? commons('https://upload.wikimedia.org/a.jpg') : image('text/html');
    expect((await fetchSceneMedia(dir, 'clip', [{scene: 0, query: 'coffee'}], {env: {}, fetchImpl: html})).misses[0]).toContain('Không phải ảnh');
  });

  it('draws illustrations with Workers AI in the template look, and searches real subjects first', async () => {
    const dir = await root();
    const calls = [];
    const env = {CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok'};
    const fetchImpl = async (url, init) => {
      calls.push(url);
      if (url.includes('/ai/run/')) { calls.push(JSON.parse(init.body).prompt); return ok({result: {image: Buffer.from('drawn').toString('base64')}}); }
      return url.startsWith('https://commons') ? commons('https://upload.wikimedia.org/a.jpg') : image();
    };
    const {media} = await fetchSceneMedia(dir, 'clip', [
      {scene: 0, prompt: 'a person drinking water at sunrise', source: 'illustration'},
      {scene: 1, query: 'Eiffel Tower', prompt: 'the Eiffel Tower', source: 'photo'},
    ], {templateId: 'motion/paper', env, fetchImpl});
    expect(media[0]).toEqual({src: 'clip/media/scene-0.jpg', credit: 'Ảnh minh hoạ tạo bằng AI'});
    expect(await readFile(path.join(dir, 'public/clip/media/scene-0.jpg'), 'utf8')).toBe('drawn');
    expect(calls.find((c) => c.startsWith('hand-drawn'))).toContain('a person drinking water at sunrise');
    expect(media[1].credit).toContain('Wikimedia Commons');
  });

  it('looks for a real photo before drawing, and reports when both fail', async () => {
    const dir = await root();
    const env = {CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok'};
    const down = async (url) => url.includes('/ai/run/') ? {ok: false, status: 429} : url.startsWith('https://commons') ? commons('https://upload.wikimedia.org/a.jpg') : image();
    expect((await fetchSceneMedia(dir, 'clip', [{scene: 0, query: 'coffee', prompt: 'coffee cup'}], {env, fetchImpl: down})).media[0].credit).toContain('Commons');
    const none = async (url) => url.includes('/ai/run/') ? {ok: false, status: 429} : ok({query: {pages: {}}});
    const result = await fetchSceneMedia(dir, 'clip', [{scene: 0, query: 'coffee', prompt: 'coffee cup'}], {env, fetchImpl: none});
    expect(result.media).toEqual({});
    expect(result.misses[0]).toContain('Workers AI 429');
  });

  it('skips Commons pictures that are not about the search words', async () => {
    expect(matches('roasted coffee beans', 'File:Roasted coffee bean close-up.jpg')).toBe(true);
    expect(matches('optimal solution lightbulb', 'File:Stadium lights at night.jpg')).toBe(false);
    expect(matches('Eiffel Tower', 'File:Tour Eiffel - Paris.jpg')).toBe(false);
    expect(matches('Eiffel Tower', 'File:Eiffel tower at dusk.jpg')).toBe(true);
    const dir = await root();
    const env = {CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok'};
    const fetchImpl = async (url) => url.includes('/ai/run/') ? ok({result: {image: Buffer.from('drawn').toString('base64')}})
      : url.startsWith('https://commons') ? commons('https://upload.wikimedia.org/a.jpg', 1280, 'File:Football stadium.jpg') : image();
    const {media, tally} = await fetchSceneMedia(dir, 'clip', [{scene: 0, query: 'integer arithmetic algorithm', prompt: 'a pixel grid'}], {env, fetchImpl});
    expect(media[0].credit).toBe('Ảnh minh hoạ tạo bằng AI');
    expect(tally).toEqual({slide: 0, photo: 0, drawn: 1});
  });

  it("shows the picture from the user's own slide on the page a scene cites, before anything else", async () => {
    const dir = await root();
    await mkdir(path.join(dir, 'public/clip/slides'), {recursive: true});
    await writeFile(path.join(dir, 'public/clip/slides/index.json'), JSON.stringify({docs: [{name: 'CG.3 Bresenham.pdf', pages: {12: ['clip/slides/0-page-12-0.png', 'clip/slides/0-page-12-1.png']}}]}));
    const calls = [];
    const fetchImpl = async (url) => { calls.push(url); return url.startsWith('https://commons') ? commons('https://upload.wikimedia.org/a.jpg') : image(); };
    const {media, tally} = await fetchSceneMedia(dir, 'clip', [
      {scene: 1, query: 'coffee beans', page: 'CG.3 · trang 12'},
      {scene: 2, page: 'CG.3 · trang 12'},
      {scene: 3, query: 'coffee beans', page: 'CG.3 · trang 40'},
    ], {env: {}, fetchImpl});
    expect(media[1]).toEqual({src: 'clip/slides/0-page-12-0.png', credit: 'Hình trong CG.3 Bresenham.pdf · trang 12'});
    // A second scene on the same page gets the page's other picture.
    expect(media[2].src).toBe('clip/slides/0-page-12-1.png');
    // A page without pictures falls back to a real photo.
    expect(media[3].credit).toContain('Wikimedia Commons');
    expect(tally).toEqual({slide: 2, photo: 1, drawn: 0});
    expect(calls.filter((url) => url.startsWith('https://commons'))).toHaveLength(1);
  });

  it('sends OpenAI image requests to OPENAI_BASE_URL when set', async () => {
    const dir = await root();
    const urls = [];
    const fetchImpl = async (url) => { urls.push(url); return ok({data: [{b64_json: Buffer.from('png').toString('base64')}]}); };
    await fetchSceneMedia(dir, 'clip', [{scene: 0, prompt: 'a pixel grid'}], {env: {OPENAI_API_KEY: 'sk-test', OPENAI_BASE_URL: 'https://gateway.example.com/v1/'}, fetchImpl});
    expect(urls).toEqual(['https://gateway.example.com/v1/images/generations']);
  });

  it('draws with OpenAI when a key is set, and with Workers AI when OpenAI fails', async () => {
    const dir = await root();
    const sent = [];
    const fetchImpl = async (url, init) => {
      if (url === 'https://api.openai.com/v1/images/generations') { sent.push(JSON.parse(init.body)); return ok({data: [{b64_json: Buffer.from('png').toString('base64')}]}); }
      if (url.includes('/ai/run/')) return ok({result: {image: Buffer.from('flux').toString('base64')}});
      return ok({query: {pages: {}}});
    };
    const env = {OPENAI_API_KEY: 'sk-test', CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok'};
    const {media} = await fetchSceneMedia(dir, 'clip', [{scene: 0, prompt: 'a pixel grid on a whiteboard'}], {aspect: '16:9', env, fetchImpl});
    expect(media[0]).toEqual({src: 'clip/media/scene-0.png', credit: 'Ảnh minh hoạ tạo bằng AI (OpenAI)'});
    expect(sent[0]).toMatchObject({model: 'gpt-image-1', size: '1536x1024', quality: 'medium'});
    const broke = async (url, init) => url.startsWith('https://api.openai.com') ? {ok: false, status: 429} : fetchImpl(url, init);
    expect((await fetchSceneMedia(dir, 'clip', [{scene: 0, prompt: 'a pixel grid'}], {env, fetchImpl: broke})).media[0].credit).toBe('Ảnh minh hoạ tạo bằng AI');
  });

  it('takes a matching Unsplash photo before Commons, credits it and reports the download', async () => {
    const dir = await root();
    const calls = [];
    const unsplash = (alt) => ok({results: [{alt_description: alt, urls: {regular: 'https://images.unsplash.com/photo-1?w=1080'}, user: {name: 'Mai Anh'}, links: {download_location: 'https://api.unsplash.com/photos/1/download'}}]});
    let alt = 'roasted coffee beans in a bowl';
    const fetchImpl = async (url, init) => {
      calls.push([url, new Headers(init?.headers).get('authorization')]);
      if (url.startsWith('https://api.unsplash.com/search/photos')) return unsplash(alt);
      if (url.startsWith('https://api.unsplash.com/photos/1/download')) return ok({});
      if (url.startsWith('https://commons')) return commons('https://upload.wikimedia.org/a.jpg');
      return image();
    };
    const env = {UNSPLASH_ACCESS_KEY: 'unsplash-access-key-0000000000000'};
    const {media, tally} = await fetchSceneMedia(dir, 'clip', [{scene: 0, query: 'coffee beans'}], {aspect: '16:9', env, fetchImpl});
    expect(media[0]).toEqual({src: 'clip/media/scene-0.jpg', credit: 'Mai Anh · Unsplash'});
    expect(tally.photo).toBe(1);
    expect(calls[0][0]).toContain('orientation=landscape');
    expect(calls[0][1]).toBe('Client-ID unsplash-access-key-0000000000000');
    expect(calls.map(([url]) => url)).toContain('https://images.unsplash.com/photo-1?w=1080&fm=jpg');
    expect(calls.map(([url]) => url)).toContain('https://api.unsplash.com/photos/1/download');
    expect(calls.some(([url]) => url.startsWith('https://commons'))).toBe(false);
    // An Unsplash photo about something else is skipped for a matching Commons one.
    alt = 'a person walking on the beach';
    expect((await fetchSceneMedia(dir, 'clip', [{scene: 0, query: 'coffee beans'}], {env, fetchImpl})).media[0].credit).toContain('Wikimedia Commons');
  });

  it('ignores malformed queries and caps how many are fetched', async () => {
    const dir = await root();
    let searches = 0;
    const fetchImpl = async (url) => { if (url.startsWith('https://commons')) { searches++; return ok({query: {pages: {}}}); } return image(); };
    await fetchSceneMedia(dir, 'clip', [{scene: -1, query: 'a'}, {scene: 1, query: ' '}, {query: 'b'}, ...Array.from({length: 12}, (_, i) => ({scene: i, query: 'q'}))], {env: {}, fetchImpl});
    expect(searches).toBe(10);
  });

  it('finds a real photo for a named person, never draws them, and crops it from the top', async () => {
    const dir = await root();
    const drawn = [];
    const env = {CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok'};
    const lookup = async () => [{address: '93.184.216.34', family: 4}];
    const fetchImpl = async (url, init) => {
      if (url.includes('/ai/run/')) { drawn.push(JSON.parse(init.body).prompt); return ok({result: {image: Buffer.from('drawn').toString('base64')}}); }
      if (url.includes('vi.wikipedia.org') && url.includes('Ho%C3%A0ng+Th%C3%B9y+Linh')) return ok({query: {pages: {1: {index: 1, title: 'Hoàng Thùy Linh', thumbnail: {source: 'https://upload.wikimedia.org/htl.jpg', width: 1280}}}}});
      if (url.includes('wikipedia.org') || url.includes('commons.wikimedia.org')) return ok({query: {pages: {}}});
      if (url.includes('openverse')) return ok({results: []});
      return image();
    };
    const {media, misses, notes} = await fetchSceneMedia(dir, 'clip', [
      {scene: 1, person: 'Hoàng Thùy Linh', query: 'singer', prompt: 'a singer on stage'},
      {scene: 2, person: 'Không Ai Cả', prompt: 'a singer on stage'},
    ], {templateId: 'motion/pop', env, fetchImpl, lookup});
    expect(misses).toEqual([]);
    expect(media[1]).toEqual({src: 'clip/media/scene-1.jpg', credit: 'Wikipedia (vi) · Hoàng Thùy Linh', focus: 'top'});
    expect(notes[0]).toMatch(/^Hoàng Thùy Linh: Wikipedia \(vi\)/);
    // Nobody named: a drawing of the setting only, never of a person.
    expect(media[2]).toEqual({src: 'clip/media/scene-2.jpg', credit: 'Ảnh minh hoạ tạo bằng AI'});
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toContain('no people, no faces');
  });

  it('gives a person shown in several scenes a different photo each time, then a drawing, then the same photo', async () => {
    const dir = await root();
    const lookup = async () => [{address: '93.184.216.34', family: 4}];
    const page = (n) => ({index: n, title: `File:Son Tung M-TP ${n}.jpg`, imageinfo: [{mime: 'image/jpeg', width: 1600, thumburl: `https://upload.wikimedia.org/st-${n}.jpg`, extmetadata: {}}]});
    const fetchFor = (drawing) => async (url) => {
      if (url.includes('/ai/run/')) return ok({result: {image: Buffer.from('drawn').toString('base64')}});
      if (url.includes('vi.wikipedia.org')) return ok({query: {pages: {1: {index: 1, title: 'Sơn Tùng M-TP', thumbnail: {source: 'https://upload.wikimedia.org/lead.jpg', width: 1280}}}}});
      if (url.includes('commons.wikimedia.org')) return ok({query: {pages: {2: page(2)}}});
      if (url.includes('wikipedia.org')) return ok({query: {pages: {}}});
      if (url.includes('openverse')) return ok({results: []});
      return image();
    };
    const scenes = [0, 1, 2].map((scene) => ({scene, person: 'Sơn Tùng M-TP', query: 'concert', prompt: 'a stage with lights'}));
    const env = {CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok'};
    const {media, notes} = await fetchSceneMedia(dir, 'clip', scenes, {env, fetchImpl: fetchFor(true), lookup});
    expect(media[0].credit).toBe('Wikipedia (vi) · Sơn Tùng M-TP');
    expect(media[1]).toMatchObject({src: 'clip/media/scene-1.jpg', focus: 'top'});
    expect(media[1].credit).not.toBe(media[0].credit);
    expect(notes[1]).toContain('commons_search(Sơn Tùng M-TP concert)');
    // Out of new photos: a drawing of the setting.
    expect(media[2]).toEqual({src: 'clip/media/scene-2.jpg', credit: 'Ảnh minh hoạ tạo bằng AI'});
    // Without Workers AI the first photo comes back.
    const again = await fetchSceneMedia(dir, 'clip', scenes, {env: {}, fetchImpl: fetchFor(false), lookup});
    expect(again.media[2]).toEqual(again.media[0]);
  });
});
