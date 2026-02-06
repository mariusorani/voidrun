# ============================================================================
# VOIDRUN — Multi-stage Dockerfile
# ============================================================================

# --- Stage 1: Build ----------------------------------------------------------
FROM node:20-alpine AS build

# Install build tools for native modules (better-sqlite3)
RUN apk add --no-cache python3 make g++

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy workspace config and all package.json files first (cache layers)
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* ./
COPY packages/shared/package.json packages/shared/
COPY packages/game/package.json packages/game/
COPY packages/web/package.json packages/web/
COPY packages/api/package.json packages/api/

RUN pnpm install --frozen-lockfile || pnpm install

# Copy all source code
COPY packages/ packages/
COPY tsconfig.json ./

# Build frontend with Vite
RUN cd packages/web && npx vite build

# Copy landing page to dist (static HTML, no build step)
RUN mkdir -p packages/landing/dist && cp packages/landing/index.html packages/landing/dist/index.html

# --- Stage 2: Runtime --------------------------------------------------------
FROM node:20-alpine

# Runtime deps for better-sqlite3
RUN apk add --no-cache libstdc++

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy workspace config for pnpm resolution
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* ./
COPY packages/api/package.json packages/api/
COPY packages/shared/package.json packages/shared/

# Install production deps (including native builds)
RUN apk add --no-cache python3 make g++ && \
    (pnpm install --prod --frozen-lockfile || pnpm install --prod) && \
    apk del python3 make g++

# Copy built web assets
COPY --from=build /app/packages/web/dist packages/web/dist

# Copy API source (runs via tsx at runtime)
COPY --from=build /app/packages/api packages/api

# Copy shared source (imported by API)
COPY --from=build /app/packages/shared packages/shared

# Copy landing page dist
COPY --from=build /app/packages/landing/dist packages/landing/dist

# Create data directory for SQLite
RUN mkdir -p /data

ENV DATABASE_PATH=/data/voidrun.db
ENV PORT=8080
ENV NODE_ENV=production

EXPOSE 8080

CMD ["npx", "tsx", "packages/api/src/server.ts"]
