import {createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual} from 'node:crypto';
import {mkdir, readFile, rename, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {body, json} from './ui-http.mjs';
import {openDatabase} from './ui-db.mjs';
import {openDbUserStore} from './ui-user-store.mjs';

const scrypt = promisify(scryptCallback);
export const ROLES = ['admin', 'editor', 'viewer'];
const RANK = {viewer: 0, editor: 1, admin: 2};
const COOKIE = 'kinora_session';
const SESSION_SECONDS = 7 * 24 * 3600;
const USERNAME = /^[a-z0-9._-]{3,32}$/;
const MAX_FAILURES = 8;
const LOCKOUT_MS = 15 * 60 * 1000;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString('base64')}:${(await scrypt(password, salt, 64)).toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [kind, salt, key] = String(stored || '').split(':');
  if (kind !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await scrypt(String(password), Buffer.from(salt, 'base64'), expected.length);
  return timingSafeEqual(actual, expected);
}

export function checkUsername(username) {
  if (!USERNAME.test(String(username || ''))) throw Object.assign(new Error('Tên đăng nhập gồm 3–32 ký tự: chữ thường, số, dấu . _ -'), {status: 400});
  return username;
}

export function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw Object.assign(new Error('Mật khẩu cần ít nhất 8 ký tự.'), {status: 400});
  return password;
}

function checkRole(role) {
  if (!ROLES.includes(role)) throw Object.assign(new Error(`Vai trò phải là: ${ROLES.join(', ')}`), {status: 400});
  return role;
}

/**
 * Users and the cookie-signing secret: in Postgres when DATABASE_URL is set (or
 * `options.db` is given; the JSON file is imported once), otherwise in one JSON
 * file. The file is re-read when its mtime changes so `scripts/ui-users.mjs`
 * can edit it while the server runs.
 */
export async function openUserStore(file, options = {}) {
  const db = 'db' in options ? options.db : await openDatabase();
  if (db) return openDbUserStore(db, file);
  let cache = null;
  let mtime = 0;
  let pending = Promise.resolve();
  async function load() {
    const info = await stat(file).catch((error) => { if (error.code === 'ENOENT') return null; throw error; });
    if (cache && info && info.mtimeMs === mtime) return cache;
    if (!info) { cache = {secret: randomBytes(32).toString('base64'), users: []}; await save(); return cache; }
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (!data || typeof data.secret !== 'string' || !Array.isArray(data.users)) throw new Error('Invalid user store');
    cache = data; mtime = info.mtimeMs;
    return cache;
  }
  function save() {
    const snapshot = JSON.stringify(cache, null, 2);
    pending = pending.catch(() => {}).then(async () => {
      await mkdir(path.dirname(file), {recursive: true});
      await writeFile(file + '.tmp', snapshot, {mode: 0o600});
      await rename(file + '.tmp', file);
      mtime = (await stat(file)).mtimeMs;
    });
    return pending;
  }
  return {load, save};
}

export const userView = ({username, name, role, disabled, createdAt}) => ({username, name, role, disabled: Boolean(disabled), createdAt});

/** Minimum role per API call; anything not listed only needs a signed-in user. */
export function requiredRole(method, pathname) {
  if (pathname.startsWith('/api/auth/users')) return 'admin';
  if (pathname.startsWith('/api/keys') || pathname.startsWith('/api/ai/')) return 'admin';
  if (pathname === '/api/auth/password') return 'viewer';
  if (method === 'GET' || method === 'HEAD') return 'viewer';
  return 'editor';
}

