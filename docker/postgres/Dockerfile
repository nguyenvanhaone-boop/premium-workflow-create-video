# Postgres for Kinora: the official 17-alpine image plus the pgvector extension, which stores
# the embeddings of the documents users attach (workflow 15 writes them, workflow 02 searches them).
# Built on the same alpine base as before, so an existing data volume keeps working unchanged.
FROM postgres:17-alpine
ARG PGVECTOR_VERSION=0.8.7
RUN apk add --no-cache --virtual .pgvector-build git build-base \
 && git clone --branch "v${PGVECTOR_VERSION}" --depth 1 https://github.com/pgvector/pgvector.git /tmp/pgvector \
 && cd /tmp/pgvector \
 # OPTFLAGS="" keeps the build portable (no -march=native); with_llvm=no skips JIT bitcode (needs clang).
 && make OPTFLAGS="" with_llvm=no \
 && make install with_llvm=no \
 && cd / && rm -rf /tmp/pgvector \
 && apk del .pgvector-build
