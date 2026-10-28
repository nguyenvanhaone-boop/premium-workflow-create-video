# Kinora Studio (web UI + pipeline API + Remotion renderer).
# Used by docker-compose.yml; see docs/DOCKER.md.
FROM node:24-bookworm-slim

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
# ffmpeg for audio conversion; the rest are the shared libraries Remotion's
# headless Chrome needs on Debian.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg ca-certificates \
      libnss3 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libgbm1 libasound2 \
      libxrandr2 libxkbcommon0 libxfixes3 libxcomposite1 libxdamage1 \
      libpango-1.0-0 libcairo2 libcups2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
# Download Remotion's headless browser at build time instead of on the first render.
RUN npx remotion browser ensure

COPY . .
RUN node scripts/ui-build.mjs

ENV UI_HOST=0.0.0.0 UI_PORT=4174 UI_PREBUILT=1
EXPOSE 4174
CMD ["node", "scripts/ui-server.mjs"]
