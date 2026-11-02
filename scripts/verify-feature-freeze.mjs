#!/usr/bin/env node
/**
 * WMPC — Feature Freeze & Scope Governance Gate (Session 1).
 *
 * Enforces two non-negotiable launch-stabilization invariants:
 *   1. No new business verticals or unapproved surface expansion (Prisma
 *      models/enums, backend services, API route modules, OpenAPI paths/ops,
 *      frontend pages) unless explicitly registered in `approvedExceptions`
 *      inside `docs/ops/feature-freeze-baseline.json` to fix an existing
 *      feature or satisfy a production requirement.
 *   2. No removal of existing working functionality simply to reduce
 *      complexity (counts may never drop below the baseline without explicit
 *      governance approval).
 *
 * Supports both single-file (`backend/prisma/schema.prisma`) and domain-split
 * multi-file (`backend/prisma/schema/*.prisma`) Prisma layouts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baselinePath = path.join(repoRoot, 'docs', 'ops', 'feature-freeze-baseline.json');

function walk(dir, predicate) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, predicate));
    else if (predicate(full, entry.name)) out.push(full);
  }
  return out;
}

export function readPrismaSchemaText(root = repoRoot) {
  const parts = [];
  const singleFile = path.join(root, 'backend', 'prisma', 'schema.prisma');
  if (fs.existsSync(singleFile)) parts.push(fs.readFileSync(singleFile, 'utf8'));
  for (const sub of ['domains', 'schema']) {
    const dir = path.join(root, 'backend', 'prisma', sub);
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
      for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.prisma')).sort()) {
        parts.push(fs.readFileSync(path.join(dir, f), 'utf8'));
      }
    }
  }
  return parts.join('\n');
}

function openApiCounts(root = repoRoot) {
  const source = fs.readFileSync(
    path.join(root, 'backend', 'docs', 'windels-platform.openapi.yaml'),
    'utf8',
  );
  const block = /^paths:\n(.*?)(?=^\w)/sm.exec(source);
  if (!block) throw new Error('OpenAPI paths block not found');
  return {
    openApiPaths: (block[1].match(/^ {2}\/\S+:/gm) ?? []).length,
    openApiOperations: (block[1].match(/^ {4}(get|post|put|patch|delete):/gm) ?? []).length,
  };
}

export function measureSurface(root = repoRoot) {
  const schema = readPrismaSchemaText(root);
  const openApi = openApiCounts(root);
  return {
    prismaModels: (schema.match(/^model\s+\w+/gm) ?? []).length,
    prismaEnums: (schema.match(/^enum\s+\w+/gm) ?? []).length,
    backendServices: walk(path.join(root, 'backend', 'src', 'services'), (_, n) => n.endsWith('.ts')).length,
    backendRoutes: walk(path.join(root, 'backend', 'src', 'routes'), (_, n) => n.endsWith('.ts')).length,
    openApiPaths: openApi.openApiPaths,
    openApiOperations: openApi.openApiOperations,
    frontendPages: walk(
      path.join(root, 'frontend', 'src', 'app'),
      (_, n) => n === 'page.tsx' || n === 'page.ts',
    ).length,
  };
}

export function verifyFeatureFreeze(root = repoRoot) {
  const config = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  const actual = measureSurface(root);
  const exceptions = Array.isArray(config.approvedExceptions) ? config.approvedExceptions : [];

  const deltas = {};
  for (const ex of exceptions) {
    if (!ex.metric || typeof ex.delta !== 'number' || !ex.reason || !ex.ticket) {
      throw new Error('Invalid approvedExceptions entry in feature-freeze-baseline.json');
    }
    deltas[ex.metric] = (deltas[ex.metric] ?? 0) + ex.delta;
  }

  const failures = [];
  for (const [metric, baseValue] of Object.entries(config.baseline)) {
    const expected = baseValue + (deltas[metric] ?? 0);
    const current = actual[metric];
    if (current > expected) {
      failures.push(
        `${metric}: measured ${current} > frozen ceiling ${expected} (unapproved expansion under FEATURE_FREEZE_ACTIVE)`,
      );
    } else if (current < expected) {
      failures.push(
        `${metric}: measured ${current} < frozen baseline ${expected} (unapproved feature removal prohibited)`,
      );
    }
  }

  return { ok: failures.length === 0, policy: config.policy, baseline: config.baseline, actual, failures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = verifyFeatureFreeze();
  if (!result.ok) {
    console.error('❌ FEATURE FREEZE VIOLATION:');
    for (const f of result.failures) console.error(`   • ${f}`);
    process.exit(1);
  }
  console.log(`✅ Feature freeze verified (${result.policy}):`);
  for (const [k, v] of Object.entries(result.actual)) {
    console.log(`   • ${k} = ${v}`);
  }
}
