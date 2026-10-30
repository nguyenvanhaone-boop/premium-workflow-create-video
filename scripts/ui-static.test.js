import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {createServer} from 'node:http';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createStatic} from './ui-static.mjs';

describe('static UI server', () => {
  let dir, server, base;
  const get = (pathname, headers = {}) => fetch(`${base}${pathname}`, {headers});

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'kinora-static-'));
    const dist = path.join(dir, 'ui', 'dist');
    await mkdir(path.join(dist, 'assets'), {recursive: true});
    await mkdir(path.join(dir, 'ui', 'voices'), {recursive: true});
    await mkdir(path.join(dir, 'scripts'), {recursive: true});
    await writeFile(path.join(dist, 'index.html'), '<!doctype html><title>Kinora</title>');
    await writeFile(path.join(dist, 'assets', 'app-abc123.js'), 'console.log("kinora");'.repeat(50));
    await writeFile(path.join(dir, 'ui', 'voices', 'achird.mp3'), Buffer.from('ID3-fake-mp3-bytes'));
    await writeFile(path.join(dir, 'package.json'), '{"private":true}');
    await writeFile(path.join(dir, 'scripts', 'x'), 'secret');
    await writeFile(path.join(dir, 'scripts', 'x.js'), 'secret');
    const serve = createStatic({dist, uiRoot: path.join(dir, 'ui')});
    server = createServer((req, res) => serve(req, res, new URL(req.url, 'http://127.0.0.1')));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(dir, {recursive: true, force: true});
  });

  it('serves index.html at / without long caching', async () => {
    const response = await get('/');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toContain('<title>Kinora</title>');
  });

  it('falls back to index.html for client routes without a file extension', async () => {
    const response = await get('/runs');
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<title>Kinora</title>');
  });

  it('caches hashed assets forever', async () => {
    const response = await get('/assets/app-abc123.js');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(response.headers.get('content-type')).toContain('text/javascript');
  });

  it('gzips text when the browser accepts it, and sends it plain otherwise', async () => {
    const zipped = await new Promise((resolve, reject) => {
      // fetch() would decode gzip transparently; read the raw bytes instead.
      import('node:http').then(({get: httpGet}) => httpGet(`${base}/assets/app-abc123.js`, {headers: {'accept-encoding': 'gzip'}}, (res) => {
        const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve({headers: res.headers, body: Buffer.concat(chunks)}));
      }).on('error', reject));
    });
    expect(zipped.headers['content-encoding']).toBe('gzip');
    expect(zipped.headers.vary).toBe('accept-encoding');
    expect(gunzipSync(zipped.body).toString()).toContain('console.log("kinora");');
    const plain = await get('/assets/app-abc123.js', {'accept-encoding': 'identity'});
    expect(plain.headers.get('content-encoding')).toBeNull();
  });

  it('does not serve files outside the built UI', async () => {
    expect((await get('/../package.json')).status).toBe(404);
    expect((await get('/%2e%2e/package.json')).status).toBe(404);
    expect((await get('/scripts/x.js')).status).toBe(404);
    expect((await get('/assets/missing.js')).status).toBe(404);
    // A path without an extension is treated as a client route: it gets the app shell, never the file.
    const route = await get('/scripts/x');
    expect(await route.text()).not.toContain('secret');
  });

  it('streams voice samples from ui/voices', async () => {
    const response = await get('/voices/achird.mp3');
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe('ID3-fake-mp3-bytes');
  });

  it('refuses methods other than GET and HEAD', async () => {
    expect((await fetch(`${base}/`, {method: 'POST'})).status).toBe(405);
    expect((await fetch(`${base}/`, {method: 'HEAD'})).status).toBe(200);
  });
});
