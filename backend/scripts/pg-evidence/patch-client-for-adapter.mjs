#!/usr/bin/env node
// ============================================================
// WMPC — Sandbox-only Prisma Client adapter shim
//
// Purpose: run the DB-gated vitest suites (WMPC_RUN_DB_TESTS=1)
// in environments where the Prisma NATIVE query engine cannot be
// downloaded (sandboxes/CI with allowlisted egress). The client
// is generated with the `driverAdapters` preview feature; this
// patch makes every `new PrismaClient()` default to the pure-JS
// `@prisma/adapter-pg` driver bound to DATABASE_URL (or the
// caller's datasource URL), so no native engine is needed.
//
// REQUIRED prerequisite: temporarily enable the preview feature
// in prisma/schema.prisma, install @prisma/adapter-pg, generate:
//   generator client {
//     provider        = "prisma-client-js"
//     previewFeatures = ["driverAdapters"]
//   }
//   npm i -D @prisma/adapter-pg && node scripts/generate-client.mjs
// NOTE (verified 2026-08-12): Prisma 5.20's driverAdapters still
// requires the native library engine at runtime — the Rust engine
// is the query compiler; the adapter only supplies the connection.
// engineType="client" (WASM) arrived in Prisma 6. So this shim is
// currently a RECIPE for engine-less environments only after a
// Prisma 6 upgrade; on 5.20 the DB suites need the native engine.
//
// This patches node_modules ONLY — it is never committed to the
// client package, never shipped, and has zero effect on the
// committed source. Production remains on the native engine.
//
// Usage (after `npm ci` + `node scripts/generate-client.mjs`):
//   node scripts/pg-evidence/patch-client-for-adapter.mjs
// Then:
//   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npm test
//
// Idempotent: re-running replaces the wrapper.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientIndex = path.resolve(__dirname, '../../node_modules/.prisma/client/index.js');

let src = fs.readFileSync(clientIndex, 'utf8');

const MARKER = '// [WMPC sandbox adapter shim]';
const TRAILER = 'Object.assign(exports, Prisma)';
const firstMarker = src.indexOf(MARKER);
if (firstMarker >= 0) {
  console.log('adapter shim already applied — stripping and re-applying');
  // Cut EVERYTHING between the first marker and the trailer (handles stacked
  // blocks from previous runs — idempotent re-runs).
  const trailerAt = src.indexOf(TRAILER, firstMarker);
  if (trailerAt < 0) {
    console.error('trailer anchor not found — refusing to mangle client');
    process.exit(1);
  }
  src = src.slice(0, firstMarker) + '\n' + src.slice(trailerAt);
}

const spliceAt = src.lastIndexOf('exports.PrismaClient = PrismaClient');
if (spliceAt < 0) {
  console.error('exports.PrismaClient anchor not found — client shape changed?');
  process.exit(1);
}

const shim = `
${MARKER}
// Sandbox/offline-only: default every PrismaClient to the pg driver adapter.
// Never ships; see scripts/pg-evidence/patch-client-for-adapter.mjs.
{
  const { Pool } = require('pg');
  const { PrismaPg } = require('@prisma/adapter-pg');
  const __WmpcBaseClient = exports.PrismaClient;
  exports.PrismaClient = class extends __WmpcBaseClient {
    constructor(options) {
      const opts = { ...(options || {}) };
      if (!opts.adapter) {
        let url = opts.datasourceUrl || process.env.DATABASE_URL || '';
        if (!url && opts.datasources) {
          const ds = Object.values(opts.datasources)[0];
          url = (ds && (ds.url || ds.url?.value)) || '';
        }
        if (!url) throw new Error('WMPC adapter shim: no DATABASE_URL to bind');
        opts.adapter = new PrismaPg(new Pool({ connectionString: url }));
        delete opts.datasources;
        delete opts.datasourceUrl;
      }
      super(opts);
    }
  };
}
`;

const next = src.slice(0, spliceAt + 'exports.PrismaClient = PrismaClient'.length) + shim + src.slice(spliceAt + 'exports.PrismaClient = PrismaClient'.length);
fs.writeFileSync(clientIndex, next);
console.log('adapter shim applied to', clientIndex);
