-- Document chunks for RAG (workflow 15 writes them, workflow 02 searches them). Needs the
-- pgvector extension, which only a superuser can create: 01-kinora.sh runs this file on the
-- first start of the volume; on an existing volume run it once by hand (docs/DOCKER.md).
CREATE EXTENSION IF NOT EXISTS vector;
-- The column layout the n8n "Postgres PGVector Store" node expects; it would create the same
-- table on its first insert. `metadata` holds job_id, file, chunk and indexed_at.
CREATE TABLE IF NOT EXISTS document_chunks (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  text text,
  metadata jsonb,
  embedding vector
);
CREATE INDEX IF NOT EXISTS document_chunks_job_idx ON document_chunks ((metadata->>'job_id'));
ALTER TABLE document_chunks OWNER TO kinora;
