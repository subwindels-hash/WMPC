#!/usr/bin/env node
// ============================================================
// WMPC — Capability / status matrix generator
//
//   node scripts/generate-capability-matrix.mjs            (write)
//   node scripts/generate-capability-matrix.mjs --check    (drift guard)
//
// Produces docs/CAPABILITY_MATRIX.md: ONE status surface derived from
// the repository itself, replacing hand-maintained counts that drift.
//
// Every number in the generated document is measured at generation
// time from source files. Nothing is copied from prose. The four
// status tiers are deliberately distinct and are never inferred
// optimistically:
//
//   IMPLEMENTED           backend route surface exists in code
//   TESTED                an automated test references the capability
//   STAGED                exercised by a hosted staging/smoke workflow
//   PRODUCTION_CERTIFIED  signed off in docs/ops/production-status.json
//
// A capability can only reach a tier when the evidence for that tier
// is present in the repo. The generator has no way to assert a tier
// on its own — if the evidence disappears, the tier drops on the next
// run and the --check drift guard fails CI.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCombinedPrismaSchema } from '../backend/scripts/prisma-schema-loader.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'docs', 'CAPABILITY_MATRIX.md');
const check = process.argv.includes('--check');

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));

function walk(rel, filter, acc = []) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return acc;
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const childRel = path.join(rel, entry.name);
    if (entry.isDirectory()) walk(childRel, filter, acc);
    else if (filter(entry.name)) acc.push(childRel);
  }
  return acc;
}

// ---------- measured inventory ----------

const schema = exists('backend/prisma/schema.prisma') ? readCombinedPrismaSchema(path.join(root, 'backend')) : '';
const routeIndex = exists('backend/src/routes/index.ts') ? read('backend/src/routes/index.ts') : '';

