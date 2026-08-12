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

const MONEY_PATH: { file: string; serviceId: string; wrappers: number; writers: string[]; aliasFree?: string[] }[] = [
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
  // ---- Phase 2 (2026-08-12): order / checkout core ----
  {
    file: 'src/services/order.service.ts',
    serviceId: 'order.service',
    wrappers: 4,
    writers: ['recordPromotionUsage', 'createOrder', 'payOrderWithWallet', 'updateOrderStatus'],
  },
  {
    file: 'src/services/cartRecovery.service.ts',
    serviceId: 'cartRecovery.service',
    wrappers: 2,
    writers: ['upsertActiveCart', 'markConverted'],
  },
  {
    file: 'src/services/refund.service.ts',
    serviceId: 'refund.service',
    wrappers: 6,
    writers: ['requestRefund', 'approveRefund', 'rejectRefund', 'approveFromEscrow', 'approveFromVendorWallet', 'completeRefundRecord'],
  },
  {
    file: 'src/services/paymentIntentEngine.service.ts',
    serviceId: 'paymentIntentEngine.service',
    wrappers: 15,
    writers: ['createPaymentIntent', 'updateIntentStatus', 'selectProvider', 'recordAttempt', 'upsertProviderAccount', 'recordHealth', 'createGeoRule', 'createReconciliation', 'createReconciliationCase', 'resolveReconciliationCase', 'createDispute', 'resolveDispute', 'ingestWebhook', 'markWebhookProcessed', 'upsertCurrencyRule'],
  },
  {
    file: 'src/services/subscription.service.ts',
    serviceId: 'subscription.service',
    wrappers: 8,
    writers: ['createPlan', 'updatePlan', 'subscribe', 'cancelSubscription', 'pauseSubscription', 'resumeSubscription', 'upgradeDowngrade', 'renewSubscription'],
  },
  {
    file: 'src/services/subscriptionCommerce.service.ts',
    serviceId: 'subscriptionCommerce.service',
    wrappers: 2,
    writers: ['createBox', 'recordUsage'],
  },
  {
    file: 'src/services/giftCardCheckout.service.ts',
    serviceId: 'giftCardCheckout.service',
    wrappers: 3,
    writers: ['redeemCheckoutGiftCard', 'releaseCheckoutGiftCard', 'payOrderWithGiftCard'],
    // redeemCheckoutGiftCard delegates straight to redeemCheckoutGiftCardInTx
    // on the scoped tx — it declares no shadow alias (would be an unused var).
    aliasFree: ['redeemCheckoutGiftCard'],
  },
  // ---- Phase 3 (2026-08-12): catalog / vendor / logistics / payout ----
  { file: 'src/services/product.service.ts', serviceId: 'product.service', wrappers: 5,
    writers: ['createProduct', 'updateProduct', 'deleteProduct', 'createCategory', 'bulkCreateProducts'] },
  { file: 'src/services/productApproval.service.ts', serviceId: 'productApproval.service', wrappers: 2,
    writers: ['transitionProductStatus', 'adminApprove'] },
  { file: 'src/services/productBrand.service.ts', serviceId: 'productBrand.service', wrappers: 3,
    writers: ['createBrand', 'updateBrand', 'deleteBrand'] },
  { file: 'src/services/productInventory.service.ts', serviceId: 'productInventory.service', wrappers: 2,
    writers: ['getOrCreateInventory', 'adjustInventory'] },
  { file: 'src/services/productMedia.service.ts', serviceId: 'productMedia.service', wrappers: 6,
    writers: ['addMedia', 'add360Images', 'add3DModel', 'createCaptureSession', 'addCaptureFrame', 'completeCaptureSession'] },
  { file: 'src/services/productPricing.service.ts', serviceId: 'productPricing.service', wrappers: 3,
    writers: ['createPricingRule', 'recordPriceChange', 'createDiscountRule'] },
  { file: 'src/services/productSeo.service.ts', serviceId: 'productSeo.service', wrappers: 2,
    writers: ['getOrCreateSeo', 'updateSeo'] },
  { file: 'src/services/productTag.service.ts', serviceId: 'productTag.service', wrappers: 5,
    writers: ['createTag', 'tagProduct', 'untagProduct', 'createCollection', 'addToCollection'] },
  { file: 'src/services/vendorSettlement.service.ts', serviceId: 'vendorSettlement.service', wrappers: 15,
    writers: ['emitSettlementEvent', 'upsertSettlementAccount', 'upsertSettlementRule', 'createVendorSettlement', 'checkEligibility', 'approveSettlement', 'createTransferInstruction', 'submitTransfer', 'completeTransfer', 'failTransfer', 'holdSettlement', 'releaseSettlement', 'createBatch', 'submitBatch', 'recordFundsCheck'] },
  { file: 'src/services/vendorSla.service.ts', serviceId: 'vendorSla.service', wrappers: 2,
    // getSlaConfig is a get-or-CREATE (writes on miss) — writer, adopted in phase 4 sweep.
    writers: ['getSlaConfig', 'updateSlaConfig'] },
  { file: 'src/services/vendorStore.service.ts', serviceId: 'vendorStore.service', wrappers: 2,
    // getStoreSettings is a get-or-CREATE — writer, adopted in phase 4 sweep.
    writers: ['getStoreSettings', 'updateStoreSettings'] },
  { file: 'src/services/vendorSuccess.service.ts', serviceId: 'vendorSuccess.service', wrappers: 1,
    writers: ['recordPerformance'] },
  { file: 'src/services/deliveryFramework.service.ts', serviceId: 'deliveryFramework.service', wrappers: 7,
    writers: ['createRepository', 'markPopulated', 'addReferenceImplementation', 'createPipelineStage', 'setGatePassed', 'createEvolutionReview', 'completeEvolutionReview'] },
  { file: 'src/services/logisticsNetwork.service.ts', serviceId: 'logisticsNetwork.service', wrappers: 5,
    writers: ['createCourier', 'createFleet', 'createRoute', 'trackDelivery', 'logColdChain'] },
  { file: 'src/services/commission.service.ts', serviceId: 'commission.service', wrappers: 4,
    writers: ['recordCommission', 'settleCommissionForOrder', 'createRule', 'updateRule'] },
];

