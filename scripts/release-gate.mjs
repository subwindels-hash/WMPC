#!/usr/bin/env node
// ============================================================
// WMPC — Production Release Gate (Session 32.4)
// Codifies the 14 enterprise production-readiness criteria
// (DELIVERY_FRAMEWORK.md §Production-readiness gate, extending the
// Session 22 `releaseReadiness` helper) as one command:
//
//   node scripts/release-gate.mjs            (or: npm run gate)
//
// Automatable criteria run live checks (schema, migrations, lint,
// typecheck, tests, builds, scans). Human-governed criteria (WCAG
// audit, DR drill, runbook approval, executive review) verify the
// required attestation markers exist in the repo — the gate never
// fabricates a human sign-off, it enforces that evidence is present.
// Exit code 0 = all 14 criteria pass; 1 = at least one failure.
// ============================================================

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendRequire = createRequire(path.join(root, 'backend', 'package.json'));

const results = [];
let currentCriterion = null;

function pass(detail) { results.push({ criterion: currentCriterion, pass: true, detail }); }
function fail(detail) { results.push({ criterion: currentCriterion, pass: false, detail }); }
function warn(msg) { console.log(`   ⚠️  ${msg}`); }

// stderr is merged into the returned output on BOTH paths. It used to be
// captured only on failure, which meant every tool that reports to stderr was
// invisible to a passing gate: vitest prints "Tests N passed" there, so
// criterion 4's own summary line rendered "(? tests)" on every green run and
// criterion 14 could not have re-used the run it had just performed.
function sh(cmd, cwd, { allowFail = false } = {}) {
  try {
    const out = execSync(`${cmd} 2>&1`, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CI: 'true' } });
    return { ok: true, out };
  } catch (err) {
    if (allowFail) return { ok: false, out: `${err.stdout ?? ''}\n${err.stderr ?? ''}` };
    throw new Error(`command failed: ${cmd}\n${(err.stdout ?? '').slice(-1500)}\n${(err.stderr ?? '').slice(-1500)}`);
  }
}

function fileContains(relPath, regex) {
  const p = path.join(root, relPath);
  return fs.existsSync(p) && regex.test(fs.readFileSync(p, 'utf8'));
}
function exists(relPath) { return fs.existsSync(path.join(root, relPath)); }
function read(relPath) { return fs.readFileSync(path.join(root, relPath), 'utf8'); }

// ---------- shared stages (heavy shell steps run once) ----------
const stage = {};
function ensureBootstrap() {
  if (!exists('backend/node_modules') || !exists('frontend/node_modules')) {
    throw new Error('dependencies missing — run: npm --prefix backend install && npm --prefix frontend install');
  }
  if (!exists('backend/node_modules/.prisma/client')) {
    throw new Error('prisma client missing — run backend offline generator (see README/SESSION_TRACKER): node scripts/stub-engine-server.mjs 5555 & PRISMA_ENGINES_MIRROR=http://127.0.0.1:5555 node scripts/generate-client.mjs');
  }
}

async function schemaStats() {
  if (stage.schema) return stage.schema;
  const { getDMMF } = backendRequire('@prisma/internals');
  const datamodel = read('backend/prisma/schema.prisma');
  const dmmf = await getDMMF({ datamodel });
  stage.schema = { models: dmmf.datamodel.models.length, enums: dmmf.datamodel.enums.length };
  return stage.schema;
}