export function createAuth({store}) {
  const failures = new Map();

  const sign = (secret, payload) => createHmac('sha256', secret).update(payload).digest('base64url');
  const cookies = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((part) => part.trim().split('=')).filter(([key]) => key).map(([key, ...rest]) => [key, rest.join('=')]));
  const secure = (req) => req.headers['x-forwarded-proto'] === 'https';
  const clientIp = (req) => String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  function setSession(req, res, user, secret) {
    const payload = Buffer.from(JSON.stringify({u: user.username, v: user.sessionVersion || 0, e: Math.floor(Date.now() / 1000) + SESSION_SECONDS})).toString('base64url');
    res.setHeader('set-cookie', `${COOKIE}=${payload}.${sign(secret, payload)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${secure(req) ? '; Secure' : ''}`);
  }
  const clearSession = (req, res) => res.setHeader('set-cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(req) ? '; Secure' : ''}`);

  /** The signed-in user for this request, or null. */
  async function currentUser(req) {
    const [payload, signature] = String(cookies(req)[COOKIE] || '').split('.');
    if (!payload || !signature) return null;
    const data = await store.load();
    const expected = Buffer.from(sign(data.secret, payload));
    if (expected.length !== Buffer.byteLength(signature) || !timingSafeEqual(expected, Buffer.from(signature))) return null;
    let session;
    try { session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return null; }
    const user = data.users.find((item) => item.username === session.u);
    if (!user || user.disabled || (user.sessionVersion || 0) !== session.v || session.e < Date.now() / 1000) return null;
    return user;
  }

  /** Returns the user allowed to make this API call, or writes a 401/403 and returns null. */
  async function guard(req, res, url) {
    const user = await currentUser(req);
    if (!user) { json(res, 401, {error: 'Bạn cần đăng nhập.'}); return null; }
    if (RANK[user.role] < RANK[requiredRole(req.method, url.pathname)]) { json(res, 403, {error: 'Tài khoản của bạn không có quyền làm việc này.'}); return null; }
    return user;
  }

  const activeAdmins = (users) => users.filter((user) => user.role === 'admin' && !user.disabled);

  /** /api/auth/*. `local` requests (loopback or the Docker network) act as the server owner. */
  async function handle(req, res, url, {local}) {
    const data = await store.load();
    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      const ip = clientIp(req);
      const record = failures.get(ip);
      if (record && record.count >= MAX_FAILURES && Date.now() - record.at < LOCKOUT_MS) return json(res, 429, {error: 'Sai mật khẩu quá nhiều lần. Thử lại sau 15 phút.'});
      const {username, password} = await body(req, 4000);
      const user = data.users.find((item) => item.username === String(username || '').trim().toLowerCase());
      // Hash even for unknown users so response time does not reveal which usernames exist.
      const ok = await verifyPassword(password, user?.password || 'scrypt:AAAAAAAAAAAAAAAAAAAAAA==:' + 'A'.repeat(86) + '==');
      if (!user || !ok || user.disabled) {
        failures.set(ip, {count: (record && Date.now() - record.at < LOCKOUT_MS ? record.count : 0) + 1, at: Date.now()});
        return json(res, 401, {error: 'Sai tên đăng nhập hoặc mật khẩu.'});
      }
      failures.delete(ip);
      setSession(req, res, user, data.secret);
      return json(res, 200, {user: userView(user)});
    }
    if (url.pathname === '/api/auth/logout' && req.method === 'POST') { clearSession(req, res); return json(res, 200, {ok: true}); }
    if (url.pathname === '/api/auth/me' && req.method === 'GET') {
      if (local) return json(res, 200, {user: {username: 'local', name: 'Máy chủ', role: 'admin', disabled: false}, local: true});
      const user = await currentUser(req);
      return user ? json(res, 200, {user: userView(user)}) : json(res, 401, {error: 'Bạn cần đăng nhập.'});
    }

    const actor = local ? null : await guard(req, res, url);
    if (!local && !actor) return;
    if (url.pathname === '/api/auth/password' && req.method === 'POST') {
      if (!actor) return json(res, 400, {error: 'Truy cập local không có tài khoản để đổi mật khẩu.'});
      const {current, next} = await body(req, 4000);
      if (!await verifyPassword(current, actor.password)) return json(res, 400, {error: 'Mật khẩu hiện tại không đúng.'});
      actor.password = await hashPassword(checkPassword(next));
      actor.sessionVersion = (actor.sessionVersion || 0) + 1;
      await store.save();
      setSession(req, res, actor, data.secret);
      return json(res, 200, {ok: true});
    }
    if (url.pathname === '/api/auth/users' && req.method === 'GET') return json(res, 200, {users: data.users.map(userView)});
    if (url.pathname === '/api/auth/users' && req.method === 'POST') {
      const input = await body(req, 4000);
      const username = checkUsername(String(input.username || '').trim().toLowerCase());
      if (data.users.some((user) => user.username === username)) return json(res, 409, {error: 'Tên đăng nhập đã tồn tại.'});
      const user = {username, name: String(input.name || username).trim().slice(0, 60) || username, role: checkRole(input.role || 'editor'), password: await hashPassword(checkPassword(input.password)), sessionVersion: 0, createdAt: new Date().toISOString()};
      data.users.push(user);
      await store.save();
      return json(res, 201, {user: userView(user)});
    }
    const match = url.pathname.match(/^\/api\/auth\/users\/([^/]+)$/);
    if (match) {
      const user = data.users.find((item) => item.username === decodeURIComponent(match[1]));
      if (!user) return json(res, 404, {error: 'Không tìm thấy thành viên.'});
      const self = actor?.username === user.username;
      if (req.method === 'DELETE') {
        if (self) return json(res, 400, {error: 'Không thể tự xoá tài khoản của mình.'});
        if (activeAdmins(data.users).length === 1 && activeAdmins(data.users)[0] === user) return json(res, 400, {error: 'Phải còn ít nhất một admin.'});
        data.users.splice(data.users.indexOf(user), 1);
        await store.save();
        return json(res, 200, {ok: true});
      }
      if (req.method === 'PATCH') {
        const input = await body(req, 4000);
        const next = {...user};
        if (input.name !== undefined) next.name = String(input.name).trim().slice(0, 60) || user.username;
        if (input.role !== undefined) next.role = checkRole(input.role);
        if (input.disabled !== undefined) next.disabled = Boolean(input.disabled);
        if (self && (next.role !== 'admin' || next.disabled)) return json(res, 400, {error: 'Không thể tự hạ quyền hoặc khoá tài khoản của mình.'});
        if (activeAdmins(data.users.map((item) => item === user ? next : item)).length === 0) return json(res, 400, {error: 'Phải còn ít nhất một admin.'});
        if (input.password !== undefined) next.password = await hashPassword(checkPassword(input.password));
        // Role, lock or password changes sign the member out everywhere.
        if (next.role !== user.role || next.disabled !== user.disabled || next.password !== user.password) next.sessionVersion = (user.sessionVersion || 0) + 1;
        Object.assign(user, next);
        await store.save();
        if (self) setSession(req, res, user, data.secret);
        return json(res, 200, {user: userView(user)});
      }
    }
    return json(res, 404, {error: 'Not found'});
  }

  return {guard, handle};
}
