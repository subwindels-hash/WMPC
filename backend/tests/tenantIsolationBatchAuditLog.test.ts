import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Repaired 2026-08-12: STAMPS_BATCH.md lives at the REPO ROOT — the
// original read it from the backend cwd and could never pass.

const repoRoot = path.resolve(__dirname, '../..');
const backendRoot = path.resolve(__dirname, '..');

function* walk(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      yield* walk(full);
    } else if (entry.name.endsWith('.ts')) {
      yield full;
    }
  }
}

/**
 * Find `.auditLog.create(` / `.auditLog.createMany(` call sites and the body
 * up to the matching close paren (naive balance is sufficient here — audit
 * create payloads are object literals without parens inside strings).
 */
function censusAuditCreateSites(root: string) {
  const sites: { file: string; line: number; body: string }[] = [];
  for (const file of walk(root)) {
    const rel = path.relative(backendRoot, file).replace(/\\/g, '/');
    const src = fs.readFileSync(file, 'utf8');
    const re = /\.auditLog\.create(?:Many)?\s*\(\s*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) {
      let depth = 1;
      let i = m.index + m[0].length;
      const start = i;
      while (i < src.length && depth > 0) {
        if (src[i] === '(') depth++;
        else if (src[i] === ')') depth--;
        i++;
      }
      sites.push({
        file: rel,
        line: src.slice(0, m.index).split('\n').length,
        body: src.slice(start, i),
      });
    }
  }
  return sites;
}

describe('batch auditLog stamps', () => {
  it('STAMPS_BATCH.md updated with auditLog migration count', () => {
    const doc = fs.readFileSync(path.join(repoRoot, 'STAMPS_BATCH.md'), 'utf8');
    expect(doc).toContain('AuditLog migration');
  });

  it('every prisma.auditLog.create call site is tenant-attributed (35/35)', () => {
    const sites = censusAuditCreateSites(path.join(backendRoot, 'src'));
    // Pin the call-site count so new audit writes must consciously update
    // this contract (and carry a tenant attribution strategy).
    // Re-pinned 2026-08-15 (session 36, Module 2): 34 → 35. The extra site
    // (checkoutEntitlement.service.ts — PARTIAL entitlement dispatch audit; the Module 1 availability-audit site
    // audit is also stamped) — both stamped with withTenantId(); the census reports 0
    // unattributed sites, so only the count pin moved, never the guarantee.
    expect(sites.length).toBe(35);
    const unattributed = sites.filter(
      (s) => !s.body.includes('withTenantId') && !s.body.includes('tenant_id:')
    );
    expect(
      unattributed.map((s) => `${s.file}:${s.line}`),
      'auditLog.create sites without withTenantId() or explicit tenant_id:'
    ).toEqual([]);
    // request-scoped sites stamp via ALS context; jobs/webhooks/workers must
    // stamp explicitly because no ambient tenant context exists there.
    const outOfRequest = sites.filter((s) =>
      /jobs\/|queue\/|paymentGateway\.service/.test(s.file)
    );
    expect(outOfRequest.length).toBe(3);
    for (const s of outOfRequest) {
      expect(
        s.body.includes('tenant_id:'),
        `${s.file}:${s.line} is out-of-request scope and must stamp tenant_id explicitly`
      ).toBe(true);
    }
  });
});