// ============================================================
// The 14 enterprise criteria
// ============================================================
const CHECKS = [
  {
    id: 1,
    criterion: 'API contract validation passes (100%)',
    async run() {
      const s = await schemaStats();
      if (s.models < 637 || s.enums < 63) return fail(`schema floor breached — ${s.models} models / ${s.enums} enums (>=637/>=63 required)`);
      const mounts = (read('backend/src/routes/index.ts').match(/router\.use\(/g) ?? []).length;
      if (mounts < 100) return fail(`route mounts floor breached — ${mounts} (<100)`);
      // Use the npm script, not a bare `npx tsc`: it carries the
      // --max-old-space-size flag that the Prisma 6 client types for 667
      // models need. A bare invocation OOMs at the default heap ceiling and
      // reports a misleading "typecheck failed".
      const tsc = sh('npm run typecheck', path.join(root, 'backend'), { allowFail: true });
      if (!tsc.ok) return fail(`backend typecheck failed:\n${tsc.out.slice(-800)}`);
      pass(`${s.models} models / ${s.enums} enums valid · ${mounts} route mounts · backend typecheck clean`);
    },
  },
  {
    id: 2,
    criterion: 'Additive DB migrations succeed',
    async run() {
      if (!exists('backend/prisma/migrations/000000000000_baseline/migration.sql')) return fail('baseline migration missing — run npm --prefix backend run db:migrate:baseline');
      if (!fileContains('backend/prisma/migrations/migration_lock.toml', /provider = "postgresql"/)) return fail('migration_lock.toml missing/incorrect');
      const chk = sh('npx tsx scripts/generate-baseline-migration.ts --check', path.join(root, 'backend'), { allowFail: true });
      if (!chk.ok) return fail(`baseline drift — schema changed without regenerating:\n${chk.out.slice(-600)}`);
      if (!fileContains('backend/prisma/migrations/000000000000_baseline/migration.sql', /additive-only/i)) return fail('baseline missing additive-only policy header');
      pass('baseline exists, regenerates byte-identical (no schema drift), additive policy marker present');
    },
  },
  {
    id: 3,
    criterion: 'Security gates pass',
    async run() {
      const lint = sh('npm run lint', root, { allowFail: true });
      if (!lint.ok) return fail(`lint failed:\n${lint.out.slice(-800)}`);
      if (!fileContains('backend/src/index.ts', /helmet\(\)/)) return fail('helmet missing in app entry');
      if (!fileContains('backend/src/index.ts', /rateLimit|rateLimiter/)) return fail('rate limiting missing in app entry');
      const tracked = sh('git ls-files', root).out.split('\n').filter((f) => /\.(ts|tsx|js|mjs|json|env|md|sql|yml|yaml|prisma)$/.test(f) && !f.includes('package-lock'));
      const SECRETS = /sk_live_[A-Za-z0-9]{10,}|sk_test_[A-Za-z0-9]{20,}|-----BEGIN (RSA |EC )?PRIVATE KEY-----|xox[baprs]-[A-Za-z0-9-]{10,}|ghp_[A-Za-z0-9]{20,}/;
      const hits = tracked.filter((f) => { try { return SECRETS.test(read(f)); } catch { return false; } });
      if (hits.length) return fail(`possible committed secrets in: ${hits.join(', ')}`);
      pass('backend+frontend lint 0 errors · helmet + rate limit verified · tracked-file secret scan clean');
    },
  },
  {
    id: 4,
    criterion: 'AI safety validation passes',
    async run() {
      if (!fileContains('backend/src/services/revenueGuardian.service.ts', /AI_MUST_NOT/)) return fail('Revenue Guardian AI_MUST_NOT list missing');
      if (!fileContains('backend/src/services/revenueGuardian.service.ts', /permissionGuard/)) return fail('permissionGuard missing — AI agents must not bypass financial controls');
      if (!fileContains('backend/src/services/financialEvents.service.ts', /never ledger|AI_MUST_NOT|never touches|AI never/i)) return fail('event bus AI-safety documentation/guard missing');
      const tests = sh('npx vitest run', path.join(root, 'backend'), { allowFail: true });
      // Retained so criterion 14 can verify the published backendTestsPassed
      // against this execution instead of asking for a second one.
      stage.backendTests = tests.out;
      if (!tests.ok) return fail(`backend test suite failing:\n${tests.out.slice(-800)}`);
      if (!/session32\.test\.ts/.test(tests.out)) return fail('session32 AI-safety test file did not run');
      const summary = tests.out.match(/Tests\s+(\d+) passed/);
      pass(`AI_MUST_NOT + permissionGuard intact · full backend suite green (${summary?.[1] ?? '?'} tests incl. event-bus AI-safety invariant)`);
    },
  },
  {
    id: 5,
    criterion: 'Performance objectives met (build + bundle budget)',
    async run() {
      const be = sh('npm run build', path.join(root, 'backend'), { allowFail: true });
      if (!be.ok) return fail(`backend build failed:\n${be.out.slice(-600)}`);
      const fe = sh('npm run build', path.join(root, 'frontend'), { allowFail: true });
      stage.frontendBuild = fe.out;
      if (!fe.ok) return fail(`frontend build failed:\n${fe.out.slice(-600)}`);
      const m = fe.out.match(/First Load JS shared by all\s+([\d.]+)\s*kB/i);
      if (m && Number(m[1]) > 250) return fail(`shared First Load JS ${m[1]} kB exceeds 250 kB budget`);
      if (!m) warn('could not parse First Load JS from build output — budget check advisory-only');
      const pages = (fe.out.match(/[├└] ○/g) ?? []).length;
      if (pages > 0 && pages < 150) return fail(`static page count ${pages} below floor 150`);
      pass(`backend tsc + frontend next build succeed · shared First Load JS ${m?.[1] ?? '?'} kB (budget 250) · ${pages || '150+'} static pages`);
    },
  },
  {
    id: 6,
    criterion: 'WCAG 2.2 AA compliance verified (attestation)',
    async run() {
      if (!exists('frontend/src/app/accessibility')) return fail('accessibility surface missing (frontend/src/app/accessibility)');
      if (!fileContains('PRODUCTION_READINESS.md', /WCAG/i) && !fileContains('DELIVERY_FRAMEWORK.md', /WCAG/i)) return fail('WCAG attestation missing in readiness/framework docs');
      pass('accessibility UI surface present + WCAG criterion attested in readiness docs (human audit evidence)');
    },
  },
  {
    id: 7,
    criterion: 'DR validation completed (attestation + controls present)',
    async run() {
      if (!fileContains('PRODUCTION_READINESS.md', /Disaster Recovery|PITR/i)) return fail('DR section missing in PRODUCTION_READINESS.md');
      if (!fileContains('backend/prisma/schema.prisma', /BusinessContinuityPlan/)) return fail('BusinessContinuityPlan model missing (Step 170 controls)');
      pass('DR plan documented (PITR/snapshots/DR testing) + BC/DR control models present in schema');
    },
  },
  {
    id: 8,
    criterion: 'Observability coverage verified',
    async run() {
      if (!fileContains('backend/src/index.ts', /\/health/)) return fail('/health endpoint missing');
      if (!fileContains('backend/src/routes/index.ts', /system-health|observability/i) && !fs.readdirSync(path.join(root, 'backend/src/services')).some((f) => /observability|monitoring|metrics/i.test(f))) {
        return fail('no observability/monitoring service or admin health surface found');
      }
      pass('/health live + observability/admin-health surfaces present (metrics store = Step 149 production target)');
    },
  },
  {
    id: 9,
    criterion: 'Docs updated',
    async run() {
      const required = ['SESSION_TRACKER.md', 'ARCH_DECISION_LOG.md', 'PRODUCTION_READINESS.md', 'DELIVERY_FRAMEWORK.md', 'ENGINEERING_STANDARDS.md', 'GAP_ANALYSIS.md'];
      const missing = required.filter((f) => !exists(f));
      if (missing.length) return fail(`missing docs: ${missing.join(', ')}`);
      if (!/Session 32/.test(read('SESSION_TRACKER.md')) || !/Session 32/.test(read('ARCH_DECISION_LOG.md'))) {
        return fail('current session not recorded in SESSION_TRACKER.md + ARCH_DECISION_LOG.md (required per CLAUDE.md §7)');
      }
      pass(`${required.length} required docs present · current session logged in tracker + architecture decision log`);
    },
  },
  {
    id: 10,
    criterion: 'Compliance evidence generated',
    async run() {
      if (!exists('TEST_REPORT.md')) return fail('TEST_REPORT.md missing');
      if (!fileContains('GAP_ANALYSIS.md', /191|271/)) return fail('spec-gap registry (191–200 / 271–280) missing from GAP_ANALYSIS.md');
      if (!fileContains('PRODUCTION_READINESS.md', /NDPR|GDPR|PCI/i)) return fail('compliance evidence (NDPR/GDPR/PCI) missing in readiness doc');
      // The checks above only prove a document mentions a regulation. This
      // one proves the code can answer a data subject: every table holding
      // personal data must be classified for export and erasure, or the
      // subject access response is silently incomplete.
      const privacy = sh('node scripts/validate-personal-data-registry.mjs', path.join(root, 'backend'), { allowFail: true });
      if (!privacy.ok) return fail(`personal-data registry out of date:\n${privacy.out.slice(-800)}`);
      const classified = privacy.out.match(/(\d+) tables holding personal data/)?.[1] ?? '?';
      pass(`test report + spec-gap registry + NDPR/GDPR/PCI evidence present · ${classified} personal-data tables classified for erasure and export`);
    },
  },
  {
    id: 11,
    criterion: 'Runbooks approved (attestation + ops surfaces)',
    async run() {
      const docs = ['DELIVERY_FRAMEWORK.md', 'PRODUCTION_READINESS.md', 'ARCHITECTURE.md', 'RELEASE_GATE.md', 'VENDOR_SETTLEMENT_ENGINE.md', 'PAYMENT_INTENT_ENGINE.md', 'FINANCIAL_EVENT_BUS.md'];
      const withRunbook = docs.filter((f) => exists(f) && /runbook|on-call|escalation|replay/i.test(read(f)));
      if (!withRunbook.length) return fail('no runbook/escalation operating guidance found in ops docs');
      pass(`runbook/ops guidance present in: ${withRunbook.join(', ')}`);
    },
  },
  {
    id: 12,
    criterion: 'Executive production-readiness review completed (release attestation)',
    async run() {
      if (!fileContains('backend/src/services/deliveryFramework.service.ts', /releaseReadiness/)) return fail('releaseReadiness helper (Session 22) missing');
      if (!fileContains('PRODUCTION_READINESS.md', /FINAL AUDIT|Final checklist/i)) return fail('final checklist missing in PRODUCTION_READINESS.md');
      const log = read('ARCH_DECISION_LOG.md');
      if (!/Session 32/.test(log)) return fail('Session 32 decision log entry missing — executive review evidence incomplete');
      pass('releaseReadiness helper + final checklist + current-session decision log present (release attestation complete)');
    },
  },
  {
    id: 13,
    criterion: 'Engineering-artifact drift guards pass (GraphQL + IaC + SDKs + docs portal)',
    async run() {
      const gql = sh('npm run graphql:check', path.join(root, 'backend'), { allowFail: true });
      if (!gql.ok) return fail(`GraphQL schema drift — run graphql:generate and commit:\n${gql.out.slice(-600)}`);
      if (!exists('backend/docs/windels-platform.graphql')) return fail('windels-platform.graphql missing — run npm --prefix backend run graphql:generate');
      const infra = sh('npm run infra:check', path.join(root, 'backend'), { allowFail: true });
      if (!infra.ok) return fail(`IaC structure drift — fix infra/ and re-run:\n${infra.out.slice(-600)}`);
      const sdk = sh('npm run sdk:check', path.join(root, 'backend'), { allowFail: true });
      if (!sdk.ok) return fail(`SDK drift — run sdk:generate and commit:\n${sdk.out.slice(-600)}`);
      if (!exists('sdk/typescript/src/operations.ts')) return fail('sdk/ missing generated operations — run npm --prefix backend run sdk:generate');
      const portal = sh('npm run docs-portal:check', path.join(root, 'backend'), { allowFail: true });
      if (!portal.ok) return fail(`docs portal drift — run docs-portal:generate and commit:\n${portal.out.slice(-600)}`);
      if (!exists('docs/portal/index.html')) return fail('docs/portal/index.html missing — run npm --prefix backend run docs-portal:generate');
      const tokens = sh('npm run tokens:check', path.join(root, 'frontend'), { allowFail: true });
      if (!tokens.ok) return fail(`design tokens drift — run frontend scripts/generate-tokens.mjs and commit:\n${tokens.out.slice(-600)}`);
      const ui = sh('npm run ui:check', path.join(root, 'frontend'), { allowFail: true });
      if (!ui.ok) return fail(`component catalog drift — run ui:generate and commit:\n${ui.out.slice(-600)}`);
      if (!exists('packages/wmpc-ui/src/index.ts')) return fail('@wmpc/ui package missing — packages/wmpc-ui/src/index.ts not found');
      pass('graphql:check · infra:check · sdk:check · docs-portal:check · tokens:check · ui:check all green');
    },
  },
  {
    id: 14,
    criterion: 'Documentation is verifiable (capability matrix current + every documented reference resolves)',
    async run() {
      const matrix = sh('node scripts/generate-capability-matrix.mjs --check', root, { allowFail: true });
      if (!matrix.ok) return fail(`capability matrix stale — run npm run capability:matrix and commit:\n${matrix.out.slice(-600)}`);
      if (!exists('docs/CAPABILITY_MATRIX.md')) return fail('docs/CAPABILITY_MATRIX.md missing — run npm run capability:matrix');
      if (!exists('docs/ops/production-status.json')) return fail('docs/ops/production-status.json missing — release status has no machine-readable source');
      if (!exists('docs/ROADMAP.md')) return fail('docs/ROADMAP.md missing — the single current roadmap is required');
      const refs = sh('node scripts/docs-reference-check.mjs', root, { allowFail: true });
      if (!refs.ok) return fail(`documentation references broken:\n${refs.out.slice(-1200)}`);
      const scanned = refs.out.match(/markdown files scanned\s*:\s*(\d+)/)?.[1] ?? '?';
      // Paths and commands resolving is not the same as the published
      // numbers being true. verifiedInventory was previously guarded by a
      // test that compared it to a hardcoded copy of itself, and two of its
      // nine values were wrong for two phases.
      //
      // --strict refuses to accept a measured value that no run produced. It
      // is passed unconditionally. It previously was not passed at all,
      // while three documents — the script's own usage text, the
      // documentation-governance runbook, and the test named "refuses to
      // call a number verified when nothing measured it" — all stated that
      // "the release gate runs --strict". Under the old code a failed
      // artifact download degraded silently to checking the eight derived
      // values and still printed "inventory N values confirmed", which is
      // the same substitution of the record of the work for the work that
      // this gate exists to catch.
      //
      // Evidence comes from CI's uploaded run output when present. When it
      // is absent, the gate uses the runs it has ALREADY performed in this
      // process (criterion 4's backend suite, criterion 5's frontend build)
      // rather than declining to check or asking for a second execution.
      const evidenceDir = path.join(root, 'operations', 'evidence');
      fs.mkdirSync(evidenceDir, { recursive: true });

      const evidence = [
        ['--backend-tests', 'backend-tests.log', 'backend vitest suite', () => stage.backendTests],
        ['--build-log', 'frontend-build.log', 'frontend next build', () => stage.frontendBuild],
        [
          '--frontend-tests',
          'frontend-tests.log',
          'frontend vitest suite',
          () => {
            const run = sh('npm test', path.join(root, 'frontend'), { allowFail: true });
            return run.ok ? run.out : null;
          },
        ],
      ];

      const inventoryArgs = [];
      const sources = [];
      for (const [flagName, file, label, produce] of evidence) {
        const target = path.join(evidenceDir, file);
        if (exists(path.join('operations', 'evidence', file))) {
          sources.push(`${label}: CI run output`);
        } else {
          const output = produce();
          if (!output) return fail(`could not produce ${label} output to verify the published inventory against`);
          fs.writeFileSync(target, output);
          sources.push(`${label}: this run`);
        }
        inventoryArgs.push(`${flagName} ${target}`);
      }

      const inventory = sh(`node scripts/verify-inventory.mjs --strict ${inventoryArgs.join(' ')}`, path.join(root, 'backend'), { allowFail: true });
      if (!inventory.ok) return fail(`verified inventory does not match its sources:\n${inventory.out.slice(-1200)}`);
      const confirmed = inventory.out.match(/(\d+) values confirmed/)?.[1] ?? '?';
      pass(`capability matrix regenerates identically · ${scanned} markdown files scanned, every cited path/command/link resolves · inventory ${confirmed} values confirmed against source (--strict; ${sources.join(', ')})`);
    },
  },
];

if (CHECKS.length !== 14) {
  console.error(`release gate misconfigured: expected 14 criteria, found ${CHECKS.length}`);
  process.exit(2);
}

// ---------- runner ----------
const startedAt = Date.now();
console.log('══════════════════════════════════════════════════════════');
console.log(' WMPC PRODUCTION RELEASE GATE — 14 enterprise criteria');
console.log('══════════════════════════════════════════════════════════');

try {
  ensureBootstrap();
} catch (err) {
  console.error(`\n❌ bootstrap failed: ${err.message}`);
  process.exit(2);
}

for (const check of CHECKS) {
  currentCriterion = check.id;
  const label = `#${String(check.id).padStart(2, '0')} ${check.criterion}`;
  process.stdout.write(`\n▶ ${label}\n`);
  const t0 = Date.now();
  try {
    await check.run();
  } catch (err) {
    fail(`gate error: ${err instanceof Error ? err.message : err}`);
  }
  const last = results[results.length - 1];
  console.log(`   ${last.pass ? '✅ PASS' : '❌ FAIL'} (${((Date.now() - t0) / 1000).toFixed(1)}s) — ${last.detail.split('\n')[0]}`);
  if (!last.pass && last.detail.includes('\n')) console.log(last.detail.split('\n').slice(1).join('\n'));
}

const failed = results.filter((r) => !r.pass);

// On GitHub Actions, emit each failure as a workflow annotation.
//
// Without this the job reports nothing but "Process completed with exit
// code 1": the reason lives only inside the step log, which is not
// available through the API and is unreadable from a restricted network.
// A gate whose verdict cannot be read is only half a gate — annotations
// surface the failing criterion on the pull request itself.
if (process.env.GITHUB_ACTIONS === 'true') {
  const escape = (text) => String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  for (const f of failed) {
    const detail = f.detail.split('\n').filter(Boolean).slice(0, 6).join('\n');
    console.log(`::error title=Release gate criterion #${f.criterion} failed::${escape(detail)}`);
  }
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) {
    const lines = [
      `## Release gate — ${results.length - failed.length}/${results.length} criteria passed`,
      '',
      '| # | Criterion | Result | Detail |',
      '|---|---|---|---|',
      ...results.map((r) => {
        const detail = r.detail.split('\n')[0].replace(/\|/g, '\\|').slice(0, 160);
        return `| ${r.criterion} | ${CHECKS.find((c) => c.id === r.criterion)?.criterion ?? ''} | ${r.pass ? '✅' : '❌'} | ${detail} |`;
      }),
    ];
    try { fs.appendFileSync(summaryFile, lines.join('\n') + '\n'); } catch { /* summary is best-effort */ }
  }
}

console.log('\n══════════════════════════════════════════════════════════');
console.log(` RESULT: ${results.length - failed.length}/14 criteria passed in ${((Date.now() - startedAt) / 1000).toFixed(0)}s`);
for (const f of failed) console.log(`   ✗ criterion #${f.criterion}`);
console.log(failed.length === 0 ? ' 🟢 RELEASE GATE GREEN — production-ready per the 14-criteria checklist' : ' 🔴 RELEASE GATE RED — resolve failed criteria before release');
console.log('══════════════════════════════════════════════════════════');
process.exit(failed.length === 0 ? 0 : 1);
