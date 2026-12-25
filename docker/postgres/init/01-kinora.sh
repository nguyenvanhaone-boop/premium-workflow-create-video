#!/bin/sh
# Runs once, on the first start of the postgres-data volume (docker-entrypoint-initdb.d).
# Creates the n8n and kinora databases, each owned by its own login, and the Kinora tables.
set -eu
: "${N8N_DB_PASSWORD:?N8N_DB_PASSWORD is not set}"
: "${KINORA_DB_PASSWORD:?KINORA_DB_PASSWORD is not set}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v n8n_password="$N8N_DB_PASSWORD" -v kinora_password="$KINORA_DB_PASSWORD" <<'SQL'
CREATE ROLE n8n LOGIN PASSWORD :'n8n_password';
CREATE ROLE kinora LOGIN PASSWORD :'kinora_password';
CREATE DATABASE n8n OWNER n8n;
CREATE DATABASE kinora OWNER kinora;
-- Each login only reaches its own database.
REVOKE ALL ON DATABASE n8n FROM PUBLIC;
REVOKE ALL ON DATABASE kinora FROM PUBLIC;
SQL

# Tables are created as kinora, so Kinora and the n8n "Kinora Postgres" credential own them.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname kinora <<'SQL'
SET ROLE kinora;
\i /kinora/kinora-schema.sql
SQL

# pgvector and the document_chunks table (RAG), created as the superuser.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname kinora -f /kinora/kinora-vector.sql
echo "Kinora: created databases n8n and kinora (with pgvector)."
