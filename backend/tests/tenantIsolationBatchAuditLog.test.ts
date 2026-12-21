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

  it('every prisma.auditLog.create call site is tenant-attributed (60/60)', () => {
    const sites = censusAuditCreateSites(path.join(backendRoot, 'src'));
    // Pin the call-site count so new audit writes must consciously update
    // this contract (and carry a tenant attribution strategy).
    // Re-pinned 2026-09-26: 37 → 39 for support assignment/status and
    // escalation audit evidence. Both use withTenantId inside a scoped
    // transaction; the census still permits zero unattributed writes.
    // Re-pinned 2026-10-17: 39 → 40 for the AI workforce orchestrator's
    // task audit writer (ai_workforce.* actions). It stamps through
    // withTenantId() inside the task's own tenant transaction and writes only
    // redacted metadata.
    // Re-pinned 2026-10-19: 40 → 41. The extra site predates this work (the
    // census already returned 41 at c729056, and no auditLog.create was added
    // or removed since), so only the count was stale — not the property. The
    // two assertions that carry the property are unchanged and both hold: 0
    // sites without withTenantId()/tenant_id:, and still 3 out-of-request
    // writers stamping an explicit tenant_id.
    // Re-pinned 2026-10-20: 41 → 49 for affiliate vendor controls and animal
    // marketplace audit writes (all 49/49 sites stamp withTenantId/tenant_id).
    // Re-pinned 2026-10-22: 49 → 50 for the transactional event-ticket
    // cleanup audit writer; it stamps the event's tenant explicitly.
    // Re-pinned 2026-10-24: 54 → 55 for the Public Gift Card API hardening
    // security-audit writer in developerApiAuth.middleware.ts (auditSecurity).
    // It writes best-effort inside withTenantContext(getServiceContext(...))
    // and stamps via withTenantId(); census still reports 0 unattributed
    // sites and the same 3 out-of-request writers.
    // Re-pinned 2026-10-28: 55 → 60 for the SMS API vertical
    // (services/sms/sms.service.ts ×3, services/sms/smsAdmin.service.ts ×2).
    // Every one of them stamps withTenantId(); the property this test exists to
    // protect is unchanged — 0 unattributed sites and the same out-of-request
    // writers — only the call-site count moved with the feature.
    // Re-pinned 2026-10-29 (AI 2.0 assistant): 60 → 62. Two assistant refusals
    // are now recorded — a staff-capability request the caller's persona does
    // not have, and a request blocked by `classifyAssistantRequest` (money
    // movement, financial approval, security bypass). Both stamp withTenantId()
    // inside the assistant's own tenant-scoped transaction and write only a
    // reason and an intent, never the message. The property is unchanged:
    // 0 unattributed sites, same 3 out-of-request writers.
    // Re-pinned 2026-11-01 (rebased onto main's TripGic control plane): 62 -> 66.
    // services/tripgic/admin.service.ts adds three writers and
    // services/tripgic/store.ts one. All four stamp withTenantId() inside a
    // tenant-scoped transaction and write service/key names, never payloads.
    // The property this test protects is unchanged: 0 unattributed sites and the
    // same 3 out-of-request writers.
// Re-pinned 2026-11-11 (post-merge of PR #189 TikTok Pixel): 66 -> 70.
    // - services/logisticsNetwork.service.ts:83 and :112 (PR #184) added two
    //   writers (66 -> 68), both stamped withTenantId(), unregistered at the time.
    // - services/metaPixel.service.ts (PR #186) adds one writer:
    //   the `meta_pixel_conversion_released` marker (createMany).
    // - services/tiktokPixel.service.ts (PR #189) adds one writer:
    //   the `tiktok_pixel_conversion_released` marker (createMany).
    // All four reviewed and absorbed here — the number main's comment asked
    // the logistics owner to set — so the attribution checks below run.
    // The pixel markers stamp withTenantId() inside the signed-in user's
    // tenant-scoped transaction and write event names, opaque ids, the Pixel
    // ID, consent and (for a purchase) value/currency — no personal data.
    //
    // 2026-11-11 (Google Analytics 4 integration, PR #190): 70 -> 71.
    // services/googleAnalytics.service.ts adds exactly one writer: the
    // `google_analytics_event_released` marker (createMany) that makes each
    // purchase / refund event releasable exactly once. It stamps
    // withTenantId() inside the signed-in user's tenant-scoped transaction and
    // writes the event name, an opaque event id, a digest of the order id, the
    // Measurement ID, the consent it relied on, value, currency and an item
    // count — no personal data, no order number, no payment reference.
    // (services/googleAnalyticsReporting.service.ts adds no writer: its audit
    // entries go through recordAdminAudit, which is already counted.)
    // Until main's re-pin above this number stood two below what was
    // measured, on main and here alike; it now equals it, so the attribution
    // checks below run for the new writer too.
    // 70 -> 71 (2026-11-11, Google Analytics 4, PR #190).
    // 71 -> 72 (2026-11-21): services/aiAgentAutonomy.service.ts adds exactly
    // one writer — its shared `audit()` helper for goal/sweep/finding events.
    // It stamps withTenantId() inside the operator's tenant-scoped transaction
    // and writes only redacted allowlisted scalars (no message bodies, no tool
    // arguments). The workforce halt marker reuses the existing
    // aiWorkforce.service audit helper, so it adds no site.
    // 72 -> 77 (2026-12-16): five writers merged after the last re-pin
    // (licensing-wave activation audit among them). Census re-verified at
    // branch head: all five carry withTenantId()/explicit tenant_id:, so the
    // property assertions below are unchanged — 0 unattributed sites and the
    // same 3 out-of-request writers.
    // 77 -> 79 (2026-12-20): the secure-payout / identity-security wave
    // (5c5b215 / PR #222) and B4's refresh-token family revocation
    // (48fb447) add one writer each. Both stamp an explicit tenant_id:
    // (paymentGateway.service.ts stamps tx.tenant_id for the out-of-request
    // webhook path; the family-revocation writer stamps inside its
    // tenant-scoped transaction). Property unchanged: 0 unattributed
    // sites; out-of-request writers recounted below.
    expect(sites.length).toBe(79);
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
