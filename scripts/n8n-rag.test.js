// RAG over the documents users attach: 15 · Nạp tài liệu writes chunks to pgvector, 02 searches them.
import {describe, expect, it} from 'vitest';
import {byId, nodesOf, workflows} from './n8n-workflows.test-helper.js';

const ingest = nodesOf('kinora15Ingest');
const research = nodesOf('kinora02Research');
const main = byId.motionAgentPipeline;
const edges = (w, from, type = 'main') => (w.connections[from]?.[type] || []).flat().map((e) => e.node);
const now = {setZone: () => ({toFormat: () => '25/12/2026'})};
const code = (node, json, refs = {}) => new Function('$json', '$', '$now', node.parameters.jsCode)(json, (ref) => ({
  first: () => ({json: refs[ref]}), all: () => (refs[ref] || []).map((item) => ({json: item})), isExecuted: ref in refs,
}), now);

describe('15 · Nạp tài liệu (RAG)', () => {
  it('is called by 00 after the resume check and before research, so a resumed run skips it', () => {
    expect(edges(main, 'Resume?')).toEqual(['Load Approved Script', '15 Nạp tài liệu (RAG)']);
    expect(edges(main, '15 Nạp tài liệu (RAG)')).toEqual(['02 Nghiên cứu & dàn ý']);
  });

  it('splits the full text into chunks with Gemini embeddings, tagged with the job and the file', () => {
    const store = ingest['Nạp vào pgvector'];
    expect(store.parameters).toMatchObject({mode: 'insert', tableName: 'document_chunks'});
    expect(store.credentials).toEqual({postgres: {id: 'kinoraPostgres', name: 'Kinora Postgres'}});
    const w = byId.kinora15Ingest;
    expect(edges(w, 'Gemini Embeddings', 'ai_embedding')).toEqual(['Nạp vào pgvector']);
    expect(edges(w, 'Đọc nội dung file', 'ai_document')).toEqual(['Nạp vào pgvector']);
    expect(edges(w, 'Chia đoạn 1.200 ký tự', 'ai_textSplitter')).toEqual(['Đọc nội dung file']);
    const meta = ingest['Đọc nội dung file'].parameters.options.metadata.metadataValues.map((m) => m.name);
    expect(meta).toEqual(['job_id', 'file', 'indexed_at']);
    // A failed insert (quota, database down) only logs a warning: research still has the brief.
    expect(store.onError).toBe('continueErrorOutput');
    expect(edges(w, 'Nạp vào pgvector')).toEqual(['Dọn đoạn cũ hơn 7 ngày', 'Ghi sự kiện: nạp tài liệu lỗi']);
  });

  it('reads the documents from Kinora with the runner token and keeps one item per file with text', () => {
    const fetch = ingest['Lấy toàn văn tài liệu'];
    expect(fetch.parameters.method).toBe('GET');
    expect(fetch.parameters.url).toMatch(/pipelineUrl \}\}\/documents$/);
    expect(fetch.parameters.headerParameters.parameters.map((h) => h.name)).toContain('x-runner-token');
    const job = {jobId: 'j1'};
    const items = code(ingest['Tách từng file'], {documents: [{name: 'a.pdf', text: 'Nội dung A'}, {name: 'b.txt', text: '   '}, null]}, {Start: {job}});
    expect(items.map((i) => i.json)).toEqual([{jobId: 'j1', file: 'a.pdf', text: 'Nội dung A', chars: 10, indexedAt: expect.any(String)}]);
    expect(code(ingest['Tách từng file'], {documents: []}, {Start: {job}})).toEqual([{json: {empty: true}}]);
  });

  it('only cleans up with one fixed query, and never stops the run when it fails', () => {
    const other = workflows.flatMap((w) => w.nodes.filter((n) => n.type === 'n8n-nodes-base.postgres' && n.parameters.operation !== 'insert'));
    expect(other.map((n) => n.name)).toEqual(['Dọn đoạn cũ hơn 7 ngày']);
    const [prune] = other;
    expect(prune.parameters.query).toBe("DELETE FROM document_chunks WHERE (metadata->>'indexed_at')::timestamptz < now() - interval '7 days'");
    expect(prune.onError).toBe('continueRegularOutput');
  });

  it('reports what it did on every branch', () => {
    const ret = ingest.Return;
    expect(code(ret, {}, {}).map((i) => i.json)).toEqual([{documents: 0, chunks: 0}]);
    const refs = {'Tách từng file': [{file: 'a.pdf'}, {file: 'b.pdf'}], 'Nạp vào pgvector': [{}, {}, {}], 'Dọn đoạn cũ hơn 7 ngày': [{}]};
    expect(code(ret, {}, refs)[0].json).toEqual({documents: 2, chunks: 3});
    // Insert failed: the error item is not a chunk.
    const failed = {'Tách từng file': [{file: 'a.pdf'}], 'Nạp vào pgvector': [{error: 'quota'}]};
    expect(code(ret, {}, failed)[0].json).toEqual({documents: 1, chunks: 0});
  });
});

describe('02 · searching the documents', () => {
  it('gives the research agent a search tool limited to this job', () => {
    const tool = research['Tìm trong tài liệu'];
    expect(tool.parameters).toMatchObject({mode: 'retrieve-as-tool', tableName: 'document_chunks'});
    expect(tool.parameters.options.metadata.metadataValues).toEqual([{name: 'job_id', value: "={{ $('Start').first().json.job.jobId }}"}]);
    const w = byId.kinora02Research;
    expect(edges(w, 'Tìm trong tài liệu', 'ai_tool')).toEqual(['Research & Plan Agent']);
    expect(edges(w, 'Gemini Embeddings (tìm)', 'ai_embedding')).toEqual(['Tìm trong tài liệu']);
    // Same embedding model as 15, or the vectors would not compare.
    expect(research['Gemini Embeddings (tìm)'].parameters.modelName).toBe(ingest['Gemini Embeddings'].parameters.modelName);
    expect(research['Research & Plan Agent'].parameters.options.systemMessage).toContain('Tìm trong tài liệu');
  });
});

describe('01 · documents count', () => {
  const validate = nodesOf('kinora01Intake')['Validate Job Input'];
  const body = {jobId: 'j', slug: 's', content: 'Một chủ đề đủ dài để tạo video thử', templateId: 'news/tech-dark', pipelineUrl: 'http://k/p', callbackUrl: 'http://k/e', runnerToken: 't'};
  const run = (extra) => code(validate, {data: {body: {...body, ...extra}}})[0].json;
  it('passes the number of attached files on, clamped to 0–5', () => {
    expect(run({documents: 2}).documents).toBe(2);
    expect(run({documents: 9}).documents).toBe(5);
    expect(run({documents: '3'}).documents).toBe(0);
    expect(run({}).documents).toBe(0);
  });
});
