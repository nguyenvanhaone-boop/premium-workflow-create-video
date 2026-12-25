// Studio accounts in Postgres (table `users`, cookie secret in `app_settings`).
// Same shape as n8n/data/kinora-users.json: load() → {secret, users}; mutate; save().
import {randomBytes, randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {ensureSchema, transaction} from './ui-db.mjs';

const SECRET = 'session_secret';
const REVISION = 'users_revision';

const UPSERT_USER = `INSERT INTO users (username, role, disabled, data, updated_at) VALUES ($1, $2, $3, $4::jsonb, now())
  ON CONFLICT (username) DO UPDATE SET role = EXCLUDED.role, disabled = EXCLUDED.disabled, data = EXCLUDED.data, updated_at = now()`;
const UPSERT_SETTING = `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, now())
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;

async function setting(db, key) {
  const {rows} = await db.query('SELECT value FROM app_settings WHERE key = $1', [key]);
  return rows[0]?.value ?? null;
}

/** Oldest account first, like the order users were added to the JSON file. */
const byCreation = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || a.username.localeCompare(b.username);

/** Replaces every account with `data.users` and stamps a new revision, in one transaction. */
async function writeUsers(db, data, revision) {
  await transaction(db, async (client) => {
    const {rows} = await client.query('SELECT username FROM users');
    const keep = new Set(data.users.map((user) => user.username));
    for (const user of data.users) await client.query(UPSERT_USER, [user.username, user.role, Boolean(user.disabled), JSON.stringify(user)]);
    for (const {username} of rows) if (!keep.has(username)) await client.query('DELETE FROM users WHERE username = $1', [username]);
    await client.query(UPSERT_SETTING, [SECRET, data.secret]);
    await client.query(UPSERT_SETTING, [REVISION, revision]);
  });
}

/** First start on Postgres: copy kinora-users.json in (secret included, so sessions stay valid). The file is left as a backup. */
async function importUsersFile(db, file) {
  if (await setting(db, SECRET)) return;
  const {rows} = await db.query('SELECT count(*)::int AS count FROM users');
  if (rows[0].count) return;
  let data;
  try { data = JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return; throw new Error(`Không đọc được ${file} để chuyển tài khoản sang Postgres: ${error.message}`); }
  if (!data || typeof data.secret !== 'string' || !Array.isArray(data.users)) throw new Error(`${file} không đúng định dạng, chưa chuyển tài khoản sang Postgres.`);
  await writeUsers(db, data, randomUUID());
  console.log(`Đã chuyển ${data.users.length} tài khoản từ ${file} sang Postgres (file JSON được giữ lại làm bản sao lưu).`);
}

/**
 * Re-reads the accounts only when the stored revision changed, so
 * `scripts/ui-users.mjs` can edit them while the server runs.
 */
export async function openDbUserStore(db, file) {
  await ensureSchema(db);
  await importUsersFile(db, file);
  let cache = null;
  let revision = null;
  let pending = Promise.resolve();
  async function load() {
    const current = await setting(db, REVISION);
    if (cache && current === revision) return cache;
    const secret = await setting(db, SECRET);
    if (!secret) { cache = {secret: randomBytes(32).toString('base64'), users: []}; await save(); return cache; }
    const {rows} = await db.query('SELECT data FROM users');
    cache = {secret, users: rows.map(({data}) => data).sort(byCreation)};
    revision = current;
    return cache;
  }
  function save() {
    const snapshot = JSON.parse(JSON.stringify(cache));
    // Ours from now on: a load() racing this write must not swap in a fresh copy.
    const next = randomUUID();
    revision = next;
    pending = pending.catch(() => {}).then(() => writeUsers(db, snapshot, next));
    return pending;
  }
  return {load, save};
}
