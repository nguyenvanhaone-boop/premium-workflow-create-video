import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {newDb} from 'pg-mem';
import {HISTORY_LIMIT, openJobStore} from './ui-job-store.mjs';
import {createAuth, hashPassword, openUserStore} from './ui-auth.mjs';
import {createApi} from './ui-api.mjs';
import {ensureSchema, kinoraPostgresCredential, listPipelineEvents, openDatabase, schemaStatements} from './ui-db.mjs';

// CI has no Postgres: pg-mem runs the real schema file and queries in memory.
// It ignores constraints on a repeated CREATE TABLE IF NOT EXISTS, hence noAstCoverageCheck.
function memoryDb() {
  const {Pool} = newDb({noAstCoverageCheck: true}).adapters.createPg();
  return new Pool();
}

async function rows(db, sql, params) { return (await db.query(sql, params)).rows; }

/** A stand-in for the parts of http.ServerResponse that json() uses. */
function response() {
  return {status: 0, body: null, writeHead(status) { this.status = status; }, end(text) { this.body = JSON.parse(text); }};
}

describe('Postgres storage', () => {
  let dir, db, log;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'kinora-db-'));
    db = memoryDb();
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(async () => { log.mockRestore(); await rm(dir, {recursive: true, force: true}); });

  it('uses no database without DATABASE_URL', async () => {
    expect(await openDatabase('')).toBeNull();
    expect(await openDatabase(undefined)).toBeNull();
  });

  it('applies the schema once per pool, and the schema is safe to run again', async () => {
    await ensureSchema(db);
    await ensureSchema(db);
    for (const statement of await schemaStatements()) await db.query(statement);
    const tables = (await rows(db, "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")).map((row) => row.table_name);
    expect(tables).toEqual(expect.arrayContaining(['generation_jobs', 'users', 'pipeline_events', 'app_settings']));
  });

  describe('job history', () => {
    it('imports the JSON history once, keeps the file, and interrupts running jobs', async () => {
      const file = path.join(dir, 'jobs.json');
      const legacy = JSON.stringify([
        {id: 'new', status: 'running', slug: 'b', startedAt: '2026-02-02T00:00:00.000Z', log: ['started'], runnerToken: 'secret'},
        {id: 'old', status: 'passed', slug: 'a', title: 'Old', createdBy: 'Boss', startedAt: '2026-01-01T00:00:00.000Z', finishedAt: '2026-01-01T00:05:00.000Z', log: []},
      ]);
      await writeFile(file, legacy);
      const store = await openJobStore(file, {db});
      expect(store.jobs.map((job) => job.id)).toEqual(['new', 'old']);
      expect(store.jobs[0].status).toBe('interrupted');
      expect(log).toHaveBeenCalledWith(expect.stringContaining('Đã chuyển 2 lượt chạy'));
      expect(await readFile(file, 'utf8')).toBe(legacy);

      const saved = await rows(db, 'SELECT id, status, slug, title, created_by, started_at, finished_at, data FROM generation_jobs ORDER BY id');
      expect(saved.map((row) => [row.id, row.status])).toEqual([['new', 'interrupted'], ['old', 'passed']]);
      expect(saved[1]).toMatchObject({slug: 'a', title: 'Old', created_by: 'Boss'});
      expect(new Date(saved[1].finished_at).toISOString()).toBe('2026-01-01T00:05:00.000Z');
      expect(saved[0].data).not.toHaveProperty('runnerToken');

      // The table is no longer empty: a second start reads Postgres and ignores the file.
      await writeFile(file, '[]');
      const again = await openJobStore(file, {db});
      expect(again.jobs.map((job) => job.id)).toEqual(['new', 'old']);
      expect(again.jobs[0].log).toHaveLength(2);
    });

    it('does not import again once the import is recorded, even with an empty table', async () => {
      const file = path.join(dir, 'jobs.json');
      await openJobStore(file, {db});
      await writeFile(file, JSON.stringify([{id: 'late', status: 'passed', log: []}]));
      expect((await openJobStore(file, {db})).jobs).toEqual([]);
    });

    it('refuses to start on a corrupt JSON history instead of dropping it', async () => {
      const file = path.join(dir, 'jobs.json');
      await writeFile(file, '{broken');
      await expect(openJobStore(file, {db})).rejects.toThrow(/Postgres/);
      expect(await readFile(file, 'utf8')).toBe('{broken');
    });

    it('saves a snapshot, strips secrets and survives a restart', async () => {
      const file = path.join(dir, 'jobs.json');
      const store = await openJobStore(file, {db});
      const first = {id: 'one', status: 'failed', startedAt: '2026-03-01T00:00:00.000Z', log: ['failure detail'], runnerToken: 'secret', input: {content: 'private'}, approval: {resumeUrl: 'http://n8n/webhook-waiting/1', step: 'script'}};
      store.jobs.unshift(first);
      const saving = store.save(store.jobs);
      first.log.push('later mutation');
      await saving;
      expect((await rows(db, 'SELECT data FROM generation_jobs'))[0].data.log).toEqual(['failure detail']);
      store.jobs.unshift({id: 'two', status: 'running', startedAt: '2026-03-02T00:00:00.000Z', log: ['started']});
      await store.save(store.jobs);
      const restored = await openJobStore(file, {db});
      expect(restored.jobs.map((job) => job.id)).toEqual(['two', 'one']);
      expect(restored.jobs[1].log).toEqual(['failure detail', 'later mutation']);
      expect(restored.jobs[1]).not.toHaveProperty('runnerToken');
      expect(restored.jobs[1]).not.toHaveProperty('input');
      expect(restored.jobs[1].approval).toEqual({step: 'script'});
      expect(restored.jobs[0].status).toBe('interrupted');
    });

    it('keeps the newest 100 runs and deletes the trimmed rows, never a running job', async () => {
      const store = await openJobStore(path.join(dir, 'jobs.json'), {db});
      const start = Date.parse('2026-01-01T00:00:00.000Z');
      // Newest first, like state.generationJobs; one very old run is still running.
      store.jobs.push(...Array.from({length: 150}, (_, i) => ({id: `job-${i}`, status: i === 149 ? 'running' : 'passed', startedAt: new Date(start - i * 60_000).toISOString(), log: []})));
      await store.save(store.jobs);
      expect(store.jobs).toHaveLength(HISTORY_LIMIT);
      const ids = (await rows(db, 'SELECT id FROM generation_jobs')).map((row) => row.id);
      expect(ids).toHaveLength(HISTORY_LIMIT);
      expect(ids).toContain('job-149');
      expect(ids).not.toContain('job-120');
      store.jobs.splice(0, 1);
      await store.save(store.jobs);
      expect((await rows(db, 'SELECT id FROM generation_jobs')).map((row) => row.id)).not.toContain('job-0');
    });
  });

  describe('accounts', () => {
    it('imports kinora-users.json with its secret, so existing sessions stay valid', async () => {
      const file = path.join(dir, 'users.json');
      const legacy = JSON.stringify({secret: 'old-secret', users: [
        {username: 'boss', name: 'Boss', role: 'admin', password: await hashPassword('boss-password'), sessionVersion: 0, createdAt: '2026-01-01T00:00:00.000Z'},
        {username: 'watcher', name: 'Watcher', role: 'viewer', disabled: true, password: await hashPassword('watch-password'), sessionVersion: 2, createdAt: '2026-01-02T00:00:00.000Z'},
      ]});
      await writeFile(file, legacy);
      const store = await openUserStore(file, {db});
      const data = await store.load();
      expect(data.secret).toBe('old-secret');
      expect(data.users.map((user) => user.username)).toEqual(['boss', 'watcher']);
      expect(log).toHaveBeenCalledWith(expect.stringContaining('Đã chuyển 2 tài khoản'));
      expect(await readFile(file, 'utf8')).toBe(legacy);
      expect(await rows(db, 'SELECT username, role, disabled FROM users ORDER BY username')).toEqual([
        {username: 'boss', role: 'admin', disabled: false}, {username: 'watcher', role: 'viewer', disabled: true},
      ]);
      // Already imported: a changed file is ignored on the next start.
      await writeFile(file, JSON.stringify({secret: 'other', users: []}));
      expect((await (await openUserStore(file, {db})).load()).secret).toBe('old-secret');
    });

    it('creates a secret on a fresh database and persists changes made through the store', async () => {
      const store = await openUserStore(path.join(dir, 'missing.json'), {db});
      const data = await store.load();
      expect(data.users).toEqual([]);
      expect(data.secret).toMatch(/^[A-Za-z0-9+/=]{40,}$/);
      data.users.push({username: 'boss', name: 'Boss', role: 'admin', password: 'hash', sessionVersion: 0, createdAt: new Date().toISOString()});
      await store.save();
      // A second process (scripts/ui-users.mjs) sees it, and its change reaches the first store.
      const other = await openUserStore(path.join(dir, 'missing.json'), {db});
      const seen = await other.load();
      expect(seen.secret).toBe(data.secret);
      seen.users[0].role = 'editor';
      seen.users.push({username: 'next', name: 'Next', role: 'viewer', password: 'hash', sessionVersion: 0, createdAt: new Date().toISOString()});
      await other.save();
      expect((await store.load()).users.map((user) => [user.username, user.role])).toEqual([['boss', 'editor'], ['next', 'viewer']]);
      seen.users.splice(1, 1);
      await other.save();
      expect((await rows(db, 'SELECT username FROM users')).map((row) => row.username)).toEqual(['boss']);
    });

    it('signs in against accounts stored in Postgres', async () => {
      const store = await openUserStore(path.join(dir, 'users.json'), {db});
      const data = await store.load();
      data.users.push({username: 'boss', name: 'Boss', role: 'admin', password: await hashPassword('boss-password'), sessionVersion: 0});
      await store.save();
      const auth = createAuth({store});
      const req = Object.assign([Buffer.from(JSON.stringify({username: 'boss', password: 'boss-password'}))], {headers: {}, socket: {remoteAddress: '127.0.0.1'}, method: 'POST'});
      const res = Object.assign(response(), {headers: {}, setHeader(name, value) { this.headers[name] = value; }});
      await auth.handle(req, res, new URL('http://127.0.0.1/api/auth/login'), {local: false});
      expect(res.status).toBe(200);
      expect(res.headers['set-cookie']).toMatch(/^kinora_session=/);
    });
  });

  describe('pipeline events', () => {
    it('lists the newest events, optionally for one job', async () => {
      await ensureSchema(db);
      for (const [job, message] of [['a', 'first'], ['b', 'other'], ['a', 'second']]) {
        await db.query('INSERT INTO pipeline_events (job_id, workflow, owner, stage, message, node) VALUES ($1, $2, $3, $4, $5, $6)', [job, 'Motion Agent', 'writer', 'planner', message, 'Log']);
      }
      const events = await listPipelineEvents(db, {job: 'a'});
      expect(events.map((event) => event.message)).toEqual(['second', 'first']);
      expect(events[0]).toMatchObject({jobId: 'a', workflow: 'Motion Agent', owner: 'writer', stage: 'planner', level: 'info', node: 'Log'});
      expect(typeof events[0].id).toBe('number');
      expect(events[0].createdAt).toMatch(/Z$/);
      expect(await listPipelineEvents(db, {limit: '1'})).toHaveLength(1);
      expect(await listPipelineEvents(null, {job: 'a'})).toEqual([]);
    });

    it('serves GET /api/pipeline-events, empty without a database', async () => {
      await ensureSchema(db);
      await db.query("INSERT INTO pipeline_events (job_id, workflow, message) VALUES ('job-1', 'Motion Agent', 'hello')");
      const generationStore = await openJobStore(path.join(dir, 'jobs.json'), {db: null});
      const call = async (options, query) => {
        const {api} = createApi({root: dir, templates: [], validators: {}, generationStore, getPort: () => 0, defaultWebhook: 'http://127.0.0.1:1/webhook', webhookSecret: 'secret', ...options});
        const res = response();
        await api({method: 'GET', headers: {}}, res, new URL(`http://127.0.0.1/api/pipeline-events${query}`));
        return res;
      };
      expect((await call({}, '?job=job-1')).body).toEqual({events: []});
      const res = await call({db}, '?job=job-1&limit=5');
      expect(res.status).toBe(200);
      expect(res.body.events.map((event) => event.message)).toEqual(['hello']);
    });
  });

  it('builds the n8n "Kinora Postgres" credential from the environment', () => {
    expect(kinoraPostgresCredential({KINORA_DB_PASSWORD: 'pw'})).toEqual({id: 'kinoraPostgres', name: 'Kinora Postgres', type: 'postgres', data: {
      host: 'postgres', port: 5432, database: 'kinora', user: 'kinora', password: 'pw', ssl: 'disable', allowUnauthorizedCerts: false,
    }});
  });
});