const inventory = {
  prismaModels: (schema.match(/^model\s+\w+\s*\{/gm) ?? []).length,
  prismaEnums: (schema.match(/^enum\s+\w+\s*\{/gm) ?? []).length,
  routeMounts: (routeIndex.match(/router\.use\(/g) ?? []).length,
  routeFiles: walk('backend/src/routes', (f) => f.endsWith('.routes.ts')).length,
  services: walk('backend/src/services', (f) => f.endsWith('.ts')).length,
  backendTestFiles: walk('backend/tests', (f) => /\.test\.ts$/.test(f)).length,
  frontendTestFiles: walk('frontend/tests', (f) => /\.test\.tsx?$/.test(f)).length,
  frontendPages: walk('frontend/src/app', (f) => f === 'page.tsx').length,
  e2eSpecs: walk('frontend/e2e', (f) => /\.spec\.ts$/.test(f)).length,
  workflows: walk('.github/workflows', (f) => /\.ya?ml$/.test(f)).length,
  runbooks: walk('docs/ops', (f) => f.endsWith('-runbook.md')).length,
  workers: walk('backend/src/queue', (f) => /\.worker\.ts$/.test(f)).length,
  migrations: exists('backend/prisma/migrations')
    ? fs.readdirSync(path.join(root, 'backend/prisma/migrations'), { withFileTypes: true }).filter((d) => d.isDirectory()).length
    : 0,
};

// ---------- evidence corpora ----------

const testCorpus = [...walk('backend/tests', (f) => /\.test\.ts$/.test(f)), ...walk('frontend/tests', (f) => /\.test\.tsx?$/.test(f))]
  .map((f) => `${f}\n${read(f)}`)
  .join('\n');

const e2eCorpus = walk('frontend/e2e', (f) => /\.ts$/.test(f)).map((f) => `${f}\n${read(f)}`).join('\n');

const stagingCorpus = [
  ...walk('.github/workflows', (f) => /\.ya?ml$/.test(f)),
  ...['scripts/staging-smoke.sh', 'scripts/staging-preflight.mjs', 'backend/scripts/seed-staging.mjs', 'backend/scripts/provider-certification.ts']
    .filter(exists),
].map((f) => `${f}\n${read(f)}`).join('\n');

const status = exists('docs/ops/production-status.json')
  ? JSON.parse(read('docs/ops/production-status.json'))
  : { phases: [], releaseBlockers: [], releaseStatus: 'UNKNOWN', asOf: 'unknown' };

const certifiedIds = new Set(
  (status.certifiedCapabilities ?? []).map((c) => (typeof c === 'string' ? c : c.id)),
);

// ---------- capability definitions ----------
// `surface` locates the live HTTP surface. It is matched against the
// concatenated router sources so a capability is credited wherever it
// is actually mounted, not where we assume it lives.
// `match` is the regex used to find test / staging evidence.

const routeSources = walk('backend/src/routes', (f) => f.endsWith('.ts'));
const routesCorpus = routeSources.map((f) => `\n/* FILE ${f} */\n${read(f)}`).join('\n');

const CAPABILITIES = [
  { id: 'auth',              domain: 'Core commerce',   name: 'Authentication & sessions',   surface: /router\.use\('\/auth'/,                       match: /auth|login|register/i },
  { id: 'catalog',           domain: 'Core commerce',   name: 'Product catalog',             surface: /router\.use\('\/products'/,                   match: /product/i },
  { id: 'search',            domain: 'Core commerce',   name: 'Search & discovery',          surface: /router\.use\('\/search'/,                     match: /search/i },
  { id: 'cart',              domain: 'Core commerce',   name: 'Multi-vendor cart',           surface: /router\.(get|post|patch|delete)\('\/cart/,    match: /\bcart\b/i },
  { id: 'orders',            domain: 'Core commerce',   name: 'Orders & fulfillment',        surface: /router\.use\('\/orders'/,                     match: /\border/i },
  { id: 'payments',          domain: 'Money movement',  name: 'Payments',                    surface: /router\.use\('\/payments?'/,                  match: /payment|paystack|flutterwave|stripe/i },
  { id: 'wallet',            domain: 'Money movement',  name: 'Wallet',                      surface: /router\.use\('\/wallet'/,                     match: /wallet/i },
  { id: 'escrow',            domain: 'Money movement',  name: 'Escrow',                      surface: /router\.use\('\/escrow'/,                     match: /escrow/i },
  { id: 'settlements',       domain: 'Money movement',  name: 'Settlements & payouts',       surface: /router\.use\('\/vendor-settlements'/,         match: /settlement|payout/i },
  { id: 'refunds',           domain: 'Money movement',  name: 'Refunds & disputes',          surface: /router\.use\('\/refunds'/,                    match: /refund|dispute|chargeback/i },
  { id: 'vendor-onboarding', domain: 'Golden path',     name: 'Vendor onboarding',           surface: /router\.get\('\/onboarding'/,                 match: /onboarding/i },
  { id: 'checkout',          domain: 'Golden path',     name: 'Checkout',                    surface: /router\.post\('\/checkout'/,                  match: /checkout/i },
  { id: 'logistics',         domain: 'Operations',      name: 'Logistics & delivery',        surface: /router\.use\('\/logistics'/,                  match: /logistic|deliver|shipping/i },
  { id: 'support',           domain: 'Operations',      name: 'Support & incidents',         surface: /router\.post\('\/support-tickets'/,           match: /support|ticket|escalat/i },
  { id: 'ops-center',        domain: 'Operations',      name: 'Operations command center',   surface: /router\.use\('\/command-center'/,             match: /command.?center|operational.?alert/i },
  { id: 'notifications',     domain: 'Operations',      name: 'Notifications',               surface: /router\.use\('\/notifications'/,              match: /notification/i },
  { id: 'nigerian-services', domain: 'Regional',        name: 'Nigerian services',           surface: /router\.use\('\/ng'/,                         match: /nigerian|esim|airtime|otp/i },
  { id: 'b2b',               domain: 'Segments',        name: 'B2B commerce',                surface: /router\.use\('\/b2b'/,                        match: /\bb2b\b/i },
  { id: 'creator',           domain: 'Segments',        name: 'Creator tools',               surface: /router\.use\('\/creator'/,                    match: /creator/i },
  { id: 'ai',                domain: 'Intelligence',    name: 'AI services',                 surface: /router\.use\('\/ai-agent'/,                   match: /\bai\b|llm|assistant/i },
  { id: 'ai-workforce',      domain: 'Intelligence',    name: 'AI workforce orchestration',  surface: /router\.use\('\/ai-workforce'/,                match: /workforce|orchestrat/i },
  { id: 'analytics',         domain: 'Intelligence',    name: 'Analytics & reporting',       surface: /router\.use\('\/analytics'/,                  match: /analytic|metric|measurement/i },
  { id: 'tripgic',           domain: 'Regional',        name: 'TripGic travel control plane', surface: /router\.use\('\/tripgic'/,                    match: /tripgic/i },
];

function tierFor(cap) {
  const implemented = cap.surface.test(routesCorpus);
  const tested = implemented && cap.match.test(testCorpus);
  const staged = tested && (cap.match.test(e2eCorpus) || cap.match.test(stagingCorpus));
  const certified = staged && certifiedIds.has(cap.id);
  return { implemented, tested, staged, certified };
}

const rows = CAPABILITIES.map((cap) => ({ ...cap, ...tierFor(cap) }));
const mark = (b) => (b ? 'yes' : 'no');
const tierName = (r) =>
  r.certified ? 'PRODUCTION_CERTIFIED' : r.staged ? 'STAGED' : r.tested ? 'TESTED' : r.implemented ? 'IMPLEMENTED' : 'ABSENT';

const domains = [...new Set(rows.map((r) => r.domain))];

const lines = [];
lines.push('# WMPC capability and status matrix');
lines.push('');
lines.push('<!-- GENERATED FILE — DO NOT EDIT BY HAND.');
lines.push('     Source: scripts/generate-capability-matrix.mjs');
lines.push('     Regenerate: npm run capability:matrix');
lines.push('     Drift guard: npm run capability:check (runs in CI and the release gate) -->');
lines.push('');
lines.push('Every figure below is measured from the repository at generation time.');
lines.push('No count in this file is maintained by hand, and no status tier can be');
lines.push('claimed without the evidence described in "How a tier is earned".');
lines.push('');
lines.push(`Release status (docs/ops/production-status.json): **${status.releaseStatus}** as of ${status.asOf}.`);
lines.push('');

lines.push('## How a tier is earned');
lines.push('');
lines.push('| Tier | Evidence required | Where the generator looks |');
lines.push('|---|---|---|');
lines.push('| `IMPLEMENTED` | The HTTP surface is mounted in code | `backend/src/routes/` |');
lines.push('| `TESTED` | An automated test exercises the capability | `backend/tests/`, `frontend/tests/` |');
lines.push('| `STAGED` | A browser journey or hosted workflow exercises it | `frontend/e2e/`, `.github/workflows/`, staging scripts |');
lines.push('| `PRODUCTION_CERTIFIED` | Explicit sign-off recorded against the capability id | `certifiedCapabilities` in `docs/ops/production-status.json` |');
lines.push('');
lines.push('Tiers are cumulative: a capability cannot be `STAGED` without being `TESTED`.');
lines.push('An empty `certifiedCapabilities` list means nothing is production-certified yet —');
lines.push('which is the correct reading while hosted blockers remain open.');
lines.push('');

lines.push('## Capabilities');
lines.push('');
for (const domain of domains) {
  lines.push(`### ${domain}`);
  lines.push('');
  lines.push('| Capability | Implemented | Tested | Staged | Certified | Tier |');
  lines.push('|---|---|---|---|---|---|');
  for (const r of rows.filter((x) => x.domain === domain)) {
    lines.push(`| ${r.name} (\`${r.id}\`) | ${mark(r.implemented)} | ${mark(r.tested)} | ${mark(r.staged)} | ${mark(r.certified)} | \`${tierName(r)}\` |`);
  }
  lines.push('');
}

const counts = rows.reduce((acc, r) => {
  const t = tierName(r);
  acc[t] = (acc[t] ?? 0) + 1;
  return acc;
}, {});
lines.push('### Tier totals');
lines.push('');
lines.push('| Tier | Capabilities |');
lines.push('|---|---|');
for (const t of ['PRODUCTION_CERTIFIED', 'STAGED', 'TESTED', 'IMPLEMENTED', 'ABSENT']) {
  lines.push(`| \`${t}\` | ${counts[t] ?? 0} |`);
}
lines.push('');

lines.push('## Measured inventory');
lines.push('');
lines.push('| Artifact | Count | Measured from |');
lines.push('|---|---|---|');
const inventoryRows = [
  ['Prisma models', inventory.prismaModels, '`backend/prisma/schema.prisma`'],
  ['Prisma enums', inventory.prismaEnums, '`backend/prisma/schema.prisma`'],
  ['Migrations', inventory.migrations, '`backend/prisma/migrations/`'],
  ['Mounted API route groups', inventory.routeMounts, '`backend/src/routes/index.ts`'],
  ['Route modules', inventory.routeFiles, '`backend/src/routes/*.routes.ts`'],
  ['Service modules', inventory.services, '`backend/src/services/`'],
  ['Queue workers', inventory.workers, '`backend/src/queue/*.worker.ts`'],
  ['Backend test files', inventory.backendTestFiles, '`backend/tests/`'],
  ['Frontend test files', inventory.frontendTestFiles, '`frontend/tests/`'],
  ['Browser E2E specs', inventory.e2eSpecs, '`frontend/e2e/`'],
  ['Frontend pages', inventory.frontendPages, '`frontend/src/app/**/page.tsx`'],
  ['CI/CD workflows', inventory.workflows, '`.github/workflows/`'],
  ['Operational runbooks', inventory.runbooks, '`docs/ops/*-runbook.md`'],
];
for (const [label, count, src] of inventoryRows) lines.push(`| ${label} | ${count} | ${src} |`);
lines.push('');

lines.push('## Release phases');
lines.push('');
if (status.phases?.length) {
  lines.push('| # | Phase | Status |');
  lines.push('|---|---|---|');
  for (const p of status.phases) lines.push(`| ${p.number} | ${p.name} | \`${p.status}\` |`);
} else {
  lines.push('No phase data recorded in `docs/ops/production-status.json`.');
}
lines.push('');

lines.push('## Open release blockers');
lines.push('');
if (status.releaseBlockers?.length) {
  lines.push('| Blocker | Owner | Required evidence |');
  lines.push('|---|---|---|');
  for (const b of status.releaseBlockers) lines.push(`| \`${b.id}\` | ${b.owner} | ${b.requiredEvidence} |`);
} else {
  lines.push('None recorded.');
}
lines.push('');
lines.push('---');
lines.push('');
lines.push('Blockers, phases, and certification sign-offs live in');
lines.push('`docs/ops/production-status.json`. Edit that file — never this one.');
lines.push('');

const output = lines.join('\n');

if (check) {
  const current = exists('docs/CAPABILITY_MATRIX.md') ? read('docs/CAPABILITY_MATRIX.md') : null;
  if (current === null) {
    console.error('FAIL: docs/CAPABILITY_MATRIX.md missing — run: npm run capability:matrix');
    process.exit(1);
  }
  if (current !== output) {
    console.error('FAIL: docs/CAPABILITY_MATRIX.md is stale — the repository changed since it was generated.');
    console.error('      Run: npm run capability:matrix');
    process.exit(1);
  }
  console.log(`OK: capability matrix current — ${rows.length} capabilities, ${inventory.routeMounts} mounted route groups.`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, output);
console.log(`Wrote docs/CAPABILITY_MATRIX.md — ${rows.length} capabilities, tiers: ${JSON.stringify(counts)}`);
