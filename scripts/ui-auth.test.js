import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {createServer} from 'node:http';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {json} from './ui-http.mjs';
import {createAuth, hashPassword, openUserStore} from './ui-auth.mjs';

describe('Kinora sign-in and roles', () => {
  let dir, server, base;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'kinora-auth-'));
    const file = path.join(dir, 'users.json');
    await writeFile(file, JSON.stringify({secret: 'test-secret', users: [
      {username: 'boss', name: 'Boss', role: 'admin', password: await hashPassword('boss-password'), sessionVersion: 0},
      {username: 'watcher', name: 'Watcher', role: 'viewer', password: await hashPassword('watch-password'), sessionVersion: 0},
    ]}));
    const auth = createAuth({store: await openUserStore(file)});
    // Mirrors scripts/ui-server.mjs: x-local marks loopback/Docker-network requests.
    server = createServer(async (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const local = req.headers['x-local'] === '1';
      try {
        if (url.pathname.startsWith('/api/auth/')) return await auth.handle(req, res, url, {local});
        if (!local && !(req.user = await auth.guard(req, res, url))) return;
        return json(res, 200, {ok: true, user: req.user?.username});
      } catch (error) { json(res, error.status || 400, {error: error.message}); }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(async () => { server.close(); await rm(dir, {recursive: true, force: true}); });

  const call = (pathname, {method = 'GET', body, cookie, local, ip} = {}) => fetch(base + pathname, {method, headers: {'content-type': 'application/json', ...(cookie ? {cookie} : {}), ...(local ? {'x-local': '1'} : {}), ...(ip ? {'cf-connecting-ip': ip} : {})}, body: body && JSON.stringify(body)});
  async function signIn(username, password, ip) {
    const response = await call('/api/auth/login', {method: 'POST', body: {username, password}, ip});
    expect(response.status).toBe(200);
    return response.headers.get('set-cookie').split(';')[0];
  }

  it('requires a session on public hosts and trusts local ones', async () => {
    expect((await call('/api/generation')).status).toBe(401);
    expect((await call('/api/auth/me')).status).toBe(401);
    expect(await (await call('/api/auth/me', {local: true})).json()).toMatchObject({local: true, user: {role: 'admin'}});
    expect((await call('/api/generation', {method: 'POST', local: true})).status).toBe(200);
  });

  it('signs in with an HttpOnly cookie and rejects a tampered one', async () => {
    expect((await call('/api/auth/login', {method: 'POST', body: {username: 'boss', password: 'nope'}})).status).toBe(401);
    const cookie = await signIn('boss', 'boss-password');
    expect(await (await call('/api/auth/me', {cookie})).json()).toMatchObject({user: {username: 'boss', role: 'admin'}});
    const [name, value] = cookie.split('=');
    const [payload, signature] = value.split('.');
    const forged = Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(payload, 'base64url')), u: 'watcher'})).toString('base64url');
    expect((await call('/api/auth/me', {cookie: `${name}=${forged}.${signature}`})).status).toBe(401);
  });

  it('lets viewers read but not create or manage members', async () => {
    const cookie = await signIn('watcher', 'watch-password');
    expect((await call('/api/generation', {cookie})).status).toBe(200);
    expect((await call('/api/generation', {method: 'POST', cookie})).status).toBe(403);
    expect((await call('/api/auth/users', {cookie})).status).toBe(403);
  });

  it('lets an admin add a member, change roles and lock accounts', async () => {
    const admin = await signIn('boss', 'boss-password');
    expect((await call('/api/auth/users', {method: 'POST', cookie: admin, body: {username: 'writer', name: 'Writer', role: 'editor', password: 'short'}})).status).toBe(400);
    expect((await call('/api/auth/users', {method: 'POST', cookie: admin, body: {username: 'writer', name: 'Writer', role: 'editor', password: 'writer-password'}})).status).toBe(201);
    const writer = await signIn('writer', 'writer-password');
    expect((await call('/api/generation', {method: 'POST', cookie: writer})).status).toBe(200);
    // Demoting signs the member out; locking blocks sign-in.
    expect((await call('/api/auth/users/writer', {method: 'PATCH', cookie: admin, body: {role: 'viewer'}})).status).toBe(200);
    expect((await call('/api/generation', {cookie: writer})).status).toBe(401);
    expect((await call('/api/auth/users/writer', {method: 'PATCH', cookie: admin, body: {disabled: true}})).status).toBe(200);
    expect((await call('/api/auth/login', {method: 'POST', body: {username: 'writer', password: 'writer-password'}})).status).toBe(401);
    expect((await call('/api/auth/users/writer', {method: 'DELETE', cookie: admin})).status).toBe(200);
  });

  it('keeps at least one admin', async () => {
    const admin = await signIn('boss', 'boss-password');
    expect((await call('/api/auth/users/boss', {method: 'PATCH', cookie: admin, body: {role: 'editor'}})).status).toBe(400);
    expect((await call('/api/auth/users/boss', {method: 'DELETE', cookie: admin})).status).toBe(400);
    expect((await call('/api/auth/users/boss', {method: 'PATCH', local: true, body: {disabled: true}})).status).toBe(400);
  });

  it('signs out other sessions after a password change', async () => {
    const old = await signIn('watcher', 'watch-password');
    const current = await signIn('watcher', 'watch-password');
    expect((await call('/api/auth/password', {method: 'POST', cookie: current, body: {current: 'watch-password', next: 'watch-password-2'}})).status).toBe(200);
    expect((await call('/api/auth/me', {cookie: old})).status).toBe(401);
    await signIn('watcher', 'watch-password-2');
  });

  it('locks out an address after repeated wrong passwords', async () => {
    for (let i = 0; i < 8; i++) expect((await call('/api/auth/login', {method: 'POST', ip: '203.0.113.9', body: {username: 'boss', password: 'wrong'}})).status).toBe(401);
    expect((await call('/api/auth/login', {method: 'POST', ip: '203.0.113.9', body: {username: 'boss', password: 'boss-password'}})).status).toBe(429);
    await signIn('boss', 'boss-password', '203.0.113.10');
  });
});
