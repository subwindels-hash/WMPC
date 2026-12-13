#!/usr/bin/env node
/**
 * FORCE-RLS cutover script generator (phase 5b + phase 6 — docs/ops/force-rls-cutover-plan.md).
 *
 * Emits two reviewed SQL artifacts for the staging operator:
 *   - force-rls-cutover.sql         phase 5b runtime-role grants (commented
 *                                   statements) + per-domain FORCE flips.
 *   - force-rls-cutover-rollback.sql  reverse order NO FORCE statements.
 *
 * Census: every table with `ALTER TABLE "x" ENABLE ROW LEVEL SECURITY` in the
 * migrations MINUS the ones that already carry FORCE = the flip candidates.
 * Domains follow the guardrail flip order (backfill-complete domain order);
 * tables inside a domain are ordered alphabetically for determinism.
 *
 * Usage:
 *   node scripts/force-rls-cutover.mjs            # regenerate the two SQL files
 *   node scripts/force-rls-cutover.mjs --check    # fail if files are out of date
 *   node scripts/force-rls-cutover.mjs --list     # print the census + domains
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MIGRATIONS = path.join(ROOT, 'prisma', 'migrations');
const SCRIPTS = path.join(ROOT, 'scripts');
const OUT = path.join(SCRIPTS, 'force-rls-cutover.sql');
const ROLLBACK = path.join(SCRIPTS, 'force-rls-cutover-rollback.sql');

/** Phase 5b: the application LOGIN role(s) granted membership in wmpc_runtime.
 *  PG 16+ supports WITH INHERIT + WITH SET options on role grants (required —
 *  without WITH SET, `SET LOCAL ROLE "wmpc_runtime"` is denied). */
const PHASE_5B_ROLES = ['wmpc']; // app connection role(s) — edit for staging/prod (see start-embedded-pg.mjs)

/** Domain flip order (guardrail: backfill-complete domain order). */
const DOMAINS = [
  { name: '01-money-path', match: /^(wallet|escrow|payment|refund|vendor_settlement|merchant_settlement|reconciliation|routing_decision|settlement|bank_transfer_instruction|external_chargeback|financial_domain_event|payout|dispute|commission|invoice|tax)/ },
  { name: '02-orders-fulfillment', match: /^(order|cart|return_|shipment|delivery|pickup|fulfill?ment|courier|tracking)/ },
  { name: '03-auth-identity', match: /^(user|refresh_token|password_reset|login_activity|device|vendor_profile|session|verification|digital_credential|digital_identity)/ },
  { name: '04-catalog-media', match: /^(product|brand|media|digital_asset|category|attribute|variant|inventory|warehouse|supplier|mdm)/ },
  { name: '05-chat-notifications', match: /^(conversation|chat|notification|inbox|message)/ },
  { name: '06-giftcards-loyalty', match: /^(gift_card|loyalty|coupon|promotion|flash_sale|bundle)/ },
  { name: '07-search-ai-content', match: /^(search|ai_|ai-|knowledge|semantic|content|model|dataset)/ },
  { name: '08-marketplace-social', match: /^(store|vendor|wishlist|review|livestream|live_stream|event|ticket|forum|community|show_love|animal|food|menu|marketplace|affiliate|subscription|booking|appointment|course|creator|digital_product|nigerian|whatsapp|food_)/ },
  { name: '09-long-tail-platform', match: /./ },
];

function migrationFiles() {
  const out = [];
  for (const dir of fs.readdirSync(MIGRATIONS)) {
    const file = path.join(MIGRATIONS, dir, 'migration.sql');
    if (fs.existsSync(file)) out.push(file);
  }
  return out.sort();
}

export function census() {
  const enabled = new Set();
  const forced = new Set();
  for (const file of migrationFiles()) {
    const sql = fs.readFileSync(file, 'utf8');
    // Operators must not undo a FORCE already supplied by a migration.
    // Match complete statements with either quoted or bare table identifiers.
    for (const m of sql.matchAll(/^[ \t]*ALTER TABLE (?:"([a-z0-9_]+)"|([a-z0-9_]+)) (ENABLE|FORCE) ROW LEVEL SECURITY;/gm)) {
      (m[3] === 'ENABLE' ? enabled : forced).add(m[1] ?? m[2]);
    }
    // Additive verticals also install ENABLE / FORCE from PL/pgSQL FOREACH
    // loops (`EXECUTE format('ALTER TABLE %I ENABLE/FORCE ROW LEVEL SECURITY', t)`).
    for (const doBlock of sql.matchAll(/DO\s+\$\$[\s\S]*?END\s+\$\$;/g)) {
      const body = doBlock[0];
      const hasEnable = /ALTER TABLE %I ENABLE ROW LEVEL SECURITY/.test(body);
      const hasForce = /ALTER TABLE %I FORCE ROW LEVEL SECURITY/.test(body);
      if (!hasEnable && !hasForce) continue;
      for (const arr of body.matchAll(/FOREACH\s+\w+\s+IN\s+ARRAY\s+ARRAY\[([\s\S]*?)\]/g)) {
        for (const name of arr[1].matchAll(/'([a-z0-9_]+)'/g)) {
          if (hasEnable) enabled.add(name[1]);
          if (hasForce) forced.add(name[1]);
        }
      }
    }
  }
  const candidates = [...enabled].filter((t) => !forced.has(t)).sort();
  return { enabled, forced, candidates };
}

