import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Module 8 (2026-08-12) — FORCE-RLS adoption phase 1: money-path write
// functions in escrow/wallet/paymentGateway now execute fully inside
// withTenantContext (GUC-scoped transactions), with a shadowed `prisma`
// alias so every read/write flows through the tenant-scoped tx.
// These pins guard the adoption so follow-on modules can extend it
// domain-by-domain without regressing the money path.

const backendRoot = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(backendRoot, rel), 'utf8');
}

const MONEY_PATH: { file: string; serviceId: string; wrappers: number; writers: string[] }[] = [
  {
    file: 'src/services/escrow.service.ts',
    serviceId: 'escrow.service',
    wrappers: 5,
    writers: ['holdInEscrow', 'releaseEscrow', 'refundEscrow', 'freezeEscrow', 'unfreezeEscrow'],
  },
  {
    file: 'src/services/wallet.service.ts',
    serviceId: 'wallet.service',
    wrappers: 7,
    writers: ['ensureWallet', 'fundWallet', 'withdrawFromWallet', 'payFromWallet', 'payServiceWithWallet', 'freezeWallet', 'unfreezeWallet'],
  },
  {
    file: 'src/services/paymentGateway.service.ts',
    serviceId: 'paymentGateway.service',
    wrappers: 4,
    writers: ['initializePayment', 'verifyPayment', 'settleGatewayPaymentSuccess', 'settleSuccessfulPayment'],
  },
];

describe('module 8 withTenantContext adoption — money path', () => {
  for (const { file, serviceId, wrappers, writers } of MONEY_PATH) {
    it(`${file}: every writer runs inside withTenantContext`, () => {
      const src = read(file);
      const hits = src.match(new RegExp(`withTenantContext\\(getServiceContext\\('${serviceId}'\\)`, 'g')) ?? [];
      expect(hits.length, `${file} wrapper count`).toBe(writers.length);
      expect(wrappers).toBe(writers.length);
      for (const fn of writers) {
        const m = src.match(new RegExp(`async function ${fn}\\s*\\(`));
        expect(m, `${fn} present`).toBeTruthy();
        // The wrapper must appear shortly after the function opening.
        const window = src.slice(m!.index!, m!.index! + 4000);
        expect(
          window.includes(`withTenantContext(getServiceContext('${serviceId}')`),
          `${fn} must enter withTenantContext`
        ).toBe(true);
      }
      // No write may escape onto a brand-new base transaction: all legacy
      // `prisma.$transaction(` in these services were converted to run on
      // the tenant-scoped tx (IIFE on dbtx).
      expect(src.match(/prisma\.\$transaction\(/g) ?? []).toEqual([]);
      // The shadow alias must exist per wrapper so body text is unchanged.
      expect(src.match(/const prisma = dbtx;/g)?.length ?? 0).toBe(writers.length);
    });
  }

  it('paymentGateway: provider network calls are hoisted OUTSIDE the tenant tx', () => {
    const src = read('src/services/paymentGateway.service.ts');
    // adapter.initialize / adapter.verify / adapter.verifyWebhook must not
    // appear inside a withTenantContext callback — brace-match each callback
    // span precisely, then assert no provider I/O inside any of them.
    const openRe = /withTenantContext\(getServiceContext\('paymentGateway\.service'\), async \(dbtx\) => \{/g;
    const spans: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = openRe.exec(src)) !== null) {
      const openBrace = m.index + m[0].length - 1;
      let depth = 0;
      let i = openBrace;
      for (; i < src.length; i++) {
        const c = src[i];
        if (c === '{') depth++;
        else if (c === '}') {
          depth--;
          if (depth === 0) break;
        }
      }
      spans.push(src.slice(openBrace, i + 1));
      openRe.lastIndex = i + 1;
    }
    expect(spans.length).toBe(4);
    for (const span of spans) {
      expect(span).not.toContain('adapter.initialize(');
      expect(span).not.toContain('adapter.verify(');
      expect(span).not.toContain('adapter.verifyWebhook(');
    }
    // hoist documentation present at each network call site (tolerates a
    // line break + `//` continuation between "hoisted" and "outside")
    expect(src.match(/hoist(?:ed)?\s*(?:\/\/\s*)?outside the tenant-scoped transaction/gi)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });

  it('wallet: payout notify is a real post-commit hook', () => {
    const src = read('src/services/wallet.service.ts');
    expect(src).toContain('onPostCommit(async () => {');
    expect(src).toContain("payout notify failed");
    // must import the hook
    expect(src).toMatch(/import \{[^}]*onPostCommit[^}]*\} from '\.\.\/config\/database\.js';/);
  });

  it('burn-down: base-client $transaction sites regress tracker', () => {
    // 46 sites existed before module 8; 8 converted (escrow 3, wallet 4,
    // paymentGateway 1). Follow-on adoption modules must only reduce this.
    let remaining = 0;
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
          walk(full);
        } else if (entry.name.endsWith('.ts')) {
          const src = fs.readFileSync(full, 'utf8');
          remaining += (src.match(/prisma\.\$transaction\(/g) ?? []).length;
        }
      }
    };
    walk(path.join(backendRoot, 'src'));
    expect(remaining).toBeLessThanOrEqual(38);
    expect(remaining).toBe(38); // pin exactly; lower it as adoption lands
  });
});
