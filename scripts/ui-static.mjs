import {readFile, stat} from 'node:fs/promises';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {stream} from './ui-http.mjs';

const TEXT = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8'};
const MEDIA = new Set(['.mp3', '.mp4', '.png']);
const IMAGES = {'.webp': 'image/webp', '.jpg': 'image/jpeg'};

/**
 * Serves the prebuilt UI (scripts/ui-build.mjs) plus the media folders the pages
 * reference by URL (ui/looks, ui/reels, ui/voices). Text is gzipped once and kept in memory.
 */
export function createStatic({dist, uiRoot, mediaDirs = ['looks', 'reels', 'voices']}) {
  const cache = new Map();

  async function locate(pathname) {
    const rel = path.normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
    const top = rel.split(/[/\\]/)[0];
    const base = mediaDirs.includes(top) ? uiRoot : dist;
    const file = path.join(base, rel);
    if (!file.startsWith(base + path.sep)) return null;
    const info = await stat(file).catch(() => null);
    return info?.isFile() ? file : null;
  }

  async function text(file) {
    if (!cache.has(file)) { const raw = await readFile(file); cache.set(file, {raw, gz: gzipSync(raw)}); }
    return cache.get(file);
  }

  return async function serve(req, res, url) {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
    let file = await locate(url.pathname);
    // Client-side routes (no file extension) fall back to the SPA shell.
    if (!file && !path.extname(url.pathname)) file = path.join(dist, 'index.html');
    if (!file) { res.writeHead(404); return res.end(); }
    const ext = path.extname(file);
    const hashed = url.pathname.startsWith('/assets/');
    res.setHeader('cache-control', ext === '.html' ? 'no-cache' : hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
    if (MEDIA.has(ext)) return stream(req, res, file);
    const type = TEXT[ext] || IMAGES[ext];
    if (!type) { res.writeHead(404); return res.end(); }
    const {raw, gz} = await text(file);
    const zipped = TEXT[ext] && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.writeHead(200, {'content-type': type, 'content-length': zipped ? gz.length : raw.length, vary: 'accept-encoding', ...(zipped ? {'content-encoding': 'gzip'} : {})});
    res.end(req.method === 'HEAD' ? undefined : zipped ? gz : raw);
  };
}