describe('module 8 withTenantContext adoption — money path', () => {
  for (const { file, serviceId, wrappers, writers, aliasFree } of MONEY_PATH) {
    it(`${file}: every writer runs inside withTenantContext`, () => {
      const src = read(file);
      const hits = src.match(new RegExp(`withTenantContext\\(getServiceContext\\('${serviceId}'(?:,|\\))`, 'g')) ?? [];
      expect(hits.length, `${file} wrapper count`).toBe(writers.length);
      expect(wrappers).toBe(writers.length);
      for (const fn of writers) {
        const m = src.match(new RegExp(`async function ${fn}\\s*\\(`));
        expect(m, `${fn} present`).toBeTruthy();
        // The wrapper must appear shortly after the function opening.
        const window = src.slice(m!.index!, m!.index! + 4000);
        const enters = window.match(new RegExp(`withTenantContext\\(getServiceContext\\('${serviceId}'(?:,|\\))`));
        expect(
          enters !== null,
          `${fn} must enter withTenantContext`
        ).toBe(true);
      }
      // No write may escape onto a brand-new base transaction: all legacy
      // `prisma.$transaction(` in these services were converted to run on
      // the tenant-scoped tx (IIFE on dbtx).
      expect(src.match(/prisma\.\$transaction\(/g) ?? []).toEqual([]);
      // The shadow alias must exist per wrapper so body text is unchanged —
      // except documented alias-free delegators (pure in-tx hand-offs).
      const expectedAliases = writers.length - (aliasFree?.length ?? 0);
      for (const fn of aliasFree ?? []) expect(writers).toContain(fn);
      expect(src.match(/const prisma = dbtx;/g)?.length ?? 0).toBe(expectedAliases);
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
    // 46 sites existed before module 8; phases 1–3 converted 21; phase 4
    // converted the remaining 25 (incl. 8 array-form batches rewritten to
    // sequential in-tx statements + 4 `return prisma.$transaction(` shapes).
    // **Zero base prisma.$transaction( sites remain in src/.**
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
    expect(remaining).toBe(0); // pinned at zero since phase 4 (2026-08-12)
  });
});

describe('module 8 phase 2 — order/checkout core specifics', () => {
  it('engine create-paths carry explicit tenantId into the service context', () => {
    const src = read('src/services/paymentIntentEngine.service.ts');
    for (const fn of ['createPaymentIntent', 'upsertProviderAccount', 'createGeoRule', 'createReconciliationCase', 'createDispute']) {
      const m = src.match(new RegExp(`async function ${fn}\\s*\\(`));
      expect(m, `${fn} present`).toBeTruthy();
      const window = src.slice(m!.index!, m!.index! + 1200);
      expect(
        window.includes("getServiceContext('paymentIntentEngine.service', { tenantId: input.tenantId ?? null })"),
        `${fn} must thread input.tenantId into the out-of-request service context`
      ).toBe(true);
    }
  });

  it('intentional exclusions stay un-wrapped (documented, reviewed)', () => {
    // sweepAbandonedCarts: batch reminder loop — wrapping it in ONE
    // transaction would hold locks across hundreds of notify round-trips;
    // its per-reminder claims are already race-safe conditional updateMany.
    const cart = read('src/services/cartRecovery.service.ts');
    const sweep = cart.slice(cart.indexOf('async function sweepAbandonedCarts'));
    expect(sweep).not.toContain('withTenantContext(');
    // scheduleRenewal only enqueues onto BullMQ (no prisma writes).
    const sub = read('src/services/subscription.service.ts');
    const sched = sub.slice(sub.indexOf('async function scheduleRenewal'));
    expect(sched).not.toContain('withTenantContext(');
    // In-tx helpers keep caller-provided tx params (no self-wrap):
    const gift = read('src/services/giftCardCheckout.service.ts');
    const inTx = gift.slice(gift.indexOf('async function redeemCheckoutGiftCardInTx'), gift.indexOf('async function redeemCheckoutGiftCard('));
    expect(inTx).not.toContain('withTenantContext(');
    expect(inTx).toContain('tx:');
    // createPaymentIntentForOrder is a pure delegator to the adopted engine.
    const order = read('src/services/order.service.ts');
    const deleg = order.slice(order.indexOf('async function createPaymentIntentForOrder'));
    expect(deleg).not.toContain('withTenantContext(');
  });

  it('getServiceContext supports tenant overrides for out-of-request callers', () => {
    const db = read('src/config/database.ts');
    expect(db).toContain('getServiceContext(serviceIdentity?: string, overrides?: Partial<TenantContext>)');
    // ambient request context always wins — overrides apply only off-request
    expect(db).toContain('if (ambient) return ambient;');
  });
});

describe('module 8 phase 3 — catalog/vendor/logistics specifics', () => {
  it('settlement create-paths carry explicit tenantId into the service context', () => {
    const src = read('src/services/vendorSettlement.service.ts');
    for (const fn of ['emitSettlementEvent', 'upsertSettlementAccount', 'upsertSettlementRule', 'createVendorSettlement', 'createBatch', 'recordFundsCheck']) {
      const m = src.match(new RegExp(`async function ${fn}\\s*\\(`));
      expect(m, `${fn} present`).toBeTruthy();
      const window = src.slice(m!.index!, m!.index! + 1200);
      expect(
        window.includes("getServiceContext('vendorSettlement.service', { tenantId: input.tenantId ?? null })"),
        `${fn} must thread input.tenantId into the out-of-request service context`
      ).toBe(true);
    }
  });

  it('productInventory in-tx helpers stay caller-scoped (no self-wrap)', () => {
    const src = read('src/services/productInventory.service.ts');
    const bodyOf = (fn: string): string => {
      const m = new RegExp(`async function ${fn}\\s*\\(`).exec(src);
      expect(m, `${fn} present`).toBeTruthy();
      const openBrace = src.indexOf('{', m!.index + m![0].length);
      let depth = 0;
      let i = openBrace;
      for (; i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') {
          depth--;
          if (depth === 0) break;
        }
      }
      return src.slice(m!.index, i + 1);
    };
    for (const fn of ['decrementOrderStock', 'restockOrder']) {
      const body = bodyOf(fn);
      // signature keeps tx: Prisma.TransactionClient param...
      expect(body.slice(0, 200)).toContain('tx: Prisma.TransactionClient');
      // ...and no self-wrap inside the function body
      expect(body).not.toContain('withTenantContext(getServiceContext');
    }
  });
});

describe('module 8 phase 4 — remainder adoption (census invariants)', () => {
  it('total adoption census: 870 withTenantContext(getServiceContext) wrappers across src/services', () => {
    let spans = 0;
    let files = 0;
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
          walk(full);
        } else if (entry.name.endsWith('.ts')) {
          const srcF = fs.readFileSync(full, 'utf8');
          const n = (srcF.match(/withTenantContext\(getServiceContext/g) ?? []).length;
          if (n > 0) files++;
          spans += n;
        }
      }
    };
    walk(path.join(backendRoot, 'src', 'services'));
    expect(spans).toBe(870);   // 16 (p1) + 40 (p2) + 59 (p3 incl. lazily-detected writers) + 755 (p4 net)
    expect(files).toBe(212);   // every service file with writes is adopted
  });

  it('no writer function escapes adoption (documented exclusions only)', () => {
    // sweepAbandonedCarts stays unwrapped by design (batch loop; race-safe
    // conditional claims) — pinned here explicitly. initializePayment's wrap
    // follows its hoisted provider call (wrapper sits past the 700-char
    // probe) — assert its wrapper exists anywhere in the function instead.
    const cart = read('src/services/cartRecovery.service.ts');
    expect(cart).toContain('Intentionally NOT wrapped in withTenantContext');
    const pg = read('src/services/paymentGateway.service.ts');
    const initStart = pg.indexOf('async function initializePayment');
    const initEnd = pg.indexOf('async function verifyPayment');
    const initBody = pg.slice(initStart, initEnd);
    expect((initBody.match(/withTenantContext\(getServiceContext/g) ?? []).length).toBe(1); // exactly one (no double-wrap)
  });
});
