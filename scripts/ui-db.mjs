// Kinora's Postgres connection (Docker: DATABASE_URL=postgres://kinora:…@postgres:5432/kinora).
// Without DATABASE_URL every store keeps using its JSON file in n8n/data, as for `npm run ui`.
import {readFile} from 'node:fs/promises';

const SCHEMA_FILE = new URL('../docker/postgres/kinora-schema.sql', import.meta.url);
const pools = new Map();
const ready = new WeakMap();

/** The shared pool for `url`, or null when no database is configured. */
export async function openDatabase(url = process.env.DATABASE_URL) {
  if (!url?.trim()) return null;
  if (!pools.has(url)) {
    const {default: pg} = await import('pg');
    // allowExitOnIdle lets one-shot scripts (scripts/ui-users.mjs) exit without closing the pool.
    const pool = new pg.Pool({connectionString: url, max: 5, allowExitOnIdle: true});
    pool.on('error', (error) => console.error('Postgres:', error.message));
    pools.set(url, pool);
  }
  return pools.get(url);
}

/** Splits the schema file into statements (it has no ';' inside strings or bodies). */
export async function schemaStatements() {
  return (await readFile(SCHEMA_FILE, 'utf8')).replace(/--.*$/gm, '').split(';').map((item) => item.trim()).filter(Boolean);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Creates the Kinora tables if they are missing. Runs once per pool; retries
 * while Postgres is still starting.
 */
export function ensureSchema(db, {attempts = 10, delayMs = 2000} = {}) {
  if (!ready.has(db)) {
    ready.set(db, (async () => {
      const statements = await schemaStatements();
      for (let attempt = 1; ; attempt++) {
        try {
          for (const statement of statements) await db.query(statement);
          return;
        } catch (error) {
          if (attempt >= attempts || !/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|starting up|57P03/.test(`${error.code} ${error.message}`)) throw error;
          console.log(`Đang chờ Postgres (${attempt}/${attempts}): ${error.message}`);
          await wait(delayMs);
        }
      }
    })().catch((error) => { ready.delete(db); throw error; }));
  }
  return ready.get(db);
}

/** Runs `work(client)` inside one transaction. */
export async function transaction(db, work) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export const MAX_EVENTS = 500;

/** Newest pipeline events written by the n8n workflows, optionally for one job. */
export async function listPipelineEvents(db, {job, limit} = {}) {
  if (!db) return [];
  const count = Math.max(1, Math.min(MAX_EVENTS, Number.parseInt(limit, 10) || 100));
  const columns = 'id, job_id, workflow, owner, stage, level, message, node, created_at';
  const {rows} = job
    ? await db.query(`SELECT ${columns} FROM pipeline_events WHERE job_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2`, [String(job), count])
    : await db.query(`SELECT ${columns} FROM pipeline_events ORDER BY created_at DESC, id DESC LIMIT $1`, [count]);
  return rows.map(({id, job_id: jobId, created_at: createdAt, ...event}) => ({id: Number(id), jobId, ...event, createdAt: new Date(createdAt).toISOString()}));
}

/**
 * The workflows' Postgres nodes reference {id: 'kinoraPostgres', name: 'Kinora Postgres'}; both must stay exactly this.
 * docker-compose.yml passes KINORA_DB_PASSWORD (the same one the postgres container gave the kinora login).
 */
export function kinoraPostgresCredential(env = process.env) {
  return {id: 'kinoraPostgres', name: 'Kinora Postgres', type: 'postgres', data: {
    host: env.KINORA_DB_HOST?.trim() || 'postgres', port: Number(env.KINORA_DB_PORT || 5432),
    database: env.KINORA_DB_NAME?.trim() || 'kinora', user: env.KINORA_DB_USER?.trim() || 'kinora',
    password: env.KINORA_DB_PASSWORD || '', ssl: 'disable', allowUnauthorizedCerts: false,
  }};
}
