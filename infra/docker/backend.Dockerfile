# ============================================================
# WMPC backend image (STEP 206/226 IaC artifact)
# Multi-stage, non-root, offline-capable Prisma client build.
# ============================================================

# ---------- stage 1: build ----------
FROM node:22-alpine AS build
WORKDIR /app

# Install dependencies first for layer caching.
COPY backend/package.json backend/package-lock.json ./
RUN npm ci

# Prisma schema + migrations + offline client generator.
COPY backend/prisma ./prisma
COPY backend/scripts/prisma-schema-loader.mjs ./scripts/prisma-schema-loader.mjs
COPY backend/scripts/generate-client.mjs ./scripts/generate-client.mjs
COPY backend/scripts/run-typescript.mjs ./scripts/run-typescript.mjs

# Generate the Prisma client WITHOUT downloading a native engine
# (WASM query compiler is embedded in @prisma/client on Prisma 6).
RUN node scripts/generate-client.mjs

# Application source.
COPY backend/src ./src
COPY backend/tsconfig.json ./

# Compile TypeScript to dist/.
RUN npm run build

# Drop dev dependencies (typescript, vitest, eslint, prisma CLI internals…).
RUN npm prune --omit=dev

# ---------- stage 2: runtime ----------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Non-root user (container security baseline).
RUN addgroup -S wmpc && adduser -S wmpc -G wmpc

COPY --from=build --chown=wmpc:wmpc /app/node_modules ./node_modules
COPY --from=build --chown=wmpc:wmpc /app/dist ./dist
COPY --from=build --chown=wmpc:wmpc /app/prisma ./prisma

# Runtime migration/seed commands use the pg driver already retained by the
# Prisma adapter. They do not need the Prisma CLI or a downloaded engine.
COPY backend/scripts/apply-migrations.mjs ./scripts/apply-migrations.mjs
COPY backend/scripts/seed-staging.mjs ./scripts/seed-staging.mjs
COPY backend/scripts/dr-hosted-verify.mjs ./scripts/dr-hosted-verify.mjs

USER wmpc
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/health >/dev/null 2>&1 || exit 1

CMD ["node", "dist/index.js"]
