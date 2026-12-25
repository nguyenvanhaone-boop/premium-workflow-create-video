-- Kinora tables in the `kinora` database. Applied by docker/postgres/init/01-kinora.sh on the
-- first start of the postgres-data volume, and again (idempotently) by Kinora Studio on every start.

-- Generation runs (Studio → Lượt chạy). `data` is the whole job as the API returns it;
-- the other columns are copies for querying in Adminer.
CREATE TABLE IF NOT EXISTS generation_jobs (
  id text PRIMARY KEY,
  status text NOT NULL,
  slug text,
  title text,
  created_by text,
  started_at timestamptz,
  finished_at timestamptz,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Studio accounts. `data` holds the full record, password hash included.
CREATE TABLE IF NOT EXISTS users (
  username text PRIMARY KEY,
  role text NOT NULL,
  disabled boolean NOT NULL DEFAULT false,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Small key/value settings: the cookie-signing secret and the users revision.
CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Written by the n8n workflows (Postgres node, credential "Kinora Postgres").
CREATE TABLE IF NOT EXISTS pipeline_events (
  id bigserial PRIMARY KEY,
  job_id text,
  workflow text NOT NULL,
  owner text,
  stage text,
  level text NOT NULL DEFAULT 'info',
  message text NOT NULL,
  node text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pipeline_events_job_created_idx ON pipeline_events (job_id, created_at);
