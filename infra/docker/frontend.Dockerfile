# ============================================================
# WMPC frontend image (STEP 206/226 IaC artifact)
# Next.js standalone multi-stage build.
# ============================================================

# ---------- stage 1: build ----------
FROM node:22-alpine AS build
WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

# frontend/tsconfig.json resolves @wmpc/ui from ../packages/wmpc-ui. Keep the
# same layout in the image and install the package's peer/dev dependencies so
# module resolution also works when Next traces source outside /app.
COPY packages/wmpc-ui/package.json packages/wmpc-ui/package-lock.json /packages/wmpc-ui/
RUN npm --prefix /packages/wmpc-ui ci
COPY packages/wmpc-ui/ /packages/wmpc-ui/

COPY frontend/ .
# The API base URL is baked at build time (Next.js env). Default to the
# same-origin /api/v1 so the browser never calls localhost from prod.
ARG NEXT_PUBLIC_API_URL=/api/v1
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

RUN npm run build

# ---------- stage 2: runtime (standalone) ----------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -S wmpc && adduser -S wmpc -G wmpc

COPY --from=build --chown=wmpc:wmpc /app/.next/standalone ./
COPY --from=build --chown=wmpc:wmpc /app/.next/static ./.next/static
COPY --from=build --chown=wmpc:wmpc /app/public ./public

USER wmpc
EXPOSE 3000

CMD ["node", "server.js"]