export function domainOf(table) {
  for (const domain of DOMAINS) if (domain.match.test(table)) return domain.name;
  return 'everything-else';
}

export function buildScripts() {
  const { candidates } = census();
  const domains = new Map();
  for (const table of candidates) {
    const domain = domainOf(table);
    if (!domains.has(domain)) domains.set(domain, []);
    domains.get(domain).push(table);
  }
  for (const list of domains.values()) list.sort();

  const header = `-- ============================================================
-- WMPC Operational SQL — FORCE RLS cutover (phase 5b + phase 6)
-- GENERATED by scripts/force-rls-cutover.mjs — do not hand-edit.
-- Regenerate: node scripts/force-rls-cutover.mjs   (check: --check)
-- Plan: docs/ops/force-rls-cutover-plan.md
--
-- PHASE 5b FIRST (runtime role): the application connects as a LOGIN role
-- that is a member of wmpc_runtime WITH INHERIT + WITH SET (PG 16+ syntax;
-- without WITH SET, SET LOCAL ROLE "wmpc_runtime" is denied). Edit
-- PHASE_5B_ROLES in the generator for your connection roles, then run the
-- GRANT statements below on staging BEFORE any FORCE flip.
--
-- Guardrails (from the plan): flip only after (1) every writer of the
-- domain's tables is adopted, (2) staging two-tenant negative tests are
-- green for the domain, and (3) legacy backfill for the domain is
-- executed. Each domain block is its own transaction; rollback script:
-- force-rls-cutover-rollback.sql (NO FORCE in reverse order).
-- ============================================================

-- ---------- Phase 5b: runtime-role membership (PG 16+ WITH SET) ----------
${PHASE_5B_ROLES.map((role) => `GRANT "wmpc_runtime" TO "${role}" WITH INHERIT TRUE, SET TRUE;`).join('\n')}

`;

  let body = '';
  // Emit in guardrail (DOMAINS) order, not alphabetical.
  const domainOrder = DOMAINS.map((d) => d.name);
  for (const domainName of domainOrder) {
    const tables = domains.get(domainName);
    if (!tables || !tables.length) continue;
    body += `\n-- ---------- Domain: ${domainName} (${tables.length} tables) ----------\nBEGIN;\n`;
    for (const table of tables) body += `ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY;\n`;
    body += 'COMMIT;\n';
  }

  const rollbackHeader = `-- ============================================================
-- WMPC Operational SQL — FORCE RLS cutover ROLLBACK (phase 6)
-- GENERATED by scripts/force-rls-cutover.mjs — do not hand-edit.
-- Reverses force-rls-cutover.sql in reverse domain order (data untouched).
-- ============================================================\n`;
  let rollbackBody = '';
  for (const domainName of [...DOMAINS.map((d) => d.name)].reverse()) {
    const tables = domains.get(domainName);
    if (!tables || !tables.length) continue;
    rollbackBody += `\n-- ---------- Domain: ${domainName} (${tables.length} tables) ----------\nBEGIN;\n`;
    for (const table of [...tables].reverse()) rollbackBody += `ALTER TABLE "${table}" NO FORCE ROW LEVEL SECURITY;\n`;
    rollbackBody += 'COMMIT;\n';
  }

  return {
    cutover: header + body,
    rollback: rollbackHeader + rollbackBody,
    counts: { candidates: candidates.length, domains: domains.size },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const { cutover, rollback, counts } = buildScripts();

  if (args.includes('--list')) {
    const { candidates, forced } = census();
    console.log(`FORCE already: ${forced.size} foundation tables`);
    console.log(`ENABLE-only candidates: ${candidates.length} tables across ${counts.domains} domains`);
    for (const t of candidates) console.log(`  ${domainOf(t).padEnd(24)} ${t}`);
    process.exit(0);
  }

  if (args.includes('--check')) {
    const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    const currentRollback = fs.existsSync(ROLLBACK) ? fs.readFileSync(ROLLBACK, 'utf8') : '';
    const stale = current !== cutover || currentRollback !== rollback;
    if (stale) {
      console.error('❌ force-rls-cutover SQL is out of date. Run: node scripts/force-rls-cutover.mjs');
      process.exit(1);
    }
    console.log(`✅ force-rls-cutover SQL up to date (${counts.candidates} tables, ${counts.domains} domains)`);
    process.exit(0);
  }

  fs.writeFileSync(OUT, cutover);
  fs.writeFileSync(ROLLBACK, rollback);
  console.log(`✅ Wrote ${path.relative(ROOT, OUT)} (${counts.candidates} tables, ${counts.domains} domains)`);
  console.log(`✅ Wrote ${path.relative(ROOT, ROLLBACK)}`);
}
