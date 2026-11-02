#!/usr/bin/env node
/**
 * WMPC — Security posture gate.
 *
 * Unit tests prove that today's code behaves correctly. This gate proves that
 * tomorrow's code cannot quietly reintroduce a whole CLASS of defect: it
 * scans the entire backend source tree rather than the few modules a test
 * happens to import.
 *
 * Each rule below was written because the corresponding mistake was actually
 * found in this repository, not because it appears on a checklist.
 *
 * Usage: node scripts/validate-security.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = path.resolve(backendDir, '..');

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', 'coverage', '.git'].includes(entry.name)) continue;
      walk(full, files);
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      files.push(full);
    }
  }
  return files;
}

const sourceFiles = walk(path.join(backendDir, 'src'));
const read = (file) => fs.readFileSync(file, 'utf8');
const rel = (file) => path.relative(repoDir, file);

const failures = [];
const checks = [];

function check(name, fn) {
  const found = fn() ?? [];
  checks.push({ name, violations: found.length });
  for (const violation of found) failures.push(`${name}: ${violation}`);
}

// ---------------------------------------------------------------
// 1. Tenant GUCs must never be assembled as SQL text.
//
// The GUCs are what every RLS policy reads, so the statement that sets them
// is the isolation mechanism itself. Building it by interpolation once
// produced an unterminated literal from a value whose escaped form straddled
// the 128-character truncation boundary.
// ---------------------------------------------------------------
check('interpolated SET LOCAL statement', () =>
  sourceFiles
    .filter((file) => /SET LOCAL\s+("?app\.[a-z_]+"?)\s*=\s*['`].*\$\{/.test(read(file)))
    .map((file) => `${rel(file)} builds a GUC assignment from a template literal; use set_config($1, $2, true)`),
);

// ---------------------------------------------------------------
// 2. Raw SQL must not interpolate variables.
//
// Prisma's $queryRawUnsafe/$executeRawUnsafe accept bind parameters. A
// template literal containing ${...} in one of these calls is the only way
// this codebase can grow a SQL injection, so it is banned outright.
// ---------------------------------------------------------------
check('interpolated raw SQL', () => {
  const violations = [];
  for (const file of sourceFiles) {
    const source = read(file);
    const pattern = /\$(?:query|execute)RawUnsafe\s*[<(][\s\S]{0,40}?`([\s\S]*?)`/g;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      if (match[1].includes('${')) {
        const line = source.slice(0, match.index).split('\n').length;
        violations.push(`${rel(file)}:${line} interpolates a value into raw SQL; pass it as a bind parameter instead`);
      }
    }
  }
  return violations;
});

// ---------------------------------------------------------------
// 2b. Raw SQL must not be concatenated at the call site either.
//
// The rule above only ever looked for a template literal. Found while
// closing a legitimate identifier case: `$executeRawUnsafe('DELETE FROM ' +
// table, ...)` was never a template literal, so it passed a gate whose
// stated purpose is that interpolation "is the only way this codebase can
// grow a SQL injection". It was not the only way.
//
// Postgres cannot bind an identifier, so table and column names genuinely
// have to reach the statement as text. That is allowed only through a named
// builder (rule 2c below proves the builders validate), never inline.
// ---------------------------------------------------------------
const SQL_BUILDER_NAMES = ['buildSelectOwnedRowsSql', 'buildDeleteOwnedRowsSql', 'buildScrubColumnsSql'];

check('concatenated raw SQL', () => {
  const violations = [];
  for (const file of sourceFiles) {
    const source = read(file);
    const pattern = /\$(?:query|execute)RawUnsafe\s*(?:<[^>]*>)?\s*\(\s*([\s\S]*?)(?:,\s*\n|\n\s*\)|\))/g;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const firstArg = match[1].split('\n')[0].trim();
      if (!firstArg.includes('+')) continue;
      const line = source.slice(0, match.index).split('\n').length;
      violations.push(
        `${rel(file)}:${line} concatenates raw SQL at the call site; bind the value, or build the statement in a validated builder (${SQL_BUILDER_NAMES.join(', ')})`,
      );
    }
  }
  return violations;
});

// ---------------------------------------------------------------
// 2c. The SQL builders must validate every identifier they embed.
//
// The builders are the one sanctioned route for text into a statement, so
// the exemption is only worth what their validation is worth. Each must
// test against an anchored identifier pattern and throw on failure.
// ---------------------------------------------------------------
check('sql builders validate identifiers', () => {
  const violations = [];
  const builderFile = path.join(backendDir, 'src', 'services', 'dataSubjectRights.service.ts');
  if (!fs.existsSync(builderFile)) return ['backend/src/services/dataSubjectRights.service.ts is missing; the SQL builders it defines are referenced by the security gate'];
  const source = read(builderFile);
  if (!/const SAFE_IDENTIFIER = \/\^\[a-z_\]\[a-z0-9_\]\*\$\//.test(source)) {
    violations.push('backend/src/services/dataSubjectRights.service.ts no longer anchors SAFE_IDENTIFIER; an unanchored pattern would admit "users; DROP"');
  }
  if (!/if \(!SAFE_IDENTIFIER\.test\(name\)\) throw/.test(source)) {
    violations.push('backend/src/services/dataSubjectRights.service.ts ident() no longer throws on an invalid identifier');
  }
  for (const builder of SQL_BUILDER_NAMES) {
    const start = source.indexOf(`export function ${builder}`);
    if (start === -1) {
      violations.push(`${builder} is named in the security gate but no longer exists; the gate would be exempting nothing`);
      continue;
    }
    const body = source.slice(start, source.indexOf('\n}', start));
    // Everything concatenated into the statement must be a validated
    // identifier, a fragment already built from them, or a bind-parameter
    // ordinal. Anything else is a value reaching statement text.
    const ALLOWED_OPERAND = /^(?:ident\(|assignments\b|String\(|'[^']*'$)/;
    const operands = [...body.matchAll(/\+\s*([A-Za-z_'][^+;)\n]*)/g)].map((m) => m[1].trim());
    for (const operand of operands) {
      if (ALLOWED_OPERAND.test(operand)) continue;
      // `index + 2` inside a bind ordinal is arithmetic, not SQL text.
      if (/^\d+\b/.test(operand)) continue;
      violations.push(`${builder} concatenates ${operand} into statement text without ident(); only validated identifiers may reach SQL`);
    }
  }
  return violations;
});

// ---------------------------------------------------------------
// 3. Every JWT verification pins its algorithm.
//
// Without `algorithms`, the token gets to influence how it is checked.
// ---------------------------------------------------------------
check('unpinned jwt.verify', () => {
  const violations = [];
  for (const file of sourceFiles) {
    const source = read(file);
    const pattern = /jwt\.verify\s*\(([\s\S]*?)\)\s*as|jwt\.verify\s*\(([\s\S]*?)\);/g;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const call = match[1] ?? match[2] ?? '';
      if (!/algorithms\s*:/.test(call)) {
        const line = source.slice(0, match.index).split('\n').length;
        violations.push(`${rel(file)}:${line} calls jwt.verify without an algorithms allowlist`);
      }
    }
  }
  return violations;
});

// ---------------------------------------------------------------
// 4. Proxy trust is a hop count, declared before anything reads req.ip.
//
// `trust proxy = true` believes the left-most X-Forwarded-For entry, which
// the client controls, so rate limits can be bypassed one forged header at a
// time. With no trust at all, every request looks like the load balancer and
// all per-IP limits merge into a single global bucket.
// ---------------------------------------------------------------
check('proxy trust configuration', () => {
  const index = read(path.join(backendDir, 'src', 'index.ts'));
  const violations = [];
  if (/trust proxy'\s*,\s*(true|'true')/.test(index)) {
    violations.push('backend/src/index.ts trusts every proxy hop; use a hop count so a forged X-Forwarded-For cannot pick its own identity');
  }
  if (!index.includes("app.set('trust proxy'")) {
    violations.push('backend/src/index.ts never declares trust proxy; behind a load balancer all per-IP rate limits collapse into one bucket');
  }
  const trustAt = index.indexOf("app.set('trust proxy'");
  const limiterAt = index.indexOf('app.use(rateLimiter)');
  if (trustAt > -1 && limiterAt > -1 && trustAt > limiterAt) {
    violations.push('backend/src/index.ts declares trust proxy after the rate limiter, which has already read req.ip');
  }
  return violations;
});

// ---------------------------------------------------------------
// 5. The deployment targets must actually set the hop count.
//
// A config the platform validates but no environment supplies is a boot
// failure waiting for the next deploy.
// ---------------------------------------------------------------
check('deployment proxy configuration', () => {
  const targets = [
    'infra/terraform/aws/app.tf',
    'infra/helm/wmpc/values.yaml',
    'infra/helm/wmpc/templates/configmap.yaml',
    'backend/.env.example',
    '.env.example',
  ];
  return targets
    .filter((target) => {
      const full = path.join(repoDir, target);
      return fs.existsSync(full) && !read(full).includes('TRUST_PROXY_HOPS');
    })
    .map((target) => `${target} does not set TRUST_PROXY_HOPS`);
});

// ---------------------------------------------------------------
// 6. Baseline HTTP middleware is present.
// ---------------------------------------------------------------
check('baseline http hardening', () => {
  const index = read(path.join(backendDir, 'src', 'index.ts'));
  const violations = [];
  if (!index.includes('helmet(')) violations.push('backend/src/index.ts does not apply helmet');
  if (!index.includes('cors(')) violations.push('backend/src/index.ts does not apply a CORS policy');
  if (/cors\(\s*\{[^}]*origin:\s*(true|'\*'|"\*")/.test(index)) {
    violations.push('backend/src/index.ts allows any CORS origin while sending credentials');
  }
  if (!index.includes('app.use(rateLimiter)')) violations.push('backend/src/index.ts does not apply the global rate limiter');
  return violations;
});

// ---------------------------------------------------------------
// 7. JWT secrets must be validated as distinct.
// ---------------------------------------------------------------
check('jwt secret separation', () => {
  const env = read(path.join(backendDir, 'src', 'config', 'env.ts'));
  return env.includes('JWT_REFRESH_SECRET must differ')
    ? []
    : ['backend/src/config/env.ts does not reject a shared access/refresh secret, which would let a refresh token be replayed as an access token'];
});

// ---------------------------------------------------------------
// 8. Staging must never connect to live financial credentials.
// ---------------------------------------------------------------
check('staging financial isolation', () => {
  const violations = [];
  const envSrc = read(path.join(backendDir, 'src', 'config', 'env.ts'));
  if (!envSrc.includes("DEPLOYMENT_ENVIRONMENT === 'staging'") || !envSrc.includes('sk_live_')) {
    violations.push('backend/src/config/env.ts does not refuse live financial keys when DEPLOYMENT_ENVIRONMENT=staging');
  }
  const preflightSrc = read(path.join(repoDir, 'scripts', 'staging-preflight.mjs'));
  if (!preflightSrc.includes('PROVIDER_SECRET_STAGING_ISOLATION') || !preflightSrc.includes('STAGING_DOMAIN_ISOLATION')) {
    violations.push('scripts/staging-preflight.mjs does not enforce staging SSM secret and domain isolation');
  }
  return violations;
});

// ---------------------------------------------------------------
// 9. Runtime DB role (wmpc_runtime) must never be granted ALL privileges.
//
// GRANT ALL ON SCHEMA/TABLES/SEQUENCES grants DDL CREATE, RLS-bypassing
// TRUNCATE, and sequence setval UPDATE. Runtime grants must be restricted to
// USAGE + SELECT/INSERT/UPDATE/DELETE and revoke _prisma_migrations.
// ---------------------------------------------------------------
check('wmpc_runtime least privilege', () => {
  const violations = [];
  const targets = [
    path.join(backendDir, 'scripts', 'apply-migrations.mjs'),
    path.join(backendDir, 'scripts', 'pg-evidence', 'apply-migrations.mjs'),
  ];
  for (const target of targets) {
    if (!fs.existsSync(target)) continue;
    const src = read(target);
    if (/GRANT\s+ALL\s+ON\s+(SCHEMA|ALL\s+TABLES|ALL\s+SEQUENCES)[^;]*TO\s+"?wmpc_runtime"?/i.test(src)) {
      violations.push(`${rel(target)} grants ALL privileges to wmpc_runtime (must be DML-only least privilege)`);
    }
    if (!src.includes('_prisma_migrations')) {
      violations.push(`${rel(target)} does not revoke _prisma_migrations access from wmpc_runtime`);
    }
  }
  return violations;
});

const scanned = sourceFiles.length;
if (failures.length > 0) {
  console.error(`\n❌ SECURITY CHECK FAILED — ${failures.length} violation(s) across ${scanned} source files\n`);
  for (const failure of failures) console.error(`  • ${failure}`);
  console.error('');
  process.exit(1);
}

console.log(
  `✅ Security posture OK — ${scanned} source files scanned · ${checks.length} rules enforced ` +
    '(parameterised GUCs · no interpolated or concatenated raw SQL · validated SQL builders · pinned JWT algorithms · proxy hop count · deployment config · baseline middleware · distinct JWT secrets)',
);
