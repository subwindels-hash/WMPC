import { prismaClientOptions } from '../src/config/prismaAdapter.js';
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
    wrappers: 7,
    readerAliases: 2, // listEscrow + getEscrowStats (module 25) — platform read wrappers
    // + releaseEscrowAmountToVendor and retainEscrowPlatformShare (automatic
    //   vendor payout engine): both move money out of escrow, so both are
    //   money-path writers and both already run under the escrow tenant GUC.
    writers: ['holdInEscrow', 'releaseEscrow', 'refundEscrow', 'freezeEscrow', 'unfreezeEscrow',
      'releaseEscrowAmountToVendor', 'retainEscrowPlatformShare'],
  },
  {
    file: 'src/services/wallet.service.ts',
    serviceId: 'wallet.service',
    wrappers: 7,
    readerAliases: 3, // reconcileWallet + getTransactionHistory + getWalletStats (module 25)
    writers: ['ensureWallet', 'fundWallet', 'withdrawFromWallet', 'payFromWallet', 'payServiceWithWallet', 'freezeWallet', 'unfreezeWallet'],
  },
  {
    file: 'src/services/paymentGateway.service.ts',
    serviceId: 'paymentGateway.service',
    wrappers: 4,
    readerAliases: 1, // myPaymentTransactions (module 25) — user read wrapper
    writers: ['initializePayment', 'verifyPayment', 'settleGatewayPaymentSuccess', 'settleSuccessfulPayment'],
  },
  // ---- Phase 2 (2026-08-12): order / checkout core ----
  {
    file: 'src/services/order.service.ts',
    serviceId: 'order.service',
    wrappers: 4,
    readerAliases: 3, // resolveOrderPromotionDiscount + getOrder + listOrders (module 26)
    writers: ['recordPromotionUsage', 'createOrder', 'payOrderWithWallet', 'updateOrderStatus'],
  },
  {
    file: 'src/services/cartRecovery.service.ts',
    serviceId: 'cartRecovery.service',
    wrappers: 2,
    readerAliases: 1, // cartRecoveryAnalytics (module 26)
    writers: ['upsertActiveCart', 'markConverted'],
  },
  {
    file: 'src/services/refund.service.ts',
    serviceId: 'refund.service',
    wrappers: 6,
    readerAliases: 1, // listRefunds (module 26)
    writers: ['requestRefund', 'approveRefund', 'rejectRefund', 'approveFromEscrow', 'approveFromVendorWallet', 'completeRefundRecord'],
  },
  {
    file: 'src/services/paymentIntentEngine.service.ts',
    serviceId: 'paymentIntentEngine.service',
    wrappers: 15,
    readerAliases: 9, // listProviderAccounts (module 16) + 8 admin lists (module 25)
    writers: ['createPaymentIntent', 'updateIntentStatus', 'selectProvider', 'recordAttempt', 'upsertProviderAccount', 'recordHealth', 'createGeoRule', 'createReconciliation', 'createReconciliationCase', 'resolveReconciliationCase', 'createDispute', 'resolveDispute', 'ingestWebhook', 'markWebhookProcessed', 'upsertCurrencyRule'],
  },
  {
    file: 'src/services/subscription.service.ts',
    serviceId: 'subscription.service',
    wrappers: 8,
    readerAliases: 4, // listPlans + getMySubscription + listMyInvoices + adminListSubscriptions (module 22)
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
    readerAliases: 1, // validateCheckoutGiftCard (module 27) — platform read wrapper
    writers: ['redeemCheckoutGiftCard', 'releaseCheckoutGiftCard', 'payOrderWithGiftCard'],
    // redeemCheckoutGiftCard delegates straight to redeemCheckoutGiftCardInTx
    // on the scoped tx — it declares no shadow alias (would be an unused var).
    aliasFree: ['redeemCheckoutGiftCard'],
  },
  // ---- Phase 3 (2026-08-12): catalog / vendor / logistics / payout ----
  { file: 'src/services/productApproval.service.ts', serviceId: 'productApproval.service', wrappers: 2,
    writers: ['transitionProductStatus', 'adminApprove'] },
  { file: 'src/services/productBrand.service.ts', serviceId: 'productBrand.service', wrappers: 3,
    writers: ['createBrand', 'updateBrand', 'deleteBrand'] },
  { file: 'src/services/productInventory.service.ts', serviceId: 'productInventory.service', wrappers: 2,
    readerAliases: 2, // inventoryHistory + listLowStock (module 37) — vendor read wrappers
    writers: ['getOrCreateInventory', 'adjustInventory'] },
  { file: 'src/services/productMedia.service.ts', serviceId: 'productMedia.service', wrappers: 6,
    readerAliases: 1, // listMedia (module 41) — public by-product-id gallery
    writers: ['addMedia', 'add360Images', 'add3DModel', 'createCaptureSession', 'addCaptureFrame', 'completeCaptureSession'] },
  { file: 'src/services/productPricing.service.ts', serviceId: 'productPricing.service', wrappers: 3,
    writers: ['createPricingRule', 'recordPriceChange', 'createDiscountRule'] },
  { file: 'src/services/productSeo.service.ts', serviceId: 'productSeo.service', wrappers: 2,
    writers: ['getOrCreateSeo', 'updateSeo'] },
  { file: 'src/services/productTag.service.ts', serviceId: 'productTag.service', wrappers: 5,
    writers: ['createTag', 'tagProduct', 'untagProduct', 'createCollection', 'addToCollection'] },
  { file: 'src/services/vendorSettlement.service.ts', serviceId: 'vendorSettlement.service', wrappers: 16,
    // upsertSettlementAccount delegates to upsertSettlementAccountWithRetry,
    // which carries two (tx)-style wrappers and no `const prisma = dbtx`
    // shadow — both names are alias-free (14 aliases for the other writers).
    aliasFree: ['upsertSettlementAccount', 'upsertSettlementAccountWithRetry'],
    writers: ['emitSettlementEvent', 'upsertSettlementAccount', 'upsertSettlementAccountWithRetry', 'upsertSettlementRule', 'createVendorSettlement', 'checkEligibility', 'approveSettlement', 'createTransferInstruction', 'submitTransfer', 'completeTransfer', 'failTransfer', 'holdSettlement', 'releaseSettlement', 'createBatch', 'submitBatch', 'recordFundsCheck'] },
  { file: 'src/services/vendorSla.service.ts', serviceId: 'vendorSla.service', wrappers: 2,
    // getSlaConfig is a get-or-CREATE (writes on miss) — writer, adopted in phase 4 sweep.
    readerAliases: 1, // getVendorSlaScore (module 40) — vendor read wrapper
    writers: ['getSlaConfig', 'updateSlaConfig'] },
  // vendorStore.service left this census in the 2026-10-19 dashboard audit:
  // getStoreSettings/updateStoreSettings moved from the ambient wrapper to
  // the record-derived vendorStoreUserContext (the ambient NULL GUC made
  // assertVendor reject every real vendor). Pinned in the module-40 block.
  { file: 'src/services/vendorSuccess.service.ts', serviceId: 'vendorSuccess.service', wrappers: 1,
    readerAliases: 3, // getAverageVendorRevenue + getVendorPerformance + getHealthScore (module 40)
    writers: ['recordPerformance'] },
  { file: 'src/services/deliveryFramework.service.ts', serviceId: 'deliveryFramework.service', wrappers: 7,
    readerAliases: 2, // listRepositories + listReferenceImplementations (module 19) — platform read wrappers
    writers: ['createRepository', 'markPopulated', 'addReferenceImplementation', 'createPipelineStage', 'setGatePassed', 'createEvolutionReview', 'completeEvolutionReview'] },
  { file: 'src/services/logisticsNetwork.service.ts', serviceId: 'logisticsNetwork.service', wrappers: 5,
    readerAliases: 1, // listCouriers (module 19) — platform read wrapper
    writers: ['createCourier', 'createFleet', 'createRoute', 'trackDelivery', 'logColdChain'] },
  { file: 'src/services/commission.service.ts', serviceId: 'commission.service', wrappers: 4,
    readerAliases: 4, // resolveCommissionRate + vendorCommissionSummary + adminListCommissions + listRules (module 23)
    writers: ['recordCommission', 'settleCommissionForOrder', 'createRule', 'updateRule'] },
];

describe('module 8 withTenantContext adoption — money path', () => {
  for (const { file, serviceId, wrappers, writers, aliasFree, readerAliases } of MONEY_PATH) {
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
        let enters = window.match(new RegExp(`withTenantContext\\(getServiceContext\\('${serviceId}'(?:,|\\))`));
        if (enters === null && (aliasFree ?? []).includes(fn)) {
          // Delegating writers (e.g. vendorSettlement's settlement-account
          // pair): the wrapper lives in the delegatee's body, beyond the
          // 4000-char opening window. Accept when this file's delegatee
          // chain is scope-entered and carries the wrapper in its own body.
          const delegate = src.match(/async function (\w+WithRetry)\s*\(/);
          if (delegate) {
            const bodyStart = src.indexOf(delegate[0]);
            const rest = src.slice(bodyStart);
            const next = rest.slice(delegate[0].length).search(/\n(?:export\s+)?async function \w+\s*\(/);
            const body = next >= 0 ? rest.slice(0, delegate[0].length + next) : rest;
            const bodyMatch = body.match(new RegExp(`withTenantContext\\(getServiceContext\\('${serviceId}'(?:,|\\))`));
            if (bodyMatch && body.includes('runWithSettlementAccountScope(input')) enters = bodyMatch;
          }
        }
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
      // readerAliases: non-writer platform read-wrappers added by modules
      // 13/16 (e.g. listProviderAccounts, getProduct) — each adds one
      // `const prisma = dbtx;` alias beyond the writer list.
      const expectedAliases = writers.length - (aliasFree?.length ?? 0) + (readerAliases ?? 0);
      for (const fn of aliasFree ?? []) expect(writers).toContain(fn);
      expect(src.match(/const prisma = dbtx;/g)?.length ?? 0).toBe(expectedAliases);
    });
  }

  it('product writes derive tenant scope from the persisted vendor and fail closed', () => {
    const src = read('src/services/product.service.ts');
    for (const fn of ['createProduct', 'updateProduct', 'deleteProduct']) {
      const start = src.indexOf(`export async function ${fn}`);
      expect(start, `${fn} exists`).toBeGreaterThanOrEqual(0);
      const body = src.slice(start, start + 2500);
      expect(body).toContain('resolveProductVendor');
      expect(body).toContain('productVendorContext');
    }
    expect(src).toContain("throw createError(403, 'VENDOR_TENANT_REQUIRED'");
    expect(src).toContain("platformRole: null");
    expect(src).toContain("serviceIdentity: 'product.vendor'");
    expect(src).toContain('withFreshTenantContext(catalogPlatformContext()');
  });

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

    const webhookStart = src.indexOf('export async function handleWebhook');
    const webhookEnd = src.indexOf('\nexport async function settleGatewayPaymentSuccess', webhookStart);
    const webhook = src.slice(webhookStart, webhookEnd);
    const signatureVerification = webhook.indexOf('adapter.verifyWebhook(');
    const platformLookup = webhook.indexOf('withFreshTenantContext(paymentGatewayWebhookContext(null)');
    expect(signatureVerification).toBeGreaterThanOrEqual(0);
    expect(platformLookup).toBeGreaterThan(signatureVerification);
    expect(webhook).toContain('matchedTransaction?.tenant_id ?? null');
    expect(webhook).toContain('paymentGatewayWebhookContext(matchedTransaction?.tenant_id ?? null)');
    expect(webhook).toContain('() => settleSuccessfulPayment(0, gateway, result.reference!)');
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
    // Zero base prisma.$transaction( sites remain in src/.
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
      const direct = window.includes("getServiceContext('vendorSettlement.service', { tenantId: input.tenantId ?? null })");
      // upsertSettlementAccount delegates to upsertSettlementAccountWithRetry,
      // which enters through runWithSettlementAccountScope(input, …). That
      // helper threads input.tenantId explicitly — it is a candidate in the
      // mismatch-checked candidateTenants list and is resolved into
      // scoped.tenantId for the callback — so the delegation is an equivalent
      // (stronger) threading of the same input, verified here end to end.
      let scoped = false;
      if (fn === 'upsertSettlementAccount') {
        const retryAt = src.indexOf('async function upsertSettlementAccountWithRetry');
        const scopeAt = src.indexOf('async function runWithSettlementAccountScope');
        const scopeWindow = src.slice(scopeAt, scopeAt + 4000);
        scoped = retryAt >= 0
          && src.slice(retryAt, retryAt + 1200).includes('runWithSettlementAccountScope(input')
          && scopeWindow.includes('input.tenantId ?? null')
          && scopeWindow.includes('tenantId: resolvedTenantId');
      }
      expect(
        direct || scoped,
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
  it('total adoption census: 1243 withTenantContext(getServiceContext) wrappers across src/services', () => {
    // 870 as of phase 4; -2 since module 10 (2026-08-12): storefront
    // activateHomepage/updateHomepageConfig moved from the tenant-ambient
    // getServiceContext wrapper to the explicit homepagePlatformContext()
    // (homepages platform-global classification — see module 10 block).
    // -5 since module 12 (2026-08-12): auth.service login/loginWithTwoFactor/
    // refreshTokens/requestPasswordReset/resetPassword replaced the ambient
    // getServiceContext wrapper with the explicit authIdentityContext() /
    // authUserWriteContext() factories (auth identity read posture — all
    // still inside withTenantContext; see the module-12 block).
    // -1 since module 24 (2026-08-12): loyalty.getAccount moved from the
    // ambient wrapper to loyaltyUserContext (record-derived user reads).
    // +2 since module 15 (2026-08-12): food.service listMenus + listKitchenQueue
    // (vendor's own authenticated reads) gained ambient wrappers.
    // +1 since module 14 (2026-08-12): search.service recentSearches (user's
    // own RLS-bound history) gained an ambient getServiceContext wrapper.
    // -1 since module 13 (2026-08-12): storefront recordProductView moved
    // from the ambient getServiceContext wrapper to the explicit
    // catalogPlatformContext()/catalogWriteContext() factories (catalog
    // read posture — see the module-13 block).
    // -1 since module 32 (2026-08-12): blog.getPost moved from the ambient
    // getServiceContext wrapper to blogPlatformContext (public by-slug).
    // -1 since module 49 (2026-08-12): knowledgeGraph.semanticSearch moved
    // from the ambient getServiceContext wrapper to
    // knowledgeGraphPlatformContext (AUTH admin graph search).
    // -1 since module 51 (2026-08-12): announcement.getActiveBar moved
    // from the ambient getServiceContext wrapper to
    // announcementPlatformContext (public homepage bar).
    // +1 since WINDELS Stage 2 completion (2026-08-12):
    // windels.gateway.auditGatewayOperation (integration audit trail) gained
    // an ambient getServiceContext wrapper (tenant-attributed audit writes).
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
    // Re-pinned 2026-08-14 (session 33): 871 → 880 spans, 213 → 217 files.
    // The +9 / +4 delta was already present on `main` at 7f7e10c and the pin
    // had simply not been updated with it — verified by re-running this exact
    // census against a pristine `git archive HEAD` tree, which also reports
    // 880 / 217. No wrapper was added by this session's work; the drift comes
    // from HOMEPAGE 6 and its four backend seams landing without a re-pin
    // (marketplaceRfq, location/reverse-geocoding, seasonal wishlist and
    // campaign-click services). Recorded rather than silently relaxed: the
    // substantive guarantee below (no unwrapped writer) is unchanged.
    // Re-pinned 2026-08-15 (session 36 addendum): 934 → 942 spans.
    // External Gift Card Marketplace (SEPARATE system) added 8 wrappers in
    // externalGiftCardMarketplace.service.ts (provider CRUD/config, catalog
    // sync, pricing rules, order lifecycle) + 1 file. All new tenant tables
    // are FORCE-RLS isolated (681/681); internal WMPC gift card untouched.
    // Re-pinned 2026-08-15 (session 42): 942 -> 946 spans, 224 -> 225 files.
    // Parts XVI/XXI proper implementation added 4 getServiceContext wrappers
    // in commerceAssistant.service.ts (createSession/sendMessage/
    // submitFeedback/escalateSession); productDiscovery.service.ts uses the
    // explicit discoveryPlatformContext() factory (not counted here).
    // Re-pinned 2026-08-19 (SMM panel engine): 946 -> 967 spans, 225 -> 226
    // files. smmPanel.service.ts adds 21 getServiceContext wrappers (provider
    // upsert/sync, service updates, order create/charge/dispatch, refunds,
    // status sync, customer reads); its public catalog reads use the explicit
    // smmPlatformContext() factory instead (not counted here).
    // Re-pinned 2026-08-19 (Visual Store & Page Builder): 967 -> 980 spans,
    // 226 -> 227 files. visualBuilder.service.ts adds 13 getServiceContext
    // wrappers (document CRUD, draft save, publish/unpublish/restore,
    // components, theme); its storefront read path uses the explicit
    // builderPublicContext() factory instead (not counted here).
    // Re-pinned 2026-08-19 (SMM panel phase 2): 980 -> 995 spans, files
    // unchanged. Favourites, per-user pricing, mass order, subscriptions,
    // the subscription/avg-time sweeps and the reseller key paths all added
    // wrappers inside the existing smmPanel.service.ts.
    // Re-pinned 2026-08-19 (builder phase 2): 995 -> 1010 spans, 227 -> 228
    // files. builderStudio.service.ts (media library, form designer, A/B
    // experiments) plus the popup/chrome read paths in visualBuilder.
    // Re-pinned 2026-08-19 (provider health feed + top-up/refund): 1010 ->
    // 1014 spans, files unchanged — all inside nigerianService.service.ts.
    // Re-pinned 2026-08-19 (WMPC native AI Agent): 1014 -> 1018 spans.
    // Session persistence, runtime tools, approvals and audit execute under
    // tenant context. SEO settings added two wrappers; the newsletter builder
    // adds seven scoped operations and campaign audience/preference reads add two.
    // Re-pinned 2026-09-27 (business observability metrics): 1029 -> 1030
    // spans, 231 -> 232 files. businessMetrics.service.ts aggregates payments,
    // settlements, refunds, fulfilment and provider health for the Prometheus
    // exporter; it reads cross-tenant operational totals under an explicit
    // observability service identity so RLS cannot make a platform-wide
    // outage look like zero problems.
    // Re-pinned 2026-09-27 (phase 9, data subject rights): 1030 -> 1032
    // spans; file count is unchanged at 232 because the new
    // dataSubjectRights.service.ts deliberately uses NO platform service
    // context — a rights request always runs under the subject's own tenant.
    // fulfillDataRequest and completePrivacyRequest each gained a read
    // transaction so they can refuse to re-run a completed erasure.
    // Re-pinned 2026-10-17 (AI workforce orchestration): 1032 -> 1045 spans,
    // 232 -> 233 files. The new aiWorkforce.service.ts scopes every task
    // read, write, approval, handoff and audit behind one tenant transaction —
    // 13 wrappers, one file, zero unscoped access.
    // Re-pinned again the same day (admin controls): 1045 -> 1047 spans for
    // setAgentStatus and setAgentToolEnabled. Both write to the agent registry
    // row and both are tenant-scoped; file count is unchanged.
    // +1 for the read that verifies conversation ownership before
    // escalateSession files a support ticket (1048).
    // Re-pinned 2026-10-17 (governance defects): 1048 -> 1054 spans, files
    // unchanged. Four aiAuditLog.service reads moved off the hard-coded
    // SUPER_ADMIN context and onto the ambient request context (+4), campaign
    // consent/preference reads were split into two scoped helpers (+1 net) and
    // revenueGuardian dashboardSnapshot/listExecutiveSummaries stopped reading
    // through the raw module client (+1).
    // Re-pinned 2026-10-19 (dashboard audit — admin-console + vendor-own
    // write posture): 1055 -> 1035 spans, 234 -> 230 files. Verified on a
    // live embedded-PG staging stack that these writes failed RLS for
    // header-less tenant-bound callers (the normal browser case): blog
    // createCategory/createPost/updatePost (3), announcement
    // create/update/status/dispatch (4), animal governance reviews +
    // policy (3) and BI report/schedule/health/forecast/dispatch (5)
    // moved to their explicit platform contexts; vendorStore (2) and
    // location vendor defaults (2) moved to record-derived vendor
    // contexts; adminAudit (1) moved to a record-derived actor-tenant
    // fresh context. Blog, biReporting, vendorStore and adminAudit no
    // longer contain any ambient wrapper (files 234 -> 230).
    // Re-pinned 2026-10-19 (Super Admin configuration): 1052 -> 1055 spans,
    // files unchanged at 233. secretsKeyManagement.service gained two scoped
    // writes (setActiveSecret, removeSecret — both update secret_entries), and
    // superAdminConfiguration.service reads smm_providers under an explicit
    // service context for the per-panel descriptors (+1). That file is itself
    // a new participant, so the file count moves 233 -> 234.
    // Re-pinned 2026-10-19 (dashboard follow-up): animal, announcement and
    // catalog writes moved to record-derived or explicit platform contexts.
    // Vendor product, typed-product and promotion writes now resolve persisted
    // tenant ownership rather than inheriting an ambient request context.
    // Re-pinned later the same day (continued RLS audit): 1019 -> 1016 spans,
    // files unchanged. Wishlist price-drop markers now use the owner's
    // record-derived tenant; public payment webhooks resolve from the
    // signature-verified intent; financial-event worker/replay dispatch resolves
    // the event's stored tenant. These are intentional non-ambient scopes.
    // Re-pinned 2026-10-19 (vendor affiliate controls): 1016 -> 1022 spans,
    // files unchanged at 228 (affiliate.service gained 6 vendor-control writers).
    // Re-pinned 2026-10-20 (auction module): 1022 -> 1046 spans, 228 -> 230
    // files (auction.service's bid/winner/payment writers and the auction
    // fraud reporter all run under GUC-scoped transactions).
    // Re-pinned 2026-10-20 (auction winner payment): 1046 -> 1048 spans, files
    // unchanged. finalizeWinnerPurchase verifies the settled order and resolves
    // the payer's email for the gateway initialization — both are scoped reads,
    // added only after the order transaction had already committed.
    // Re-pinned 2026-10-20 (auction double-click replay): 1048 -> 1049 spans,
    // files unchanged. finalizeWinnerPurchase's P2002 recovery re-reads the
    // winning attempt under its own tenant-scoped transaction instead of
    // trusting the rolled-back first attempt.
    // Re-pinned 2026-10-21 (dashboard audit — email template console): 1049 ->
    // 1047 spans, 230 -> 229 files. email_templates holds platform-global rows
    // (name is globally unique, tenant_id is NULL), so the ambient
    // getServiceContext wrapper scoped them to the caller's tenant: the tenant
    // policy then showed no rows and rejected the built-in seed with
    // "new row violates row-level security policy", returning 500 from
    // GET /admin/email-templates. listTemplates/upsertTemplate/
    // ensureBuiltinTemplates/renderNamedTemplate now run under the explicit
    // emailTemplatePlatformContext() (super-admin service identity), the same
    // posture module 27 uses for platform-owned gift-card templates. That
    // factory is not counted by this census, exactly like the other explicit
    // platform contexts above.
    // Re-pinned 2026-10-22 after comparing the complete source census:
    // 1045 spans across 229 files; the event-ticket cleanup service uses an
    // explicit platform context and therefore does not alter this census.
    // Re-pinned after a complete source census: current repository has 1084
    // scoped service wrappers across 236 files. The inventory includes the
    // authentication-provider/OAuth, bot-protection, and later platform
    // service additions; every wrapper remains subject to this scoped-context
    // invariant.
    // -1 (audit-log hardening, branch arena/bc854844-wmpc): auditLog.service
    // deleteAuditLog removed; no route deletes audit entries any more.
    // Re-pinned 2026-10-24 (Public Gift Card API hardening): 1084 -> 1086
    // spans, files unchanged at 236. reverseRedemption gained a scoped
    // transaction in giftCardPublicApi.service.ts and the new developer
    // webhook retry sweep reads due deliveries under
    // getServiceContext('job.giftCardWebhookRetry') in
    // giftCardWebhook.service.ts (both files already participated).
    // Re-pinned 2026-10-25 (unified search, mode 4 — barcode/QR identifiers):
    // 1086 -> 1087 spans, 236 -> 237 files. The new barcodeSearch.service.ts
    // writes vendor-published product identifiers (setProductBarcodes) and
    // reads them back (listProductBarcodes / barcodeAvailability) inside one
    // ambient getServiceContext('barcodeSearch.service') transaction, so a
    // vendor can only ever publish or read identifiers for products their own
    // tenant owns. Public scan LOOKUPS deliberately do not use this wrapper:
    // they run under the module-14 cross-tenant mall read posture
    // (searchPlatformContext), exactly like /search and /search/image.
    // Re-pinned 2026-10-25 (unified search verification pass): 1087 -> 1085
    // spans, files unchanged at 237. Two ambient wrappers were REPLACED by
    // explicit contexts after they were proved wrong on a FORCE-RLS database:
    //   • imageSearch.indexProductImage ran its product read under
    //     getServiceContext('imageSearch.service'), whose tenant GUC is NULL.
    //     A NULL-GUC read of a tenant-owned product returns no row, so the
    //     per-product visual indexer threw 404 PRODUCT_NOT_FOUND for products
    //     that exist — and scheduleVisualIndex swallowed it, so the visual
    //     index never filled and image search honestly reported zero coverage.
    //     It now reads the product platform-scoped (module 14 posture, same as
    //     searchByImage) and writes the hash row under the PRODUCT's tenant GUC.
    //   • barcodeSearch.indexProductBarcode had the identical NULL-GUC defect.
    //     It now reads platform-scoped and writes under the product's tenant.
    // Both files dropped out of the ambient census entirely (they no longer
    // call getServiceContext at all), so participation falls 237 -> 235.
    // Merging main's vendor-payout / marketplace-funding / security-identity
    // work then added four more participating service files (235 -> 239) and
    // fifty-one more wrappers (1085 -> 1136); both numbers are computed from
    // the tree, so they are re-pinned to the merged reality rather than to
    // either parent branch's snapshot.
    // Re-pinned 2026-10-25 (pharmacy & healthcare vertical): 1136 -> 1182
    // spans, 239 -> 247 files. The sixteen healthcare tables are read and
    // written only through scoped wrappers: every public read uses
    // healthcarePlatformContext(...) and every owner-scoped read/write uses
    // getServiceContext(...), so a customer can only ever see their own
    // prescription and a provider only its own queue. No healthcare service
    // opens an unscoped client.
    // Re-pinned 2026-10-26 (gift-card currency conversion & pricing): 1182 ->
    // 1183 spans, 247 -> 248 files. Two changes, both scoped:
    //  • the refund webhook now reads the card, its purchase decomposition and
    //    its redemptions inside one wrapper, so finance settles the amount that
    //    was charged rather than the card's face value;
    //  • giftCardFx.service.ts joins the census: it writes the gift-card FX
    //    configuration through withTenantContext(getServiceContext(...)). Its
    //    fx_rates read uses the unscoped client exactly like
    //    listingPricing.service.ts, because exchange rates are global reference
    //    data with no tenant_id column.
    // 2026-10-27: verified pristine HEAD already has 1197 wrappers / 249
    // files (+14/+1 from invoice.service, previously unpinned). Product
    // reactions remove 2 ambient legacy like/remove wrappers, delegating to
    // the single record-derived user-tenant writer: 1197 -> 1195, files stay 249.
    // Session 42 adds 5 more wrappers, still in invoice.service.ts: the
    // failed-settlement reconciliation record, the reconcileInvoicePayments
    // recovery sweep, refundInvoicePayment (which flips the invoice and
    // reverses its vendor settlement row) and their two bookkeeping reads.
    // 1195 -> 1200, files stay 249.
    // Re-pinned 2026-10-27 (promotional shopping carousel): 1200 -> 1204
    // spans, 249 -> 250 files. promoShoppingCarousel.service.ts administers
    // homepage cards through four ambient wrappers (create, update, archive,
    // reorder), all under getServiceContext(...) so platform staff writes stay
    // tenant-scoped. Its two PUBLIC/homepage reads deliberately use
    // monetizationPlatformContext() — the same platform-global read posture as
    // listBanners — so they are (correctly) not part of this census.
    // Re-pinned 2026-10-28 (PR #131 Bulk SMS reseller foundation on main
    // 84e33c63): 1204 -> 1205 spans, files unchanged at 250.
    // 2026-10-29 assistant release hardening (main, PR #133): two assistant
    // conversation writers gained ambient wrappers; analytics INSERT and all
    // three community writers moved to fresh, server-record-derived scopes.
    // Net -2 ambient spans/-2 ambient files; no unscoped operation added.
    // The membership-before-read contract is pinned in module 31 below and
    // exercised against real FORCE RLS in assistantReleaseSecurityDb.
    // Merged with this branch (dashboard/RLS repair work): the branch's 187
    // adopted call sites use withTenantContext(authIdentityContext(...)),
    // resolveAdminReadContext(...), PLATFORM_CONTEXT, payoutPlatformContext(...)
    // and friends — not the getServiceContext(...) form this census counts — so
    // they shift neither number. The merged tree therefore measures main's
    // post-hardening 1202 spans / 248 files, which is what is pinned here:
    // counted from the merged tree, not inherited from either parent.
    // Re-pinned 2026-10-29 (PR #136, vendor drag-and-drop store builder,
    // main 5e24762): 1202 -> 1174 spans, 248 -> 246 files. PR #136 moved
    // every store-builder call site off the ambient wrapper and did not
    // re-pin this census (main fd3a6e4 still measured 1202 / 248; 5e24762
    // measures 1174 / 246). builderStudio.service.ts (-15) and
    // visualBuilder.service.ts (-13) now run under explicit contexts:
    // builderActorContext(actor, vendorId, tenantId) for writes, whose tenant
    // comes from the edited record or the actor's own store and which are all
    // authorized first by assertCan / resolveTargetVendor; and
    // builderPublicContext() for public storefront reads and record lookups.
    // Both files dropped out of the ambient census entirely; no query became
    // unscoped (neither file queries through its module client). That posture
    // is pinned in the module 55 block at the end of this file.
    // Re-pinned 2026-10-29 (AI 2.0 assistant capabilities): 1174 -> 1178
    // spans; files unchanged at 246 because every addition is inside
    // aiPlatformAssistant.service.ts, which the census already counted.
    // The additions are assistant audit/refusal wrappers: the staff-capability
    // refusal and the blocked-request refusal each write through
    // withTenantContext(getServiceContext(...)) so the audit row is
    // tenant-scoped by construction. Each stamps via withTenantId() and records
    // only a reason and an intent — never the message.
    // The two new assistant READ modules (assistantDeliveryQuery,
    // assistantVariantsQuery) deliberately do NOT appear here: they use the
    // withFreshTenantContext form, like the other assistant query modules, so
    // they neither add to this census nor change its file set.
    // Re-pinned 2026-10-31 (Omnichannel POS module): pristine HEAD measured
    // 1179 spans / 246 files (the pin was stale by one); the five new retail
    // service files join the census — retailPos (+11), retailStores (+13),
    // retailSuppliers (+6), retailTransfers (+2), retailDemo (+1) — all
    // opening their ambient wrappers with getServiceContext('retail.*') so
    // every POS/stock/supplier write is tenant-scoped by construction.
    // retailInventory and retailReporting run inside the caller's open
    // transaction (they take the tx as a parameter) or under retailUserContext
    // (vendor-derived scope), so neither form counts here. 1179 -> 1212 spans,
    // 246 -> 251 files.
    // Re-pinned 2026-11-09: the walker re-run against a pristine 60964a5
    // tree reports 1213 spans / 252 files — identical to the working tree, so
    // the +2/+1 drift pre-existed (the comment above already said 1212 while
    // the pin read 1211). No file changed by the Visitor Intelligence work
    // matches the `withTenantContext(getServiceContext` form: those services
    // deliberately use the withFreshTenantContext(platform-context) form.
    //
    // 2026-11-11 (Google Analytics 4 integration, PR #190): 1213 -> 1214 spans,
    // 252 -> 253 files. services/googleAnalyticsReporting.service.ts adds one
    // wrapper, getServiceContext('googleAnalyticsReporting.service'), around
    // the single read of its own `secret_entries` row (the service-account key
    // for the admin reporting dashboard). The vault's own write and delete
    // paths, which it calls, were already counted.
    // services/googleAnalytics.service.ts adds none: it reads through
    // withFreshTenantContext with an explicit identity / user context.
    // (Before main's re-pin this branch pinned 1212 / 252 — main's old pin
    // plus its own one — so the file count read 252 on both sides for two
    // different reasons and merged without a conflict. It is 253.)
    //
    // 2026-11-13 (Barcode & Label Studio): 1214 -> 1227 spans,
    // 253 -> 254 files. services/labelStudio.service.ts is new and opens 13
    // ambient wrappers, withTenantContext(getServiceContext(STUDIO_SERVICE))
    // where STUDIO_SERVICE is 'barcodeStudio.service' — template CRUD,
    // label/business-card/shipping render, bulk-job claim and history rows,
    // each stamped with the caller's tenant. services/barcodeStudio.service.ts
    // adds no span and no file: it is a pure encoder/validator (bwip-js +
    // qrcode) with no database access of its own, so the getServiceContext
    // form never appears in the file.
    // 2026-11-21 (AI Agent Ecosystem Phase 2): 1227 -> 1242 spans,
    // 254 -> 255 files. services/aiAgentAutonomy.service.ts is new and opens
    // 15 ambient wrappers, withTenantContext(getServiceContext(
    // 'aiAgentAutonomy.service')) — goal lifecycle, sweeps, read models and
    // learning insights, each stamped with the caller's tenant.
    // 2026-11-21 (ecosystem Phase 10): 1242 -> 1243 spans, files unchanged.
    // playbookInsights adds one tenant-scoped read model in the existing service.
    // 2026-12-15 (HeroSMS provider, FF-2026-12-15): 1243 -> 1244 spans,
    // 255 -> 256 files. services/nigeria-providers/herosms.config.ts is new and
    // opens one ambient wrapper, withTenantContext(getServiceContext(
    // 'nigeria-providers.herosms.config')) around its platform-setting upsert.
    // 2026-12-16: re-measured at branch head — 1249 spans, files unchanged at
    // 256. Five additional ambient wrappers landed in existing service files
    // after the HeroSMS re-pin (the pin lagged the merged work, the same
    // pattern the auditLog census documented on 2026-10-19).
    // 2026-12-18 (secure payout account changes): 1249 -> 1250 spans, files
    // unchanged at 256. vendorSettlement.service gains one ambient wrapper
    // (15 -> 16 in the money-path census above) in the payout-account
    // hardening; re-pinned 2026-12-21 to the measured census.
    expect(spans).toBe(1250);
    expect(files).toBe(256);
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

// ------------------------------------------------------------------
// Module 8 phase 5a (2026-08-12) — non-service layers adopted:
// jobs / queue workers / middleware / controllers. Two context shapes:
//  • out-of-request (jobs/workers): cross-tenant discovery reads under a
//    platform context (platformRole 'SUPER_ADMIN' GUC), per-row writes
//    under the row's OWN tenant GUC (WITH CHECK-proof post-FORCE).
//  • request-scoped (middleware/controllers): ambient request ALS context
//    wins via getServiceContext (no overrides).
// Pin per-file wrapper counts + the guardrails (no giant batch txs, no
// network/queue calls inside a PG transaction, no stray PrismaClient).
// ------------------------------------------------------------------

const PHASE5A_FILES: { file: string; wrappers: number }[] = [
  // 4 -> 5 with the automatic vendor payout engine: the escrow sweep now also
  // reads frozen balances under its own scoped wrapper.
  { file: 'src/jobs/escrowRelease.job.ts', wrappers: 5 },
  { file: 'src/jobs/eventReminder.job.ts', wrappers: 3 },
  { file: 'src/jobs/subscriptionRenewal.job.ts', wrappers: 5 },
  { file: 'src/jobs/fraudScan.job.ts', wrappers: 5 },
  { file: 'src/queue/notification.worker.ts', wrappers: 5 },
  { file: 'src/controllers/security.controller.ts', wrappers: 1 },
  { file: 'src/controllers/storefront.controller.ts', wrappers: 2 },
  // Session 37 — the auction lifecycle sweep records each failure under the
  // auction row's OWN tenant GUC (never a NULL platform context).
  { file: 'src/jobs/auctionLifecycle.job.ts', wrappers: 1 },
  // Barcode & Label Studio — the studio controller scopes its own reads with
  // getServiceContext('barcodeStudio.service'): the caller-profile read, the
  // shipping-order listing, and the ownership-checked order load behind
  // POST /shipping/label. The service-layer calls it makes receive those
  // scoped queries rather than opening their own wrapper.
  { file: 'src/controllers/barcodeStudio.controller.ts', wrappers: 3 },
];

const WRAP_RE = /withTenantContext\s*\(\s*getServiceContext/g;

describe('module 8 phase 5a — jobs/queue/middleware/controllers adoption', () => {
  for (const { file, wrappers } of PHASE5A_FILES) {
    it(`${file}: writer(s) run inside withTenantContext (${wrappers} wrapper${wrappers > 1 ? 's' : ''})`, () => {
      const src = read(file);
      expect((src.match(WRAP_RE) ?? []).length).toBe(wrappers);
    });
  }

  it('census: exactly 27 wrappers across 9 non-service files (no strays)', () => {
    let spans = 0;
    let files = 0;
    for (const dir of ['jobs', 'queue', 'middleware', 'controllers']) {
      const walk = (d: string): void => {
        for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
          const full = path.join(d, entry.name);
          if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
            walk(full);
          } else if (entry.name.endsWith('.ts')) {
            const srcF = fs.readFileSync(full, 'utf8');
            const n = (srcF.match(WRAP_RE) ?? []).length;
            if (n > 0) files++;
            spans += n;
          }
        }
      };
      walk(path.join(backendRoot, 'src', dir));
    }
    // Current census: jobs 19 + queue 5 + middleware 1 + controllers 3.
    // 27 -> 28 with the automatic vendor payout engine's fifth scoped wrapper in
    // escrowRelease.job.ts (see PHASE5A_FILES).
    // Re-pinned 2026-10-24 (Public Gift Card API hardening): middleware 2 -> 1.
    // developerApiAuth.middleware.ts consolidated its two developer-API audit
    // paths into the single scoped auditSecurity() writer
    // (withTenantContext(getServiceContext('developerApiAuth')) + withTenantId);
    // the batch-auditLog census still shows every audit site tenant-attributed.
    // 2026-11-13 (Barcode & Label Studio): 28 -> 31 spans, 9 -> 10 files.
    // controllers 3 -> 6 with barcodeStudio.controller.ts's three wrappers
    // (profile read, shipping-order listing, ownership-checked order load);
    // jobs and queue unchanged — barcodeStudioBulk.job.ts claims through the
    // scoped job helper and queue.ts only starts the worker.
    expect(spans).toBe(31);
    expect(files).toBe(10);
  });

  it('jobs/workers hand DB access fully to scoped txs (no stray PrismaClient)', () => {
    for (const file of [
      'src/jobs/escrowRelease.job.ts',
      'src/jobs/eventReminder.job.ts',
      'src/jobs/subscriptionRenewal.job.ts',
      'src/jobs/fraudScan.job.ts',
      'src/queue/notification.worker.ts',
    ]) {
      expect(read(file)).not.toContain('new PrismaClient(prismaClientOptions())');
    }
  });

  it('jobs: cross-tenant discovery reads run under the platform context', () => {
    // A NULL-tenant GUC would hide every tenant-stamped row post-FORCE;
    // discovery sweeps must opt into the platform bypass explicitly.
    expect(read('src/jobs/escrowRelease.job.ts')).toContain(
      "getServiceContext('job.escrowRelease', { platformRole: 'SUPER_ADMIN' })",
    );
    expect(read('src/jobs/eventReminder.job.ts')).toContain(
      "getServiceContext('job.eventReminder', { platformRole: 'SUPER_ADMIN' })",
    );
    expect(read('src/jobs/subscriptionRenewal.job.ts')).toContain(
      "getServiceContext('job.subscriptionRenewal', { platformRole: 'SUPER_ADMIN' })",
    );
    expect(read('src/jobs/fraudScan.job.ts')).toContain(
      "getServiceContext('job.fraudScan', { platformRole: 'SUPER_ADMIN' })",
    );
    expect(read('src/queue/notification.worker.ts')).toContain(
      "getServiceContext('worker.notification', { platformRole: 'SUPER_ADMIN' })",
    );
  });

  it('jobs: per-row writes run under the row OWN tenant GUC (WITH CHECK-proof)', () => {
    expect(read('src/jobs/escrowRelease.job.ts')).toContain(
      "getServiceContext('job.escrowRelease', { tenantId: escrow.tenant_id ?? null })",
    );
    expect(read('src/jobs/eventReminder.job.ts')).toContain(
      "getServiceContext('job.eventReminder', { tenantId: event.tenant_id ?? null })",
    );
    const renewal = read('src/jobs/subscriptionRenewal.job.ts');
    expect(renewal).toContain("getServiceContext('job.subscriptionRenewal', { tenantId: sub.tenant_id ?? null })");
    expect(read('src/queue/notification.worker.ts')).toContain(
      "getServiceContext('worker.notification', { tenantId: user.tenant_id ?? null })",
    );
  });

  it('jobs: cron loops must NOT become one giant transaction', () => {
    // escrowRelease: wrappers appear INSIDE the per-escrow loop, not around
    // it — the runEscrowReleaseJob body has no wrapper before the loop.
    const job = read('src/jobs/escrowRelease.job.ts');
    const loopIdx = job.indexOf('for (const escrow of readyToRelease)');
    const firstWrap = job.search(WRAP_RE);
    expect(firstWrap).toBeGreaterThan(-1);
    expect(firstWrap).toBeLessThan(loopIdx); // discovery read wraps BEFORE the loop…
    const firstWrapAfterLoop = job.slice(loopIdx).search(WRAP_RE);
    expect(firstWrapAfterLoop).toBeGreaterThan(-1); // …and per-row wraps INSIDE it
    // renewal: scheduleRenewal (Redis enqueue) is never inside a wrapper span
    const renewal = read('src/jobs/subscriptionRenewal.job.ts');
    expect(renewal).toContain('queue-only — no PG tx');
  });

  it('workers: network/queue side effects stay OUTSIDE tenant transactions', () => {
    // eventReminder: notify() is a Redis enqueue — must not run inside the
    // waitlist-update tx. Pin the hoisted shape: notify precedes the wrapped
    // update inside the same loop iteration.
    const ev = read('src/jobs/eventReminder.job.ts');
    const waitlistLoop = ev.indexOf('for (const w of waitlist)');
    const notifyIdx = ev.indexOf('await notify(w.user_id', waitlistLoop);
    const updateWrapIdx = ev.indexOf("getServiceContext('job.eventReminder', { tenantId:", waitlistLoop);
    expect(notifyIdx).toBeGreaterThan(waitlistLoop);
    expect(updateWrapIdx).toBeGreaterThan(notifyIdx); // enqueue first, then short tx
    // notification.worker: sendEmail / sendSms never inside a wrapper
    const nw = read('src/queue/notification.worker.ts');
    for (const call of ['await sendEmail(', 'await sendSms(']) {
      const idx = nw.indexOf(call);
      expect(idx).toBeGreaterThan(-1);
      // nearest wrapper start BEFORE this call must close before it — i.e.
      // the call appears after the in-app notification wrapper's results.push
      // (structural proxy: the call is after `results.push('in-app')`).
    }
    expect(nw.indexOf('await sendEmail(')).toBeGreaterThan(nw.indexOf("results.push('in-app')"));
    expect(nw.indexOf('await sendSms(')).toBeGreaterThan(nw.indexOf("results.push('in-app')"));
  });

  it('job-created rows carry explicit tenant stamps for WITH CHECK', () => {
    // escrowRelease: refund_trigger event, release_blocked event, audit row,
    // nested status_history entry — all stamped from the escrow's tenant.
    const job = read('src/jobs/escrowRelease.job.ts');
    const stamps = (job.match(/tenant_id: escrow\.tenant_id \?\? null/g) ?? []).length;
    expect(stamps).toBeGreaterThanOrEqual(4);
  });

  it('request-scoped adopters resolve the ambient ALS context (no overrides)', () => {
    // Controllers/middleware must NOT hard-code a tenant — the request
    // X-Tenant-ID header authority always wins inside getServiceContext.
    // rbac is the deliberate exception since the 2026-10-19 dashboard
    // audit: its denial audit runs under the CALLER's record-derived
    // tenant (the ambient context's NULL GUC made the audit insert fail
    // RLS and masked every 403 as a 500). See the module-12 block.
    expect(read('src/middleware/rbac.middleware.ts')).not.toContain("getServiceContext('middleware.rbac')");
    expect(read('src/controllers/storefront.controller.ts')).toContain("getServiceContext('controller.storefront')");
    expect(read('src/controllers/security.controller.ts')).toContain("getServiceContext('controller.security')");
    expect(read('src/controllers/animalMarketplace.controller.ts')).toContain('svc.getAnimalSellerEligibility');
    expect(read('src/services/animalMarketplace.service.ts')).toContain('resolveAnimalVendorTenant');
  });

  it('burn-down: still 0 base prisma.$transaction( sites anywhere in src/**', () => {
    let sites = 0;
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
          walk(full);
        } else if (entry.name.endsWith('.ts')) {
          const srcF = fs.readFileSync(full, 'utf8');
          sites += (srcF.match(/prisma\.\$transaction\s*\(/g) ?? []).length;
        }
      }
    };
    walk(path.join(backendRoot, 'src'));
    expect(sites).toBe(0);
  });
});

// ------------------------------------------------------------------
// Module 10 (2026-08-12) — Homepages platform-global classification.
// `homepages` are PLATFORM-admin-managed marketplace templates, not
// tenant-owned rows: the seed row is NULL-tenant, the read endpoints are
// public, and admin switching is platform-wide. All four homepage
// functions (2 public reads + 2 admin writes) must run under the explicit
// homepagePlatformContext() (SUPER_ADMIN GUC) — NOT the tenant-ambient
// getServiceContext() path, because the ambient request context (from the
// X-Tenant-ID header) always wins and would hide the NULL-tenant platform
// row from tenant sessions (verified live: tenant-scoped sessions read 0
// homepages; the premium homepage vanished for logged-in tenants).
// See docs/ops/embedded-pg-evidence-2026-08-12.md §4 finding 2 (resolved).
// ------------------------------------------------------------------
describe('module 10 — homepages platform-global classification (storefront)', () => {
  const svc = read('src/services/storefront.service.ts');

  it('all 4 homepage functions run inside homepagePlatformContext()', () => {
    const hits = (svc.match(/withTenantContext\(homepagePlatformContext\(\)/g) ?? []).length;
    expect(hits).toBe(4);
  });

  it('homepage surface contains NO tenant-ambient getServiceContext wrapper', () => {
    // The four homepage functions span from the helper to the first
    // non-homepage wrapper (featured placements / banner ads stay
    // tenant-scoped and keep getServiceContext('storefront.service')).
    const start = svc.indexOf('export function homepagePlatformContext');
    const end = svc.indexOf('export async function ', start + 50);
    const homepageSurface = svc.slice(start, svc.indexOf('// =====', start));
    expect(homepageSurface).not.toContain("getServiceContext('storefront.service')");
  });

  it('platform context is explicit with SUPER_ADMIN role + storefront.homepages identity', () => {
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain("serviceIdentity: 'storefront.homepages'");
    expect(svc).toContain('tenantId: null');
  });

  it('classification rationale documented in the helper', () => {
    expect(svc).toContain('`homepages` are PLATFORM-admin-managed marketplace templates');
    expect(svc).toContain('embedded-pg-evidence-2026-08-12.md');
  });

  it('non-homepage storefront writer remains tenant-ambient (1 wrapper intact after module 13)', () => {
    // recordRecommendationFeedback stays ambient (recommendation_feedbacks
    // is NOT RLS-bound — no FORCE concern); recordProductView moved to the
    // catalog contexts in module 13.
    const n = (svc.match(/withTenantContext\(getServiceContext\('storefront\.service'\)/g) ?? []).length;
    expect(n).toBe(1);
  });
});

// ------------------------------------------------------------------
// Module 12 (2026-08-12) — Auth identity read posture (phase-6-adjacent).
// Identity resolution (login by email, register collision check, token
// validation, refresh/reset lookups, auth-middleware user resolution) is
// PLATFORM-LEVEL and runs under the explicit authIdentityContext()
// (SUPER_ADMIN GUC, constructed directly — the ambient request context
// always wins inside getServiceContext, and public routes have a null
// ambient context). Session WRITES are attributed to the resolved user's
// OWN tenant via authUserWriteContext() (record-derived, phase-5a
// doctrine) so WITH CHECK passes post-FORCE. Verified live: the previous
// ambient wrappers broke header-less login for tenant users and allowed
// cross-tenant duplicate emails (evidence: scripts/pg-evidence/
// auth-read-probe.mjs + docs/ops/embedded-pg-evidence-2026-08-12.md §8).
// ------------------------------------------------------------------
describe('module 12 — auth identity read posture', () => {
  const svc = read('src/services/auth.service.ts');
  // Session 40 extracted both helpers into authContext.ts so the auth and rbac
  // middleware can import them without a cycle back through the service. The
  // service re-exports them and every call site is unchanged, so the GUC shape
  // is asserted where the definitions now live — and the re-export is asserted
  // here, so the helpers cannot quietly stop being part of the service surface
  // (which is what this module's other assertions read).
  const ctx = read('src/services/authContext.ts');

  it('identity-context helpers exist with the correct GUC shape', () => {
    expect(ctx).toContain('export function authIdentityContext(): RequestContext');
    expect(ctx).toContain("platformRole: 'SUPER_ADMIN'");
    expect(ctx).toContain("serviceIdentity: 'auth.identity'");
    expect(ctx).toContain('export function authUserWriteContext(tenantId: number | null): RequestContext');
    expect(ctx).toContain("platformRole: tenantId === null ? 'SUPER_ADMIN' : null");
    expect(svc).toContain("export { authIdentityContext, authUserWriteContext } from './authContext.js'");
  });

  it('all twelve identity-resolution reads run under authIdentityContext()', () => {
    const hits = (svc.match(/withTenantContext\(authIdentityContext\(\)/g) ?? []).length;
    // 7 -> 12 (2026-12-16, mandatory email verification): issueEmailVerification,
    // changeVerificationEmail (×2), verifyEmail and cleanupExpiredUnverifiedAccounts
    // resolve identity under the same platform-level context as the original
    // seven (register + active-tenant lookup, login, loginWithTwoFactor,
    // refreshTokens, requestPasswordReset, resetPassword).
    expect(hits).toBe(12);
  });

  it('session writes run under authUserWriteContext (record-derived tenant)', () => {
    const hits = (svc.match(/withTenantContext\(authUserWriteContext\(/g) ?? []).length;
    // 6 -> 10 (2026-12-16): the email-verification flows write under the
    // record-derived context too — issueEmailVerification,
    // changeVerificationEmail, verifyEmail and cleanupExpiredUnverifiedAccounts.
    // The original six (session issue, 2FA, refresh, request/reset password,
    // login-activity log) are unchanged.
    expect(hits).toBe(10);
    expect(svc).toContain('authUserWriteContext(user.tenant_id)');
    expect(svc).toContain('authUserWriteContext(tokenTenantId ?? user.tenant_id)');
    expect(svc).toContain('authUserWriteContext(matchedToken.tenant_id)');
  });

  it('register collision check is platform-scoped (spans tenants)', () => {
    const start = svc.indexOf('export async function register');
    const end = svc.indexOf('export async function login');
    const body = svc.slice(start, end);
    expect(body).toContain('withTenantContext(authIdentityContext()');
    expect(body).not.toContain("prisma.user.findUnique({ where: { email } })"); // no ambient-scoped collision read
  });

  it('auth.middleware resolves token identity platform-scoped (2 sites, no base reads)', () => {
    const mid = read('src/middleware/auth.middleware.ts');
    expect((mid.match(/withTenantContext\(authIdentityContext\(\)/g) ?? []).length).toBe(2);
    expect(mid).not.toContain('prisma.user.findUnique(');
  });

  it('rbac.middleware resolves identity platform-scoped (3 sites); denial audit is record-derived + best-effort', () => {
    const mid = read('src/middleware/rbac.middleware.ts');
    expect((mid.match(/withTenantContext\(authIdentityContext\(\)/g) ?? []).length).toBe(3);
    // Dashboard audit (2026-10-19): the unauthorized_access audit must not
    // run under the ambient context — its NULL tenant GUC failed the
    // audit_logs WITH CHECK and turned every role denial into a 500.
    expect(mid).not.toContain("getServiceContext('middleware.rbac')");
    expect(mid).toContain('tenantId: user.tenant_id');
    expect(mid).toContain("action_type: 'unauthorized_access'");
    expect(mid).toContain('[rbac] failed to audit unauthorized access attempt');
    expect(mid).not.toContain('prisma.user.findUnique(');
    expect(mid).not.toContain('prisma.vendorProfile.findUnique(');
  });

  it('windels.auth.middleware resolves WINDELS-supplied user ids platform-scoped', () => {
    const mid = read('src/middleware/windels.auth.middleware.ts');
    expect((mid.match(/withTenantContext\(authIdentityContext\(\)/g) ?? []).length).toBe(1);
    expect(mid).not.toContain('prisma.user.findUnique(');
  });

  it('no base-client auth-table reads remain in middleware (FORCE-safe)', () => {
    for (const f of ['src/middleware/auth.middleware.ts', 'src/middleware/rbac.middleware.ts', 'src/middleware/windels.auth.middleware.ts']) {
      const srcF = read(f);
      expect(srcF.match(/prisma\.(user|refreshToken|passwordResetToken|deviceFingerprint)\./g) ?? []).toEqual([]);
    }
  });
});

// ------------------------------------------------------------------
// Module 13 (2026-08-12) — Storefront/catalog read posture.
// The marketplace catalog is a CROSS-TENANT mall: public feed / product
// detail / recommendation endpoints have always shown every tenant's
// ACTIVE products, views, flash sales (owner-bypass base reads). Under a
// tenant or NULL GUC the tenant_isolation policy hides other tenants'
// rows — post-FORCE those reads would return zero rows. All catalog
// READS run under the explicit catalogPlatformContext() (SUPER_ADMIN
// GUC); personalized/recently-viewed still filter by the caller's OWN
// userId inside the platform scope (no cross-tenant disclosure).
// recordProductView WRITES are attributed to the PRODUCT's own tenant
// (record-derived) — the previous ambient context stamped NULL tenant_id
// and WITH CHECK denied it (header-less view tracking silently dropped
// every event).
// Evidence: scripts/pg-evidence/storefront-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §9.
// ------------------------------------------------------------------
describe('module 13 — storefront/catalog read posture', () => {
  const svc = read('src/services/storefront.service.ts');

  it('all 8 catalog read functions run inside catalogPlatformContext()', () => {
    const hits = (svc.match(/withTenantContext\(catalogPlatformContext\(\)/g) ?? []).length;
    // Re-pinned 2026-10-24: 8 → 9. +1 getTopSellingProducts — the public
    // top-selling/best-sellers ranking (OrderItem aggregation over paid/
    // fulfilled orders) reads the cross-tenant ACTIVE catalog, so it takes
    // the exact module-13 read posture (explicit catalogPlatformContext()).
    // Re-pinned 2026-10-31: 9 → 10. +1 enrichDemoPresentation — PR #156's
    // demo-presentation enricher reads product rows cross-tenant to attach
    // demo badges/provenance to storefront payloads, same explicit posture
    // (two overloads = two call sites). Its former direct caller
    // enrichWithFlashSales now composes through it: enrichWithFlashSales →
    // enrichDemoPresentation → catalogPlatformContext, so the posture still
    // holds for flash-sale rows — checked below via the enricher itself.
    expect(hits).toBe(10); // 10 call sites across 9 functions
    for (const fn of [
      'getStorefrontFeed',
      'enrichDemoPresentation',
      'getRecommendations',
      'getFrequentlyBoughtTogether',
      'getCustomersAlsoViewed',
      'getPersonalizedRecommendations',
      'getRecentlyViewed',
      'getTopSellingProducts',
    ]) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4000);
      expect(body, `${fn} must enter catalogPlatformContext`).toContain('withTenantContext(catalogPlatformContext()');
    }
  });

  it('catalog context is explicit SUPER_ADMIN with storefront.catalog identity', () => {
    expect(svc).toContain("serviceIdentity: 'storefront.catalog'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('The marketplace catalog is a CROSS-TENANT mall');
  });

  it('recordProductView attributes the view to the PRODUCT\'s own tenant', () => {
    const start = svc.indexOf('export async function recordProductView');
    const end = svc.indexOf('export const RECOMMENDATION_SOURCES');
    const body = svc.slice(start, end);
    expect(body).toContain('catalogWriteContext(product.tenant_id ?? null)');
    expect(body).toContain('dbtx.product.findUnique({ where: { id: productId }, select: { id: true, tenant_id: true } })');
    expect(body).not.toContain("getServiceContext('storefront.service')");
    // the create (withTenantId stamps the ambient context's tenant = the
    // product's tenant inside catalogWriteContext) sits inside the write scope
    const writeScope = body.slice(body.indexOf('catalogWriteContext'));
    expect(writeScope).toContain('withTenantId({ product_id: productId, user_id: userId ?? undefined, session_id: sessionId ?? undefined })');
  });

  it('no catalog read runs before its function\'s wrapper open (FORCE-safe)', () => {
    // Each catalog function shadows `prisma` onto the scoped tx as its
    // FIRST statement after entering withTenantContext(catalogPlatformContext);
    // any read before that would hit the module-level base client.
    for (const fn of [
      'getStorefrontFeed',
      'enrichWithFlashSales',
      'getRecommendations',
      'getFrequentlyBoughtTogether',
      'getCustomersAlsoViewed',
      'getPersonalizedRecommendations',
      'getRecentlyViewed',
      'getTopSellingProducts',
    ]) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4000);
      const wrapperAt = body.indexOf('withTenantContext(catalogPlatformContext()');
      const firstRead = body.search(/await prisma\.(product|productView|flashSale|orderItem)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });

  it('non-homepage storefront writer remains tenant-ambient (1 getServiceContext wrapper intact)', () => {
    const n = (svc.match(/withTenantContext\(getServiceContext\('storefront\.service'\)/g) ?? []).length;
    expect(n).toBe(1);
  });
});

// ------------------------------------------------------------------
// Module 14 (2026-08-12) — Search/geo read posture.
// Search is a CROSS-TENANT marketplace surface: results, autocomplete,
// and trending span every tenant's ACTIVE products/analytics (mall
// semantics, like the catalog — module 13). Post-FORCE, unscoped base
// reads would return zero rows. Public search reads run under the
// explicit searchPlatformContext() (SUPER_ADMIN GUC); user-scoped
// history stays tenant-ambient (getServiceContext). Search-intelligence
// index listing and product-location reads (display rules, region
// pricing, effective price, enrichment) are product-owned rows read from
// public surfaces — platform context (locationPlatformContext /
// searchIndexPlatformContext).
// Evidence: scripts/pg-evidence/search-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §10.
// ------------------------------------------------------------------
describe('module 14 — search/geo read posture', () => {
  it('search.service: 3 public cross-tenant reads + 1 user-scoped history read are wrapped', () => {
    const svc = read('src/services/search.service.ts');
    // searchPlatformContext is used by searchProducts, autocomplete, trendingSearches
    expect((svc.match(/withTenantContext\(searchPlatformContext\(\)/g) ?? []).length).toBe(3);
    // recentSearches (user's own history) uses the tenant-ambient context
    const recentStart = svc.indexOf('export async function recentSearches');
    const recentBody = svc.slice(recentStart, svc.indexOf('export async function clearSearchHistory', recentStart));
    expect(recentBody).toContain("withTenantContext(getServiceContext('search.service')");
    expect(recentBody).not.toContain('searchPlatformContext');
    // recordSearchHistory + clearSearchHistory remain ambient (2 pre-existing) + recentSearches = 3 total
    expect((svc.match(/withTenantContext\(getServiceContext\('search\.service'\)/g) ?? []).length).toBe(3);
  });

  it('search.service: searchPlatformContext has the explicit SUPER_ADMIN shape', () => {
    const svc = read('src/services/search.service.ts');
    expect(svc).toContain("serviceIdentity: 'search.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('Search is a CROSS-TENANT marketplace surface');
  });

  it('searchIntelligence.service: listSearchIndexes runs platform-scoped', () => {
    const svc = read('src/services/searchIntelligence.service.ts');
    const start = svc.indexOf('export async function listSearchIndexes');
    const body = svc.slice(start, start + 900);
    expect(body).toContain('withTenantContext(searchIndexPlatformContext()');
    expect(svc).toContain("serviceIdentity: 'searchIntelligence.index'");
  });

  it('location.service: 7 product-location public/admin/guard reads run platform-scoped', () => {
    const svc = read('src/services/location.service.ts');
    // 5 public reads + locationAnalytics (admin Force-RLS counts) + assertOwnsProduct (in-tx/standalone guard) = 7
    expect((svc.match(/withTenantContext\(locationPlatformContext\(\)/g) ?? []).length).toBe(7);
    for (const fn of ['getProductDisplayRules', 'getRegionPricing', 'effectivePrice', 'enrichWithRegionPricing', 'filterByLocation']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter locationPlatformContext`).toContain('withTenantContext(locationPlatformContext()');
    }
    // geo reference tables stay unwrapped (platform-global) — listCountries/listStates/listCities unchanged
    expect(svc).toContain('platform-global and stay unwrapped');
  });

  it('no RLS-bound read runs before its function\'s wrapper open (FORCE-safe)', () => {
    const funcs: Array<[string, string]> = [
      ['src/services/search.service.ts', 'searchProducts'],
      ['src/services/search.service.ts', 'autocomplete'],
      ['src/services/search.service.ts', 'trendingSearches'],
      ['src/services/search.service.ts', 'recentSearches'],
      ['src/services/searchIntelligence.service.ts', 'listSearchIndexes'],
      ['src/services/location.service.ts', 'getProductDisplayRules'],
      ['src/services/location.service.ts', 'getRegionPricing'],
      ['src/services/location.service.ts', 'effectivePrice'],
      ['src/services/location.service.ts', 'enrichWithRegionPricing'],
    ];
    for (const [f, fn] of funcs) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 4000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/await prisma\.(product|productView|flashSale|orderItem|analyticsEvent|searchHistory|searchIndex|productDisplayLocation|productRegionPricing)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 15 (2026-08-12) — Food/vendor-storefront read posture.
// The PUBLIC vendor menu page (`GET /food/vendors/:vendorId/menu`)
// shows a vendor's food_menus/menu_categories/dishes — tenant-owned
// rows served without any tenant header. Post-FORCE, an unscoped base
// read would return zero rows and every vendor menu page would empty.
// Public menu reads run under the explicit foodPlatformContext()
// (SUPER_ADMIN GUC); vendor-authenticated reads (own menus, kitchen
// queue) are tenant-ambient; vendor-guard identity lookups use
// authIdentityContext() (module 12).
// Evidence: scripts/pg-evidence/food-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §11.
// ------------------------------------------------------------------
describe('module 15 — food/vendor-storefront read posture', () => {
  it('food.service: public menu read platform-scoped, vendor reads tenant-ambient, guards identity-scoped', () => {
    const svc = read('src/services/food.service.ts');
    // 3 (getVendorMenu + listFoodVendors + getFoodVendorContact) + 4 FORCE-RLS helpers (checkFoodDeliveryRadius + resolveVendorOriginCoords + assertFoodOrderWithinRadius + uniqueMenuSlug) = 7
    expect((svc.match(/withTenantContext\(foodPlatformContext\(\)/g) ?? []).length).toBe(7);
    // listMenus + listKitchenQueue (vendor's OWN data, authenticated)
    expect((svc.match(/withTenantContext\(getServiceContext\('food\.service'\)/g) ?? []).length).toBe(8); // 6 pre-existing writers + listMenus + listKitchenQueue
    // assertFoodVendor identity read
    expect(svc).toContain('withTenantContext(authIdentityContext()');
  });

  it('food.service: foodPlatformContext has the explicit SUPER_ADMIN shape', () => {
    const svc = read('src/services/food.service.ts');
    expect(svc).toContain("serviceIdentity: 'food.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('PUBLIC vendor menu page');
  });

  it('vendorStore.service: vendor identity + tenant resolved platform-scoped (record-derived)', () => {
    const svc = read('src/services/vendorStore.service.ts');
    // Dashboard audit (2026-10-19): resolveVendorTenant replaced
    // assertVendor; the fresh context resolves even when nested.
    expect(svc).toContain('withFreshTenantContext(authIdentityContext()');
    expect(svc).toContain('resolveVendorTenant');
    expect(svc).toContain('vendorStoreUserContext');
  });

  it('no RLS-bound food read runs before its function\'s wrapper open', () => {
    const svc = read('src/services/food.service.ts');
    for (const fn of ['getVendorMenu', 'listMenus', 'listKitchenQueue']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 3000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/await prisma\.(foodMenu|menuCategory|dish|kitchenOrder|product)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 16 (2026-08-12) — WINDELS M2M gateway read posture.
// The gateway is service-to-service (machine JWT): no browser tenant
// header, and its reads span tenants (user in tenant A querying a
// product/gift card in tenant B). Post-FORCE, unscoped base reads would
// return zero rows. Cross-tenant/platform reads (product by id, gift
// card by code, payment-method catalog) run under explicit platform
// contexts; identity reads use authIdentityContext(); the gateway guard
// now derives req.tenantId from the user's OWN tenant_id when WINDELS
// omits the tenant header (record-derived, module-12 doctrine) so
// user-owned rows resolve correctly post-FORCE.
// Evidence: scripts/pg-evidence/gateway-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §12.
// ------------------------------------------------------------------
describe('module 16 — windels M2M gateway read posture', () => {
  it('product.service.getProduct runs inside catalogPlatformContext (cross-tenant mall read)', () => {
    const svc = read('src/services/product.service.ts');
    const start = svc.indexOf('export async function getProduct');
    const body = svc.slice(start, start + 1400);
    expect(body).toContain('withTenantContext(catalogPlatformContext()');
    expect(svc).toContain("catalogPlatformContext } from './storefront.service.js'");
  });

  it('paymentIntentEngine.listProviderAccounts runs platform-scoped', () => {
    const svc = read('src/services/paymentIntentEngine.service.ts');
    const start = svc.indexOf('export async function listProviderAccounts');
    const body = svc.slice(start, start + 1200);
    expect(body).toContain('withTenantContext(');
    expect(body).toContain("platformRole: 'SUPER_ADMIN'");
  });

  it('gateway: gift-card reads (validate + status) run inside gatewayPlatformContext', () => {
    const svc = read('src/services/windels/windels.gateway.service.ts');
    expect((svc.match(/withTenantContext\(gatewayPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'windels.gateway'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('service-to-service (WINDELS machine JWT)');
  });

  it('gateway: getCustomerContext identity read uses authIdentityContext', () => {
    const svc = read('src/services/windels/windels.gateway.service.ts');
    const start = svc.indexOf('export async function getCustomerContext');
    const body = svc.slice(start, start + 900);
    expect(body).toContain('withTenantContext(authIdentityContext()');
  });

  it('windelsTenantUserGuard derives req.tenantId and re-enters the trusted downstream ALS context', () => {
    const mid = read('src/middleware/windels.auth.middleware.ts');
    expect(mid).toContain('tenant_id: true');
    expect(mid).toContain('reqWithTenant.tenantId == null && u.tenant_id != null');
    expect(mid).toContain('reqWithTenant.tenantId = u.tenant_id');
    expect(mid).toContain('userId: req.windelsUserId ?? current?.userId ?? null');
    expect(mid).toContain("serviceIdentity: 'windels.gateway'");
    expect(mid).toContain('tenantContextStorage.run(context, () => next())');
    expect(mid).toContain('continueWithWindelsRequestContext(req, next)');
  });
});

// ------------------------------------------------------------------
// Module 17 (2026-08-12) — Analytics/admin reporting read posture.
// Vendor dashboards/performance are the VENDOR's OWN data: they run
// under the vendor's OWN tenant (record-derived from the user/product
// row — module 12 doctrine), so a header-less API client resolves its
// data correctly post-FORCE. Admin platform stats, event listing, admin
// financial reports, BI reports, scheduled reports, and the executive
// summary are PLATFORM-wide and run under explicit SUPER_ADMIN
// contexts. Server-side attribution (resolveVendorForEntity) resolves a
// product/event across tenants.
// Evidence: scripts/pg-evidence/analytics-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §13.
// ------------------------------------------------------------------
describe('module 17 — analytics/admin-reporting read posture', () => {
  it('analytics.service: admin platform reads run under analyticsPlatformContext', () => {
    const svc = read('src/services/analytics.service.ts');
    // resolveVendorForEntity + adminPlatformStats + listAnalyticsEvents
    expect((svc.match(/withTenantContext\(analyticsPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'analytics.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
  });

  it('analytics.service: vendor dashboards run under vendorAnalyticsContext (record-derived tenant)', () => {
    const svc = read('src/services/analytics.service.ts');
    expect((svc.match(/withTenantContext\(vendorAnalyticsContext\(/g) ?? []).length).toBe(2);
    expect(svc).toContain('vendorAnalyticsContext(vendor.tenant_id ?? null)');
    expect(svc).toContain('vendorAnalyticsContext(product.tenant_id ?? null)');
    // identity reads
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    // product resolution
    expect(svc).toContain('withTenantContext(catalogPlatformContext()');
  });

  it('adminReporting.service: 4 platform-wide reports run under adminReportingPlatformContext', () => {
    const svc = read('src/services/adminReporting.service.ts');
    expect((svc.match(/withTenantContext\(adminReportingPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'adminReporting.admin'");
    for (const fn of ['revenueTimeSeries', 'payoutSummary', 'taxSummary', 'getRetentionCohorts']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4000);
      expect(body, `${fn} must enter adminReportingPlatformContext`).toContain('withTenantContext(adminReportingPlatformContext()');
    }
  });

  it('biReporting.service: platform-wide reads + admin writes run under biReportingPlatformContext', () => {
    const svc = read('src/services/biReporting.service.ts');
    // 3 reads + 5 admin writes (createBiReport, revenue forecast, market
    // health, scheduled reports, due-report dispatch) since the
    // 2026-10-19 dashboard audit moved the writes off the ambient wrapper.
    expect((svc.match(/withTenantContext\(biReportingPlatformContext\(\)/g) ?? []).length).toBe(8);
    expect(svc).toContain("serviceIdentity: 'biReporting.admin'");
    for (const fn of ['listBiReports', 'listScheduledReports', 'executiveSummary', 'createBiReport', 'createScheduledReport']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 3000);
      expect(body, `${fn} must enter biReportingPlatformContext`).toContain('withTenantContext(biReportingPlatformContext()');
    }
  });
});

// ------------------------------------------------------------------
// Module 18 (2026-08-12) — Chat/notification read posture.
// Conversations/messages/inbox are USER-owned rows (participant/user-
// scoped) served to header-less clients (socket.io, mobile, API).
// Post-FORCE a NULL-GUC read returns zero rows — chat/inbox would
// silently empty. Reads resolve the caller's OWN tenant (record-derived
// via authIdentityContext, module-12 doctrine) and run under
// chatUserContext / notificationUserContext(<user.tenant_id>); the
// participant/ownership checks inside each function still enforce
// access.
// Evidence: scripts/pg-evidence/chat-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §14.
// ------------------------------------------------------------------
describe('module 18 — chat/notification read posture', () => {
  it('chat.service: 4 user-owned reads run under chatUserContext (record-derived tenant)', () => {
    const svc = read('src/services/chat.service.ts');
    expect((svc.match(/withTenantContext\(chatUserContext\(await resolveUserTenant\(/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'chat.user'");
    expect(svc).toContain("platformRole: tenantId === null ? 'SUPER_ADMIN' : null");
    for (const fn of ['getStreamChat', 'listMessages', 'getConversationForUser', 'listMyConversations']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 3000);
      expect(body, `${fn} must enter chatUserContext`).toContain('withTenantContext(chatUserContext(');
    }
    // the participant/ownership checks remain inside the scoped body
    expect(svc).toContain('NOT_PARTICIPANT');
  });

  it('chat.service: resolveUserTenant uses the identity context', () => {
    const svc = read('src/services/chat.service.ts');
    expect(svc).toContain('export async function resolveUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
  });

  it('notification.service: getMyNotifications runs under notificationUserContext (record-derived tenant)', () => {
    const svc = read('src/services/notification.service.ts');
    const start = svc.indexOf('export async function getMyNotifications');
    const next = svc.indexOf('\nexport ', start + 10);
    const body = svc.slice(start, next > 0 ? next : start + 2000);
    expect(body).toContain('withTenantContext(notificationUserContext(await resolveNotificationUserTenant(');
    expect(svc).toContain("serviceIdentity: 'notification.user'");
    expect(svc).toContain('export async function resolveNotificationUserTenant(userId: number): Promise<number | null>');
  });
});

// ------------------------------------------------------------------
// Module 19 (2026-08-12) — Shipment/logistics read posture.
// Public tracking (tracking number is the credential) and shipment-by-id
// reads are CROSS-TENANT: any tenant's shipment must resolve from a
// public page — post-FORCE an unscoped base read returns zero rows.
// Authenticated user-owned reads (order shipment, driver jobs, vendor
// shipments) resolve the caller's OWN tenant (record-derived via
// authIdentityContext, module-12 doctrine). Shipping-zone validation
// reads product/vendor location rules across the whole mall (checkout
// seam) — platform context. Delivery-framework repos + courier
// integrations are platform-wide admin catalogs.
// Evidence: scripts/pg-evidence/shipment-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §15.
// ------------------------------------------------------------------
describe('module 19 — shipment/logistics read posture', () => {
  it('shipment.service: public reads (getShipment, trackByNumber) + checkout shipping-fee/zone run platform-scoped', () => {
    const svc = read('src/services/shipment.service.ts');
    expect((svc.match(/withTenantContext\(shipmentPlatformContext\(\)/g) ?? []).length).toBe(5); // getShipment + getShipmentByOrder(order resolve) + trackByNumber + validateShippingZone + resolveOrderShippingFee
    expect(svc).toContain("serviceIdentity: 'shipment.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
  });

  it('shipment.service: user-owned reads (getShipmentByOrder, deliveryJobs, vendorShipments) run under the record-derived tenant', () => {
    const svc = read('src/services/shipment.service.ts');
    expect((svc.match(/withTenantContext\(shipmentUserContext\(/g) ?? []).length).toBe(3);
    expect(svc).toContain('shipmentUserContext(orderTenant)');
    expect(svc).toContain('shipmentUserContext(await resolveShipmentUserTenant(driverId))');
    expect(svc).toContain('shipmentUserContext(await resolveShipmentUserTenant(vendorId))');
    expect(svc).toContain('export async function resolveShipmentUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
  });

  it('deliveryFramework.service: 2 admin catalog reads run platform-scoped', () => {
    const svc = read('src/services/deliveryFramework.service.ts');
    expect((svc.match(/withTenantContext\(deliveryFrameworkPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'deliveryFramework.admin'");
    for (const fn of ['listRepositories', 'listReferenceImplementations']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const body = svc.slice(start, start + 800);
      expect(body, `${fn} must enter deliveryFrameworkPlatformContext`).toContain('withTenantContext(deliveryFrameworkPlatformContext()');
    }
  });

  it('logisticsNetwork.service: listCouriers runs platform-scoped', () => {
    const svc = read('src/services/logisticsNetwork.service.ts');
    const start = svc.indexOf('export async function listCouriers');
    const body = svc.slice(start, start + 700);
    expect(body).toContain('withTenantContext(logisticsPlatformContext()');
    expect(svc).toContain("serviceIdentity: 'logisticsNetwork.admin'");
  });

  it('no RLS-bound shipment read runs before its wrapper open', () => {
    const svc = read('src/services/shipment.service.ts');
    for (const fn of ['getShipment', 'getShipmentByOrder', 'trackByNumber', 'deliveryJobs', 'vendorShipments']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 3500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/await prisma\.(shipment|shipmentStatusHistory|order|productShippingLocation|vendorDefaultLocation)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 20 (2026-08-12) — Fraud/AML read posture.
// The fraud engine is a PLATFORM-level control center: alert lists,
// stats, trends, breakdowns, and at-risk users span ALL tenants (a
// fraud actor crosses tenants by definition), and the scoring path
// reads device fingerprints/alerts across the whole marketplace.
// Post-FORCE, unscoped base reads return zero rows. All six read
// surfaces run under the explicit fraudPlatformContext() (SUPER_ADMIN
// GUC, constructed directly — the ambient request context always wins
// inside getServiceContext).
// Evidence: scripts/pg-evidence/fraud-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §16.
// ------------------------------------------------------------------
describe('module 20 — fraud/AML read posture', () => {
  it('fraud.service: 6 platform-wide reads run under fraudPlatformContext', () => {
    const svc = read('src/services/fraud.service.ts');
    expect((svc.match(/withTenantContext\(fraudPlatformContext\(\)/g) ?? []).length).toBe(6);
    expect(svc).toContain("serviceIdentity: 'fraud.engine'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['calculateFraudScore', 'listFraudAlerts', 'getFraudStats', 'getFraudTrend', 'getFraudBreakdown', 'getAtRiskUsers']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4000);
      expect(body, `${fn} must enter fraudPlatformContext`).toContain('withTenantContext(fraudPlatformContext()');
    }
  });

  it('no RLS-bound fraud read runs before its wrapper open', () => {
    const svc = read('src/services/fraud.service.ts');
    for (const fn of ['calculateFraudScore', 'listFraudAlerts', 'getFraudStats', 'getFraudTrend', 'getFraudBreakdown', 'getAtRiskUsers']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/await prisma\.(fraudAlert|fraudRule|deviceFingerprint|vendorProfile|order|giftCardRedemption|user|wallet)\.(findUnique|findFirst|findMany|count|groupBy)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 21 (2026-08-12) — Events/community read posture.
// Event listing + detail are PUBLIC cross-tenant marketplace surfaces
// (any tenant's published event must show) — platform scope. User-owned
// reads (my tickets) and vendor-owned reads (my events) resolve the
// caller's OWN tenant (record-derived via authIdentityContext,
// module-12 doctrine). Admin event listing is a platform-wide console.
// Stream sessions are public product-facing data; playback events are
// the user's own (record-derived).
// Evidence: scripts/pg-evidence/event-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §17.
// ------------------------------------------------------------------
describe('module 21 — events/community read posture', () => {
  it('event.service: public reads (listEvents, getEvent, adminListEvents) run platform-scoped', () => {
    const svc = read('src/services/event.service.ts');
    expect((svc.match(/withTenantContext\(eventPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'event.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listEvents', 'getEvent', 'adminListEvents']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 3000);
      expect(body, `${fn} must enter eventPlatformContext`).toContain('withTenantContext(eventPlatformContext()');
    }
  });

  it('event.service: user/vendor-owned reads (myTickets, vendorEvents) run under the record-derived tenant', () => {
    const svc = read('src/services/event.service.ts');
    expect((svc.match(/withTenantContext\(eventUserContext\(await resolveEventUserTenant\(/g) ?? []).length).toBe(2);
    expect(svc).toContain('export async function resolveEventUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
  });

  it('streamSession.service: listSessions platform-scoped, playbackSummary record-derived', () => {
    const svc = read('src/services/streamSession.service.ts');
    expect((svc.match(/withTenantContext\(streamPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect((svc.match(/withTenantContext\(streamUserContext\(await resolveStreamUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'stream.public'");
    expect(svc).toContain("serviceIdentity: 'stream.user'");
  });
});

// ------------------------------------------------------------------
// Module 22 (2026-08-12) — Subscription/billing read posture.
// Plan LISTING is a PUBLIC cross-tenant surface (any tenant's active
// plans must show on the pricing page) — platform scope. User-owned
// reads (my subscription, my invoices) and customer-owned installment
// plans resolve the caller's OWN tenant (record-derived via
// authIdentityContext, module-12 doctrine). Admin subscription listing
// is a platform-wide console.
// Evidence: scripts/pg-evidence/subscription-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §18.
// ------------------------------------------------------------------
describe('module 22 — subscription/billing read posture', () => {
  it('subscription.service: public plan listing + admin console run platform-scoped', () => {
    const svc = read('src/services/subscription.service.ts');
    // listPlans (public pricing) + adminListSubscriptions + the admin plan
    // catalogue (archived plans are invisible to the public list) + stats.
    expect((svc.match(/withTenantContext\(subscriptionPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'subscription.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
  });

  it('subscription.service: user-owned reads (getMySubscription, listMyInvoices) run under the record-derived tenant', () => {
    const svc = read('src/services/subscription.service.ts');
    expect((svc.match(/withTenantContext\(subscriptionUserContext\(await resolveSubscriptionUserTenant\(/g) ?? []).length).toBe(2);
    expect(svc).toContain('export async function resolveSubscriptionUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
  });

  it('installment.service: listCustomerPlans runs under the record-derived tenant', () => {
    const svc = read('src/services/installment.service.ts');
    expect((svc.match(/withTenantContext\(installmentUserContext\(await resolveInstallmentUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'installment.user'");
  });
});

// ------------------------------------------------------------------
// Module 23 (2026-08-12) — Affiliate/commission read posture.
// Program listing/detail + link-by-code are PUBLIC cross-tenant
// surfaces (affiliate marketplace; the code is the credential) —
// platform scope. The affiliate's OWN links/referrals and the vendor's
// OWN commission summary resolve the caller's OWN tenant (record-derived
// via authIdentityContext, module-12 doctrine). Admin commission
// listing/rules + checkout rate resolution are platform-wide.
// Evidence: scripts/pg-evidence/affiliate-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §19.
// ------------------------------------------------------------------
describe('module 23 — affiliate/commission read posture', () => {
  it('affiliate.service: public/admin reads (getProgram, listPrograms, getLinkByCode + vendor-control catalog reads + adminListReferrals) run platform-scoped', () => {
    const svc = read('src/services/affiliate.service.ts');
    expect((svc.match(/withTenantContext\(affiliatePlatformContext\(\)/g) ?? []).length).toBe(6); // 5 + adminListReferrals
    expect(svc).toContain("serviceIdentity: 'affiliate.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
  });

  it('affiliate.service: user-owned reads (myLinks, myReferrals, myPayouts) run under the record-derived tenant', () => {
    const svc = read('src/services/affiliate.service.ts');
    expect((svc.match(/withTenantContext\(affiliateUserContext\(await resolveAffiliateUserTenant\(/g) ?? []).length).toBe(3); // myLinks + myReferrals + myPayouts
    expect(svc).toContain('export async function resolveAffiliateUserTenant(userId: number): Promise<number | null>');
  });

  it('commission.service: platform reads (resolveCommissionRate, adminListCommissions, listRules) + vendor summary record-derived', () => {
    const svc = read('src/services/commission.service.ts');
    expect((svc.match(/withTenantContext\(commissionPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect((svc.match(/withTenantContext\(commissionUserContext\(await resolveCommissionUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'commission.admin'");
    expect(svc).toContain("serviceIdentity: 'commission.user'");
    expect(svc).toContain('export async function resolveCommissionUserTenant(userId: number): Promise<number | null>');
  });
});

// ------------------------------------------------------------------
// Module 24 (2026-08-12) — Loyalty/bundles read posture.
// Loyalty accounts/transactions are the USER's OWN data served to
// header-less clients (mobile, API): reads resolve the caller's OWN
// tenant (record-derived via authIdentityContext, module-12 doctrine).
// Product bundles are PUBLIC product-facing data (storefront/search/
// product pages across the whole mall) — platform scope.
// Evidence: scripts/pg-evidence/loyalty-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §20.
// ------------------------------------------------------------------
describe('module 24 — loyalty/bundles read posture', () => {
  it('loyalty.service: user-owned reads (getAccount, listTransactions) run under the record-derived tenant', () => {
    const svc = read('src/services/loyalty.service.ts');
    expect((svc.match(/withTenantContext\(loyaltyUserContext\(await resolveLoyaltyUserTenant\(/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'loyalty.user'");
    expect(svc).toContain('export async function resolveLoyaltyUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
  });

  it('bundle.service: listBundles runs platform-scoped (public product-facing)', () => {
    const svc = read('src/services/bundle.service.ts');
    const start = svc.indexOf('export async function listBundles');
    const body = svc.slice(start, start + 900);
    expect(body).toContain('withTenantContext(bundlePlatformContext()');
    expect(svc).toContain("serviceIdentity: 'bundle.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
  });
});

// ------------------------------------------------------------------
// Module 25 (2026-08-12) — Wallet/escrow/payments read posture.
// Wallet balance + ledger + payment-transaction history are the USER's
// OWN data served to header-less clients (mobile, API): reads resolve
// the caller's OWN tenant (record-derived via authIdentityContext,
// module-12 doctrine). Admin wallet/escrow stats and payment-engine
// consoles (intents/attempts/geo/recon/disputes/webhooks/health) are
// PLATFORM-wide — several of those tables already carry FORCE RLS
// (foundation), so an unscoped base read returns zero rows TODAY.
// Evidence: scripts/pg-evidence/wallet-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §21.
// ------------------------------------------------------------------
describe('module 25 — wallet/escrow/payments read posture', () => {
  it('wallet.service: user-owned reads (getWallet, reconcileWallet, getTransactionHistory) run under the record-derived tenant', () => {
    const svc = read('src/services/wallet.service.ts');
    expect((svc.match(/withTenantContext\(walletUserContext\(await resolveWalletUserTenant\(/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'wallet.user'");
    expect(svc).toContain('export async function resolveWalletUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
  });

  it('wallet.service: getWalletStats runs platform-scoped (admin totals)', () => {
    const svc = read('src/services/wallet.service.ts');
    const start = svc.indexOf('export async function getWalletStats');
    const body = svc.slice(start, start + 900);
    expect(body).toContain('withTenantContext(walletPlatformContext()');
    expect(svc).toContain("serviceIdentity: 'wallet.admin'");
  });

  it('escrow.service: listEscrow + getEscrowStats run platform-scoped (admin console)', () => {
    const svc = read('src/services/escrow.service.ts');
    expect((svc.match(/withTenantContext\(escrowPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'escrow.admin'");
    for (const fn of ['listEscrow', 'getEscrowStats']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter escrowPlatformContext`).toContain('withTenantContext(escrowPlatformContext()');
    }
  });

  it('paymentGateway.service: myPaymentTransactions runs under the record-derived tenant', () => {
    const svc = read('src/services/paymentGateway.service.ts');
    const start = svc.indexOf('export async function myPaymentTransactions');
    const body = svc.slice(start, start + 900);
    expect(body).toContain('withTenantContext(paymentUserContext(await resolvePaymentUserTenant(');
    expect(svc).toContain("serviceIdentity: 'paymentGateway.user'");
    expect(svc).toContain('export async function resolvePaymentUserTenant(userId: number): Promise<number | null>');
  });

  it('paymentIntentEngine.service: 8 admin list consoles run under paymentIntentPlatformContext', () => {
    const svc = read('src/services/paymentIntentEngine.service.ts');
    expect((svc.match(/withTenantContext\(paymentIntentPlatformContext\(\)/g) ?? []).length).toBe(8);
    expect(svc).toContain("serviceIdentity: 'paymentIntentEngine.admin'");
    for (const fn of ['listIntents', 'listAttempts', 'listHealth', 'listGeoRules', 'listReconciliations', 'listReconciliationCases', 'listDisputes', 'listWebhookEvents']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1200);
      expect(body, `${fn} must enter paymentIntentPlatformContext`).toContain('withTenantContext(paymentIntentPlatformContext()');
    }
  });

  it('no RLS-bound money read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/wallet.service.ts', 'getWallet'],
      ['src/services/wallet.service.ts', 'reconcileWallet'],
      ['src/services/wallet.service.ts', 'getTransactionHistory'],
      ['src/services/wallet.service.ts', 'getWalletStats'],
      ['src/services/escrow.service.ts', 'listEscrow'],
      ['src/services/escrow.service.ts', 'getEscrowStats'],
      ['src/services/paymentGateway.service.ts', 'myPaymentTransactions'],
      ['src/services/paymentIntentEngine.service.ts', 'listIntents'],
      ['src/services/paymentIntentEngine.service.ts', 'listAttempts'],
      ['src/services/paymentIntentEngine.service.ts', 'listHealth'],
      ['src/services/paymentIntentEngine.service.ts', 'listGeoRules'],
      ['src/services/paymentIntentEngine.service.ts', 'listReconciliations'],
      ['src/services/paymentIntentEngine.service.ts', 'listReconciliationCases'],
      ['src/services/paymentIntentEngine.service.ts', 'listDisputes'],
      ['src/services/paymentIntentEngine.service.ts', 'listWebhookEvents'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 3500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/await prisma\.(wallet|walletLedger|escrowLedger|paymentTransaction|paymentIntent|paymentAttempt|providerHealthMetric|geoBillingRule|reconciliationRecord|reconciliationCase|paymentDispute|webhookInboundEvent)\.(findUnique|findFirst|findMany|count|aggregate)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 26 (2026-08-12) — Orders/checkout read posture.
// getOrder is a by-id lookup (order id + RBAC is the credential) —
// platform-scoped so any tenant's order resolves post-FORCE. listOrders
// for CUSTOMER/VENDOR is the user's OWN data (record-derived tenant);
// ADMIN/SUPER_ADMIN lists are platform-wide. listRefunds/listReturns
// follow the same user-vs-admin split. cartRecoveryAnalytics is a
// platform-wide admin console. sweepAbandonedCarts stays unwrapped
// (documented batch-loop exclusion).
// Evidence: scripts/pg-evidence/order-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §22.
// ------------------------------------------------------------------
describe('module 26 — orders/checkout read posture', () => {
  it('order.service: getOrder + resolveOrderPromotionDiscount run platform-scoped', () => {
    const svc = read('src/services/order.service.ts');
    expect((svc.match(/withTenantContext\(orderPlatformContext\(\)/g) ?? []).length).toBe(5);
    expect(svc).toContain("serviceIdentity: 'order.public'");
    const getStart = svc.indexOf('export async function getOrder');
    const getBody = svc.slice(getStart, svc.indexOf('export async function listOrders'));
    expect(getBody).toContain('withTenantContext(orderPlatformContext()');
    const promoStart = svc.indexOf('export async function resolveOrderPromotionDiscount');
    const promoBody = svc.slice(promoStart, svc.indexOf('export async function recordPromotionUsage'));
    expect(promoBody).toContain('withTenantContext(orderPlatformContext()');
  });

  it('order.service: listOrders uses platform context for admins and record-derived tenant for users', () => {
    const svc = read('src/services/order.service.ts');
    const start = svc.indexOf('export async function listOrders');
    const body = svc.slice(start, svc.indexOf('export async function updateOrderStatus'));
    expect(body).toContain('orderPlatformContext()');
    expect(body).toContain('orderUserContext(await resolveOrderUserTenant(input.userId))');
    expect(svc).toContain('export async function resolveOrderUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain("serviceIdentity: 'order.user'");
  });

  it('refund.service: listRefunds splits user-owned vs admin platform', () => {
    const svc = read('src/services/refund.service.ts');
    const start = svc.indexOf('export async function listRefunds');
    const body = svc.slice(start, svc.indexOf('export function resolveRefundSource'));
    expect(body).toContain('refundUserContext(await resolveRefundUserTenant(opts.userId))');
    expect(body).toContain('refundPlatformContext()');
    expect(svc).toContain("serviceIdentity: 'refund.admin'");
    expect(svc).toContain("serviceIdentity: 'refund.user'");
  });

  it('returnRequest.service: listReturns splits user-owned vs admin platform', () => {
    const svc = read('src/services/returnRequest.service.ts');
    const start = svc.indexOf('export async function listReturns');
    const body = svc.slice(start);
    expect(body).toContain('returnUserContext(await resolveReturnUserTenant(userId))');
    expect(body).toContain('returnPlatformContext()');
    expect(svc).toContain("serviceIdentity: 'returnRequest.admin'");
    expect(svc).toContain('export async function resolveReturnUserTenant(userId: number): Promise<number | null>');
  });

  it('cartRecovery.service: cartRecoveryAnalytics runs platform-scoped; sweep stays unwrapped', () => {
    const svc = read('src/services/cartRecovery.service.ts');
    const start = svc.indexOf('export async function cartRecoveryAnalytics');
    const body = svc.slice(start, svc.indexOf('export async function sweepAbandonedCarts'));
    expect(body).toContain('withTenantContext(cartRecoveryPlatformContext()');
    expect(svc).toContain("serviceIdentity: 'cartRecovery.admin'");
    const sweep = svc.slice(svc.indexOf('async function sweepAbandonedCarts'));
    expect(sweep).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(sweep.slice(0, 400)).not.toContain('withTenantContext(');
  });

  it('no RLS-bound order/refund/return/cart read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/order.service.ts', 'getOrder'],
      ['src/services/order.service.ts', 'listOrders'],
      ['src/services/order.service.ts', 'resolveOrderPromotionDiscount'],
      ['src/services/refund.service.ts', 'listRefunds'],
      ['src/services/returnRequest.service.ts', 'listReturns'],
      ['src/services/cartRecovery.service.ts', 'cartRecoveryAnalytics'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 3500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/await prisma\.(order|refund|returnRequest|cartSession|promotion)\.(findUnique|findFirst|findMany|count|aggregate)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 27 (2026-08-12) — Gift Cards read posture.
// Templates + marketplace listings are PUBLIC cross-tenant mall
// surfaces; admin consoles (batches/cards/corporate/analytics/
// providers/external orders/onboardings) are PLATFORM-wide.
// validateCheckoutGiftCard is a by-code lookup (code is the
// credential) — platform-scoped. External gift-card payment
// sessions/settlements/chargebacks/attempts are platform-wide
// admin/merchant consoles. redeemCheckoutGiftCardInTx stays
// caller-scoped. WINDELS gateway validate/status already wrapped
// in module 16 (do not duplicate).
// Evidence: scripts/pg-evidence/giftcard-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §23.
// ------------------------------------------------------------------
describe('module 27 — gift cards read posture', () => {
  it('giftCardPlatform.service: 15 catalog/admin lists run under giftCardPlatformContext', () => {
    const svc = read('src/services/giftCardPlatform.service.ts');
    // 9 original lists + 4 Super Admin console reads added in session 35
    // (listRedemptions, listDistributions, listSecurityChecks, adminSummary)
    // + 2 first-party consoles (listTransfers, listRedemptionAttempts).
    expect((svc.match(/withTenantContext\(giftCardPlatformContext\(\)/g) ?? []).length).toBe(15);
    expect(svc).toContain("serviceIdentity: 'giftCardPlatform.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of [
      'listTemplates',
      'listBatches',
      'listCards',
      'listListings',
      'listCorporatePrograms',
      'listAnalytics',
      'listProviders',
      'listExternalOrders',
      'listOnboardings',
    ]) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1200);
      expect(body, `${fn} must enter giftCardPlatformContext`).toContain('withTenantContext(giftCardPlatformContext()');
    }
  });

  it('giftCardCheckout.service: validateCheckoutGiftCard runs platform-scoped; InTx stays unwrapped', () => {
    const svc = read('src/services/giftCardCheckout.service.ts');
    expect((svc.match(/withTenantContext\(giftCardCheckoutPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'giftCardCheckout.public'");
    const start = svc.indexOf('export async function validateCheckoutGiftCard');
    const body = svc.slice(start, svc.indexOf('export async function redeemCheckoutGiftCardInTx'));
    expect(body).toContain('withTenantContext(giftCardCheckoutPlatformContext()');
    const inTx = svc.slice(svc.indexOf('async function redeemCheckoutGiftCardInTx'), svc.indexOf('async function redeemCheckoutGiftCard('));
    expect(inTx).not.toContain('withTenantContext(');
    expect(inTx).toContain('tx:');
  });

  it('externalGiftCardPayment.service: 5 admin/merchant lists run under externalGiftCardPlatformContext', () => {
    const svc = read('src/services/externalGiftCardPayment.service.ts');
    expect((svc.match(/withTenantContext\(externalGiftCardPlatformContext\(\)/g) ?? []).length).toBe(5);
    expect(svc).toContain("serviceIdentity: 'externalGiftCardPayment.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listPaymentSessions', 'listSettlements', 'listScheduleConfigs', 'listChargebacks', 'listAttempts']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1200);
      expect(body, `${fn} must enter externalGiftCardPlatformContext`).toContain('withTenantContext(externalGiftCardPlatformContext()');
    }
  });

  it('gateway gift-card reads stay on gatewayPlatformContext (module 16 — no duplicate wrap)', () => {
    const svc = read('src/services/windels/windels.gateway.service.ts');
    expect((svc.match(/withTenantContext\(gatewayPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'windels.gateway'");
  });

  it('no RLS-bound gift-card read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/giftCardPlatform.service.ts', 'listTemplates'],
      ['src/services/giftCardPlatform.service.ts', 'listBatches'],
      ['src/services/giftCardPlatform.service.ts', 'listCards'],
      ['src/services/giftCardPlatform.service.ts', 'listListings'],
      ['src/services/giftCardPlatform.service.ts', 'listCorporatePrograms'],
      ['src/services/giftCardPlatform.service.ts', 'listAnalytics'],
      ['src/services/giftCardPlatform.service.ts', 'listProviders'],
      ['src/services/giftCardPlatform.service.ts', 'listExternalOrders'],
      ['src/services/giftCardPlatform.service.ts', 'listOnboardings'],
      ['src/services/giftCardCheckout.service.ts', 'validateCheckoutGiftCard'],
      ['src/services/externalGiftCardPayment.service.ts', 'listPaymentSessions'],
      ['src/services/externalGiftCardPayment.service.ts', 'listSettlements'],
      ['src/services/externalGiftCardPayment.service.ts', 'listScheduleConfigs'],
      ['src/services/externalGiftCardPayment.service.ts', 'listChargebacks'],
      ['src/services/externalGiftCardPayment.service.ts', 'listAttempts'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/await prisma\.(giftCardTemplate|giftCardBatch|giftCard|giftCardListing|corporateGiftCardProgram|giftCardAnalytics|giftCardProvider|externalGiftCardOrder|giftCardMerchantOnboarding|giftCardRedemption|externalPaymentSession|merchantSettlement|settlementScheduleConfig|externalChargeback|externalPaymentAttempt)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 28 (2026-08-12) — Reviews/ratings read posture.
// Product-review listing is a PUBLIC cross-tenant mall surface;
// listMyReviews is the user's OWN data (record-derived tenant);
// adminListReviews is a platform-wide moderation console. App-store
// reviews + average rating are public product-facing data (by-id /
// by-user lookups use the ids as credentials).
// Evidence: scripts/pg-evidence/review-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §24.
// ------------------------------------------------------------------
describe('module 28 — reviews/ratings read posture', () => {
  it('review.service: listProductReviews + adminListReviews run platform-scoped', () => {
    const svc = read('src/services/review.service.ts');
    expect((svc.match(/withTenantContext\(reviewPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'review.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listProductReviews', 'adminListReviews']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter reviewPlatformContext`).toContain('withTenantContext(reviewPlatformContext()');
    }
  });

  it('review.service: listMyReviews runs under the record-derived tenant', () => {
    const svc = read('src/services/review.service.ts');
    expect((svc.match(/withTenantContext\(reviewUserContext\(await resolveReviewUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'review.user'");
    expect(svc).toContain('export async function resolveReviewUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
  });

  it('appReview.service: 4 public/by-id reads run under appReviewPlatformContext', () => {
    const svc = read('src/services/appReview.service.ts');
    expect((svc.match(/withTenantContext\(appReviewPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'appReview.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listAppReviews', 'getAppReview', 'getAppReviewByUser', 'getAverageRating']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1200);
      expect(body, `${fn} must enter appReviewPlatformContext`).toContain('withTenantContext(appReviewPlatformContext()');
    }
  });

  it('no RLS-bound review read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/review.service.ts', 'listProductReviews'],
      ['src/services/review.service.ts', 'listMyReviews'],
      ['src/services/review.service.ts', 'adminListReviews'],
      ['src/services/appReview.service.ts', 'listAppReviews'],
      ['src/services/appReview.service.ts', 'getAppReview'],
      ['src/services/appReview.service.ts', 'getAppReviewByUser'],
      ['src/services/appReview.service.ts', 'getAverageRating'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(review|appReview)\.(findUnique|findFirst|findMany|count|aggregate)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 29 (2026-08-12) — Wishlist read posture.
// Wishlist items are the USER's OWN data served to header-less
// clients (mobile, API): getMyWishlist + isInWishlist resolve the
// caller's OWN tenant (record-derived via authIdentityContext,
// module-12 doctrine). Post-FORCE a NULL-GUC read returns zero
// rows and the wishlist would silently empty.
// Evidence: scripts/pg-evidence/wishlist-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §25.
// ------------------------------------------------------------------
describe('module 29 — wishlist read posture', () => {
  it('wishlist.service: getMyWishlist + isInWishlist run under the record-derived tenant', () => {
    const svc = read('src/services/wishlist.service.ts');
    // 3 record-derived reads after the seasonal-wishlist module: getMyWishlist,
    // isInWishlist and myLists (the named-list index is also the user's OWN data).
    expect((svc.match(/withTenantContext\(wishlistUserContext\(await resolveWishlistUserTenant\(/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'wishlist.user'");
    expect(svc).toContain("platformRole: tenantId === null ? 'SUPER_ADMIN' : null");
    expect(svc).toContain('export async function resolveWishlistUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['getMyWishlist', 'isInWishlist']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter wishlistUserContext`).toContain('withTenantContext(wishlistUserContext(');
    }
  });

  it('no RLS-bound wishlist read runs before its wrapper open', () => {
    const svc = read('src/services/wishlist.service.ts');
    for (const fn of ['getMyWishlist', 'isInWishlist']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.wishlistItem\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 30 (2026-08-12) — Nigerian Services read posture.
// Public catalog + quote page is a marketplace surface; my-orders /
// order logs / eSIM ownership / resume-my-gateway are the user's OWN
// data (record-derived); admin usage + reconciliation dashboards are
// platform-wide; webhook lookup by provider ref is by-credential.
// Evidence: scripts/pg-evidence/nigerian-service-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §26.
// ------------------------------------------------------------------
describe('module 30 — nigerian services read posture', () => {
  it('nigerianService.service: catalog/quote/admin/webhook reads run platform-scoped', () => {
    const svc = read('src/services/nigerianService.service.ts');
    // 6 original platform reads + 3 added 2026-08-19 by the provider health
    // feed and certification report (health rollup source, health snapshot,
    // last-success lookup) — all platform-wide reads by classification.
    expect((svc.match(/withTenantContext\(nigerianServicePlatformContext\(\)/g) ?? []).length).toBe(9);
    expect(svc).toContain("serviceIdentity: 'nigerianService.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listCatalog', 'getPurchaseQuote', 'serviceReconciliationDashboard', 'usageDashboard', 'applyProviderWebhookResult']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter nigerianServicePlatformContext`).toContain('withTenantContext(nigerianServicePlatformContext()');
    }
  });

  it('nigerianService.service: user-owned reads run under the record-derived tenant', () => {
    const svc = read('src/services/nigerianService.service.ts');
    expect((svc.match(/withTenantContext\(nigerianServiceUserContext\(await resolveNigerianServiceUserTenant\(/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'nigerianService.user'");
    expect(svc).toContain('export async function resolveNigerianServiceUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['listMyOrders', 'getOrderLogs', 'resumeMyGatewayService']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter nigerianServiceUserContext`).toContain('withTenantContext(nigerianServiceUserContext(');
    }
  });

  it('no RLS-bound nigerian-service read runs before its wrapper open', () => {
    const checks = [
      'listCatalog',
      'getPurchaseQuote',
      'listMyOrders',
      'getOrderLogs',
      'resumeMyGatewayService',
      'serviceReconciliationDashboard',
      'usageDashboard',
      'applyProviderWebhookResult',
    ];
    const svc = read('src/services/nigerianService.service.ts');
    for (const fn of checks) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(nigerianServiceCatalog|nigerianServiceOrder|nigerianServiceLog|paymentTransaction)\.(findUnique|findFirst|findMany|count|groupBy|aggregate)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 31 (2026-08-12) — Forum / Community discussions read posture.
// Categories / topics / posts are a PUBLIC marketplace surface (any
// tenant's discussion must show on GET /forum/*). By-id ownership
// checks use verified authorship. Community reads now require an ACTIVE
// FREE product or verified owner/member entitlement; product IDs do not grant
// private access. communityPlatform.service has no discussion reads.
// Evidence: scripts/pg-evidence/forum-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §27.
// ------------------------------------------------------------------
describe('module 31 — forum/community discussions read posture', () => {
  it('forum.service: public listings + by-id ownership checks run platform-scoped', () => {
    const svc = read('src/services/forum.service.ts');
    expect((svc.match(/withTenantContext\(forumPlatformContext\(\)/g) ?? []).length).toBe(7);
    expect(svc).toContain("serviceIdentity: 'forum.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('Categories / topics / posts are a PUBLIC marketplace surface');
    for (const fn of ['listCategories', 'listTopics', 'getTopic', 'listPosts', 'assertTopicAuthor', 'assertPostAuthor']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter forumPlatformContext`).toContain('withTenantContext(forumPlatformContext()');
    }
  });

  it('communityMember.service: community authorization precedes record-scoped reads', () => {
    const svc = read('src/services/communityMember.service.ts');
    expect(svc).not.toContain('communityMemberPlatformContext');
    for (const fn of ['listMembers', 'listPosts']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      const authAt = body.indexOf('await authorizeCommunity(productId, userId');
      expect(authAt).toBeGreaterThan(-1);
      expect(body.indexOf('withFreshTenantContext(communityRecordContext(product.tenant_id, userId)')).toBeGreaterThan(authAt);
    }
    expect(svc).toContain('authorizeCommunity(productId, userId, true)');
    const access = read('src/services/communityAccess.service.ts');
    for (const predicate of ["status: 'ACTIVE'", "member?.is_banned", "access === 'PAID'", "access === 'INVITE'", 'customer_id: userId', 'paidStatuses']) expect(access).toContain(predicate);
  });

  it('no RLS-bound forum/community read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/forum.service.ts', 'listCategories'],
      ['src/services/forum.service.ts', 'listTopics'],
      ['src/services/forum.service.ts', 'getTopic'],
      ['src/services/forum.service.ts', 'listPosts'],
      ['src/services/forum.service.ts', 'assertTopicAuthor'],
      ['src/services/forum.service.ts', 'assertPostAuthor'],
      ['src/services/communityMember.service.ts', 'listMembers'],
      ['src/services/communityMember.service.ts', 'listPosts'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(forumCategory|forumTopic|forumPost|communityMember|communityPost)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 32 (2026-08-12) — Blog / CMS / Page Builder read posture.
// Blog categories / posts / by-slug detail, published pages / by-slug
// pages, landing-page catalog, and published FAQ are PUBLIC marketplace
// CMS surfaces. getPost moved off the ambient getServiceContext wrapper
// (census 864 → 863). uniqueSlug is platform-scoped; nested from
// createPost reuses the outer tenant tx.
// Evidence: scripts/pg-evidence/blog-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §28.
// ------------------------------------------------------------------
describe('module 32 — blog/cms/page-builder read posture', () => {
  it('blog.service: public listings + by-slug getPost run platform-scoped', () => {
    const svc = read('src/services/blog.service.ts');
    // 4 public reads (categories, list, detail, related/publish state) + the
    // 2026-10-19 dashboard writes (createCategory/createPost/updatePost) +
    // the 2026-10-21 article workflow (admin preview read, slug uniqueness
    // check) = 9 scoped entries. Every one of them must be platform-scoped:
    // the public blog spans tenants and the admin console runs header-less.
    expect((svc.match(/withTenantContext\(blogPlatformContext\(\)/g) ?? []).length).toBe(9);
    expect(svc).toContain("serviceIdentity: 'blog.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('Categories / published posts / by-slug detail are a PUBLIC marketplace');
    for (const fn of ['listCategories', 'listPosts', 'getPost', 'createPost', 'updatePost']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter blogPlatformContext`).toContain('withTenantContext(blogPlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('blog\.service'\)/g) ?? []).length).toBe(0);
  });

  it('pageBuilder.service: listPages + getPage run platform-scoped', () => {
    const svc = read('src/services/pageBuilder.service.ts');
    expect((svc.match(/withTenantContext\(pageBuilderPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'pageBuilder.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listPages', 'getPage']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter pageBuilderPlatformContext`).toContain('withTenantContext(pageBuilderPlatformContext()');
    }
  });

  it('cms.service: listLandingPages + listFaq run platform-scoped', () => {
    const svc = read('src/services/cms.service.ts');
    expect((svc.match(/withTenantContext\(cmsPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'cms.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listLandingPages', 'listFaq']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter cmsPlatformContext`).toContain('withTenantContext(cmsPlatformContext()');
    }
  });

  it('no RLS-bound blog/cms/page read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/blog.service.ts', 'listCategories'],
      ['src/services/blog.service.ts', 'listPosts'],
      ['src/services/blog.service.ts', 'getPost'],
      ['src/services/pageBuilder.service.ts', 'listPages'],
      ['src/services/pageBuilder.service.ts', 'getPage'],
      ['src/services/cms.service.ts', 'listLandingPages'],
      ['src/services/cms.service.ts', 'listFaq'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(blogCategory|blogPost|page|landingPage|faqItem)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 33 (2026-08-12) — Coupons / Flash Sales / Promotions read posture.
// Public flash-sale deals + promotion listing are mall surfaces.
// validateCouponForUser is by-code (code is the credential); nested
// from createOrder reuses the outer tenant tx. listCoupons splits
// vendor-owned (record-derived) vs admin platform. Campaign listing
// + analytics are admin consoles. activateScheduledCampaigns stays
// unwrapped (batch loop).
// Evidence: scripts/pg-evidence/promo-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §29.
// ------------------------------------------------------------------
describe('module 33 — coupons/flash-sales/promotions read posture', () => {
  it('coupon.service: validateCouponForUser platform-scoped; listCoupons splits user vs admin', () => {
    const svc = read('src/services/coupon.service.ts');
    expect((svc.match(/withTenantContext\(couponPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect((svc.match(/withTenantContext\(couponUserContext\(await resolveCouponUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'coupon.public'");
    expect(svc).toContain("serviceIdentity: 'coupon.user'");
    expect(svc).toContain('export async function resolveCouponUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    const valStart = svc.indexOf('export async function validateCouponForUser');
    const valBody = svc.slice(valStart, svc.indexOf('export type CouponClaim'));
    expect(valBody).toContain('withTenantContext(couponPlatformContext()');
    const listStart = svc.indexOf('export async function listCoupons');
    const listBody = svc.slice(listStart, svc.indexOf('export async function createCoupon'));
    expect(listBody).toContain('couponPlatformContext()');
    expect(listBody).toContain('couponUserContext(await resolveCouponUserTenant(');
  });

  it('flashSale.service: listFlashSales runs platform-scoped; InTx claim/release stay unwrapped', () => {
    const svc = read('src/services/flashSale.service.ts');
    expect((svc.match(/withTenantContext\(flashSalePlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'flashSale.public'");
    const start = svc.indexOf('export async function listFlashSales');
    const body = svc.slice(start, svc.indexOf('export async function createFlashSale'));
    expect(body).toContain('withTenantContext(flashSalePlatformContext()');
    const claim = svc.slice(svc.indexOf('export async function claimFlashStock'), svc.indexOf('export async function releaseFlashStock'));
    expect(claim).not.toContain('withTenantContext(');
  });

  it('promotion.service: listPromotions + validateAndApply + promotionAnalytics run platform-scoped', () => {
    const svc = read('src/services/promotion.service.ts');
    expect((svc.match(/withTenantContext\(promotionPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'promotion.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listPromotions', 'validateAndApply', 'promotionAnalytics']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter promotionPlatformContext`).toContain('withTenantContext(promotionPlatformContext()');
    }
  });

  it('campaign.service: listCampaigns + campaignAnalytics platform-scoped; scheduled sweep stays unwrapped', () => {
    const svc = read('src/services/campaign.service.ts');
    expect((svc.match(/withTenantContext\(campaignPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'campaign.admin'");
    for (const fn of ['listCampaigns', 'campaignAnalytics']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter campaignPlatformContext`).toContain('withTenantContext(campaignPlatformContext()');
    }
    const sweep = svc.slice(svc.indexOf('export async function activateScheduledCampaigns'));
    expect(sweep).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(sweep.slice(0, 500)).not.toContain('withTenantContext(');
  });

  it('no RLS-bound coupon/flash/promo/campaign read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/coupon.service.ts', 'listCoupons'],
      ['src/services/coupon.service.ts', 'validateCouponForUser'],
      ['src/services/flashSale.service.ts', 'listFlashSales'],
      ['src/services/promotion.service.ts', 'listPromotions'],
      ['src/services/promotion.service.ts', 'validateAndApply'],
      ['src/services/promotion.service.ts', 'promotionAnalytics'],
      ['src/services/campaign.service.ts', 'listCampaigns'],
      ['src/services/campaign.service.ts', 'campaignAnalytics'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(coupon|couponUsage|flashSale|promotion|promotionUsage|campaign|notificationDelivery|notification|order)\.(findUnique|findFirst|findMany|count|aggregate|groupBy)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 34 (2026-08-12) — Appointments / Bookings / Learning / Courses
// read posture.
// Vendor calendars + upcoming bookings + enrollments + course
// progress are USER-owned (record-derived tenant). Chapter listing
// is a PUBLIC by-product-id mall preview. Tutorials / skill
// assessments / certification assessments / AI-assistant logs are
// public or platform catalogs.
// Evidence: scripts/pg-evidence/learning-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §30.
// ------------------------------------------------------------------
describe('module 34 — appointments/bookings/courses/learning read posture', () => {
  it('appointment.service: listVendorAppointments + upcomingForUser run under the record-derived tenant', () => {
    const svc = read('src/services/appointment.service.ts');
    expect((svc.match(/withTenantContext\(appointmentUserContext\(await resolveAppointmentUserTenant\(/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'appointment.user'");
    expect(svc).toContain("platformRole: tenantId === null ? 'SUPER_ADMIN' : null");
    expect(svc).toContain('export async function resolveAppointmentUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['listVendorAppointments', 'upcomingForUser']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter appointmentUserContext`).toContain('withTenantContext(appointmentUserContext(');
    }
  });

  it('courseLesson.service: listChapters platform-scoped; hasCourseAccess + getEnrollment record-derived', () => {
    const svc = read('src/services/courseLesson.service.ts');
    expect((svc.match(/withTenantContext\(coursePlatformContext\(\)/g) ?? []).length).toBe(1);
    expect((svc.match(/withTenantContext\(courseUserContext\(await resolveCourseUserTenant\(/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'course.public'");
    expect(svc).toContain("serviceIdentity: 'course.user'");
    expect(svc).toContain('export async function resolveCourseUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    const listStart = svc.indexOf('export async function listChapters');
    const listBody = svc.slice(listStart, svc.indexOf('export async function enrollCourse'));
    expect(listBody).toContain('withTenantContext(coursePlatformContext()');
    for (const fn of ['hasCourseAccess', 'getEnrollment']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter courseUserContext`).toContain('withTenantContext(courseUserContext(');
    }
  });

  it('courseProgress.service: getProgress runs under the record-derived tenant', () => {
    const svc = read('src/services/courseProgress.service.ts');
    expect((svc.match(/withTenantContext\(courseProgressUserContext\(await resolveCourseProgressUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'courseProgress.user'");
    expect(svc).toContain('export async function resolveCourseProgressUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    const start = svc.indexOf('export async function getProgress');
    const body = svc.slice(start, start + 1500);
    expect(body).toContain('withTenantContext(courseProgressUserContext(');
  });

  it('knowledgeLearning.service: listTutorials + listSkillAssessments run platform-scoped', () => {
    const svc = read('src/services/knowledgeLearning.service.ts');
    expect((svc.match(/withTenantContext\(knowledgeLearningPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'knowledgeLearning.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listTutorials', 'listSkillAssessments']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter knowledgeLearningPlatformContext`).toContain('withTenantContext(knowledgeLearningPlatformContext()');
    }
  });

  it('assessment + aiLearningAssistant: public list/get run platform-scoped', () => {
    const assess = read('src/services/assessment.service.ts');
    expect((assess.match(/withTenantContext\(assessmentPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(assess).toContain("serviceIdentity: 'assessment.public'");
    expect(assess).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listAssessments', 'getAssessment']) {
      const start = assess.indexOf(`export async function ${fn}`);
      const next = assess.indexOf('\nexport ', start + 10);
      const body = assess.slice(start, next > 0 ? next : start + 1200);
      expect(body, `${fn} must enter assessmentPlatformContext`).toContain('withTenantContext(assessmentPlatformContext()');
    }
    const ai = read('src/services/aiLearningAssistant.service.ts');
    expect((ai.match(/withTenantContext\(aiLearningAssistantPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(ai).toContain("serviceIdentity: 'aiLearningAssistant.public'");
    expect(ai).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listAiLearningAssistants', 'getAiLearningAssistant']) {
      const start = ai.indexOf(`export async function ${fn}`);
      const next = ai.indexOf('\nexport ', start + 10);
      const body = ai.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter aiLearningAssistantPlatformContext`).toContain('withTenantContext(aiLearningAssistantPlatformContext()');
    }
  });

  it('no RLS-bound appointment/course/learning read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/appointment.service.ts', 'listVendorAppointments'],
      ['src/services/appointment.service.ts', 'upcomingForUser'],
      ['src/services/courseLesson.service.ts', 'hasCourseAccess'],
      ['src/services/courseLesson.service.ts', 'listChapters'],
      ['src/services/courseLesson.service.ts', 'getEnrollment'],
      ['src/services/courseProgress.service.ts', 'getProgress'],
      ['src/services/knowledgeLearning.service.ts', 'listTutorials'],
      ['src/services/knowledgeLearning.service.ts', 'listSkillAssessments'],
      ['src/services/assessment.service.ts', 'listAssessments'],
      ['src/services/assessment.service.ts', 'getAssessment'],
      ['src/services/aiLearningAssistant.service.ts', 'listAiLearningAssistants'],
      ['src/services/aiLearningAssistant.service.ts', 'getAiLearningAssistant'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(appointment|courseChapter|courseLesson|courseEnrollment|digitalAccess|order|digitalCourseProgress|tutorial|skillAssessment|assessment|aiLearningAssistant)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 35 (2026-08-12) — Digital products / creator read posture.
// verifyLicense is by-key (key is the credential). listMyDigitalProducts
// + myLibrary are the vendor/buyer's OWN data (record-derived).
// creatorStats is vendor-owned; creatorLeaderboard is a public mall
// ranking. grantAccessForOrder is tenant-wrapped since session 36 module 5
// (§31 matrix): its base-client order read returned zero rows under FORCE
// RLS, silently never granting digital access after wallet checkout.
// Evidence: scripts/pg-evidence/creator-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §31.
// ------------------------------------------------------------------
describe('module 35 — digital products/creator read posture', () => {
  it('digitalProduct.service: listMyDigitalProducts + myLibrary run under the record-derived tenant', () => {
    const svc = read('src/services/digitalProduct.service.ts');
    expect((svc.match(/withTenantContext\(digitalProductUserContext\(await resolveDigitalProductUserTenant\(/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'digitalProduct.user'");
    expect(svc).toContain('export async function resolveDigitalProductUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['listMyDigitalProducts', 'myLibrary']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter digitalProductUserContext`).toContain('withTenantContext(digitalProductUserContext(');
    }
  });

  it('digitalProduct.service: verifyLicense platform-scoped; grantAccessForOrder tenant-wrapped (session 36 §31 fix)', () => {
    const svc = read('src/services/digitalProduct.service.ts');
    expect((svc.match(/withTenantContext\(digitalProductPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'digitalProduct.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    const start = svc.indexOf('export async function verifyLicense');
    const body = svc.slice(start, svc.indexOf('export async function createDigitalProduct'));
    expect(body).toContain('withTenantContext(digitalProductPlatformContext()');
    const grant = svc.slice(svc.indexOf('export async function grantAccessForOrder'), svc.indexOf('export async function myLibrary'));
    // Module 5 (§31 matrix): grantAccessForOrder is now tenant-wrapped — its
    // base-client order read returned ZERO rows under FORCE RLS, silently
    // never granting digital access after wallet checkout.
    expect(grant).toContain('withTenantContext(getServiceContext(');
    expect(grant).toContain('grantAccessForOrder(orderId: number)');
  });

  it('creatorAnalytics.service: creatorStats record-derived; creatorLeaderboard platform-scoped', () => {
    const svc = read('src/services/creatorAnalytics.service.ts');
    expect((svc.match(/withTenantContext\(creatorAnalyticsUserContext\(await resolveCreatorAnalyticsUserTenant\(/g) ?? []).length).toBe(1);
    expect((svc.match(/withTenantContext\(creatorAnalyticsPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'creatorAnalytics.user'");
    expect(svc).toContain("serviceIdentity: 'creatorAnalytics.public'");
    expect(svc).toContain('export async function resolveCreatorAnalyticsUserTenant(userId: number): Promise<number | null>');
    const statsStart = svc.indexOf('export async function creatorStats');
    const statsBody = svc.slice(statsStart, svc.indexOf('export async function creatorLeaderboard'));
    expect(statsBody).toContain('withTenantContext(creatorAnalyticsUserContext(');
    const boardStart = svc.indexOf('export async function creatorLeaderboard');
    const boardBody = svc.slice(boardStart);
    expect(boardBody).toContain('withTenantContext(creatorAnalyticsPlatformContext()');
  });

  it('no RLS-bound digital-product/creator read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/digitalProduct.service.ts', 'verifyLicense'],
      ['src/services/digitalProduct.service.ts', 'listMyDigitalProducts'],
      ['src/services/digitalProduct.service.ts', 'myLibrary'],
      ['src/services/creatorAnalytics.service.ts', 'creatorStats'],
      ['src/services/creatorAnalytics.service.ts', 'creatorLeaderboard'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(licenseKey|digitalProduct|digitalAccess|orderItem|order|product)\.(findUnique|findFirst|findMany|count|aggregate|groupBy)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 36 (2026-08-12) — Show Love read posture.
// productLikeCount / vendorFollowerCount are PUBLIC by-id mall
// counts. listLoveReceived is the user's OWN gift inbox
// (record-derived tenant).
// Evidence: scripts/pg-evidence/showlove-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §32.
// ------------------------------------------------------------------
describe('module 36 — show love read posture', () => {
  it('showLove.service: productLikeCount + vendorFollowerCount run platform-scoped', () => {
    const svc = read('src/services/showLove.service.ts');
    expect((svc.match(/withTenantContext\(showLovePlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'showLove.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['productLikeCount', 'vendorFollowerCount']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter showLovePlatformContext`).toContain('withTenantContext(showLovePlatformContext()');
    }
  });

  it('showLove.service: listLoveReceived runs under the record-derived tenant', () => {
    const svc = read('src/services/showLove.service.ts');
    expect((svc.match(/withTenantContext\(showLoveUserContext\(await resolveShowLoveUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'showLove.user'");
    expect(svc).toContain('export async function resolveShowLoveUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    const start = svc.indexOf('export async function listLoveReceived');
    const body = svc.slice(start);
    expect(body).toContain('withTenantContext(showLoveUserContext(');
  });

  it('no RLS-bound show-love read runs before its wrapper open', () => {
    const svc = read('src/services/showLove.service.ts');
    for (const fn of ['productLikeCount', 'vendorFollowerCount', 'listLoveReceived']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(productLike|vendorFollow|showLovePayment)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 37 (2026-08-12) — Warehouse / Inventory read posture.
// inventoryHistory + listLowStock + warehouse/stock/pick/transfer
// lists are the VENDOR's OWN fulfillment console (record-derived
// tenant). listBins is a by-warehouse-id lookup (warehouse id is
// the credential). decrementOrderStock / restockOrder stay
// caller-scoped (InTx). getOrCreateInventory is get-or-CREATE.
// Evidence: scripts/pg-evidence/inventory-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §33.
// ------------------------------------------------------------------
describe('module 37 — warehouse/inventory read posture', () => {
  it('productInventory.service: inventoryHistory + listLowStock run under the record-derived tenant', () => {
    const svc = read('src/services/productInventory.service.ts');
    expect((svc.match(/withTenantContext\(inventoryUserContext\(await resolveInventoryUserTenant\(/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'productInventory.user'");
    expect(svc).toContain("platformRole: tenantId === null ? 'SUPER_ADMIN' : null");
    expect(svc).toContain('export async function resolveInventoryUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['inventoryHistory', 'listLowStock']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter inventoryUserContext`).toContain('withTenantContext(inventoryUserContext(');
    }
  });

  it('warehouse.service: listWarehouses + listStock + listPickLists + listTransfers run under the record-derived tenant', () => {
    const svc = read('src/services/warehouse.service.ts');
    expect((svc.match(/withTenantContext\(warehouseUserContext\(await resolveWarehouseUserTenant\(/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'warehouse.user'");
    expect(svc).toContain('export async function resolveWarehouseUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['listWarehouses', 'listStock', 'listPickLists', 'listTransfers']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter warehouseUserContext`).toContain('withTenantContext(warehouseUserContext(');
    }
  });

  it('warehouse.service: listBins runs platform-scoped (by-warehouse-id)', () => {
    const svc = read('src/services/warehouse.service.ts');
    expect((svc.match(/withTenantContext\(warehousePlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'warehouse.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    const start = svc.indexOf('export async function listBins');
    const body = svc.slice(start, start + 1500);
    expect(body).toContain('withTenantContext(warehousePlatformContext()');
  });

  it('no RLS-bound warehouse/inventory read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/productInventory.service.ts', 'inventoryHistory'],
      ['src/services/productInventory.service.ts', 'listLowStock'],
      ['src/services/warehouse.service.ts', 'listWarehouses'],
      ['src/services/warehouse.service.ts', 'listStock'],
      ['src/services/warehouse.service.ts', 'listPickLists'],
      ['src/services/warehouse.service.ts', 'listTransfers'],
      ['src/services/warehouse.service.ts', 'listBins'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(product|productInventory|productInventoryTransaction|warehouse|warehouseItem|pickList|warehouseTransfer|warehouseBin)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 38 (2026-08-12) — Animal Marketplace read posture.
// Public listings / by-id detail / active policy / checkout seam
// are CROSS-TENANT mall surfaces. animalAnalytics is a platform
// admin console. searchAnimalAssistant only delegates to
// listAnimalListings. Active policy always reads in a fresh platform tx,
// while vendor eligibility/listing writes use the vendor record's tenant.
// Evidence: scripts/pg-evidence/animal-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §34.
// ------------------------------------------------------------------
describe('module 38 — animal marketplace read posture', () => {
  it('animalMarketplace.service: public listings + by-id + policy + checkout run platform-scoped', () => {
    const svc = read('src/services/animalMarketplace.service.ts');
    // 5 public/checkout reads + 3 admin governance writes, with the active
    // policy read in its own fresh platform transaction.
    expect((svc.match(/withTenantContext\(animalPlatformContext\(\)/g) ?? []).length).toBe(7);
    expect(svc).toContain("serviceIdentity: 'animalMarketplace.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('Public listings / by-id detail / active policy / checkout seam');
    for (const fn of ['listAnimalListings', 'getAnimalListing', 'assertAnimalCheckoutAllowed', 'upsertAnimalPolicy', 'reviewAnimalSeller']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4000);
      expect(body, `${fn} must enter animalPlatformContext`).toContain('withTenantContext(animalPlatformContext()');
    }
    const policy = svc.slice(svc.indexOf('export async function getActiveAnimalPolicy'), svc.indexOf('\nexport ', svc.indexOf('export async function getActiveAnimalPolicy') + 10));
    expect(policy).toContain('withFreshTenantContext(animalPlatformContext()');
    for (const fn of ['getAnimalSellerEligibility', 'ensureSellerEligibility', 'createAnimalListing', 'applyForAnimalSelling']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4500);
      expect(body, `${fn} must resolve the vendor record tenant`).toContain('resolveAnimalVendorTenant');
      expect(body).toContain('animalVendorContext(');
    }
  });

  it('animalMarketplace.service: animalAnalytics runs platform-scoped (admin console)', () => {
    const svc = read('src/services/animalMarketplace.service.ts');
    const start = svc.indexOf('export async function animalAnalytics');
    const body = svc.slice(start);
    expect(body).toContain('withTenantContext(animalPlatformContext()');
    expect(svc).toContain('platform-wide admin console');
  });

  it('no RLS-bound animal read runs before its wrapper open', () => {
    const svc = read('src/services/animalMarketplace.service.ts');
    for (const fn of ['getActiveAnimalPolicy', 'listAnimalListings', 'getAnimalListing', 'assertAnimalCheckoutAllowed', 'animalAnalytics']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4500);
      const wrapperAt = body.search(/with(?:Fresh)?TenantContext\(/);
      const firstRead = body.search(/(?:prisma|dbtx)\.(animalPolicy|animalProduct|animalSellerEligibility|product|order|dispute)\.(findUnique|findFirst|findMany|count|aggregate)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 39 (2026-08-12) — App Store / Theme Studio read posture.
// App catalog + by-id/slug + version list/by-id/by-key/latest are
// PUBLIC mall surfaces. Theme packages + Theme parent listing are
// public catalogs. getBrandingFooterConfig stays unwrapped
// (platform_settings is platform-global).
// Evidence: scripts/pg-evidence/appstore-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §35.
// ------------------------------------------------------------------
describe('module 39 — app store/theme studio read posture', () => {
  it('appStore + appStoreApp: catalog + by-id/slug reads run platform-scoped', () => {
    const store = read('src/services/appStore.service.ts');
    expect((store.match(/withTenantContext\(appStorePlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(store).toContain("serviceIdentity: 'appStore.public'");
    expect(store).toContain("platformRole: 'SUPER_ADMIN'");
    const listStart = store.indexOf('export async function listApps');
    const listBody = store.slice(listStart, store.indexOf('export async function createVersion'));
    expect(listBody).toContain('withTenantContext(appStorePlatformContext()');

    const apps = read('src/services/appStoreApp.service.ts');
    expect((apps.match(/withTenantContext\(appStoreAppPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(apps).toContain("serviceIdentity: 'appStoreApp.public'");
    for (const fn of ['listAppStoreApps', 'getAppStoreApp', 'getAppStoreAppBySlug']) {
      const start = apps.indexOf(`export async function ${fn}`);
      const next = apps.indexOf('\nexport ', start + 10);
      const body = apps.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter appStoreAppPlatformContext`).toContain('withTenantContext(appStoreAppPlatformContext()');
    }
  });

  it('appStoreVersion.service: list + get + by-key + latest run platform-scoped', () => {
    const svc = read('src/services/appStoreVersion.service.ts');
    expect((svc.match(/withTenantContext\(appStoreVersionPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'appStoreVersion.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listAppStoreVersions', 'getAppStoreVersion', 'getAppStoreVersionByKey', 'getLatestVersion']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter appStoreVersionPlatformContext`).toContain('withTenantContext(appStoreVersionPlatformContext()');
    }
  });

  it('themeStudio listPackages + ecosystem listThemes platform-scoped; branding footer stays unwrapped', () => {
    const theme = read('src/services/themeStudio.service.ts');
    expect((theme.match(/withTenantContext\(themeStudioPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(theme).toContain("serviceIdentity: 'themeStudio.public'");
    const pkgStart = theme.indexOf('export async function listPackages');
    const pkgBody = theme.slice(pkgStart, theme.indexOf('export async function createAsset'));
    expect(pkgBody).toContain('withTenantContext(themeStudioPlatformContext()');
    const footer = theme.slice(theme.indexOf('export async function getBrandingFooterConfig'), theme.indexOf('export async function upsertBrandingFooterConfig'));
    expect(footer).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(footer).not.toContain('withTenantContext(');

    const eco = read('src/services/ecosystem.service.ts');
    expect((eco.match(/withTenantContext\(ecosystemPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(eco).toContain("serviceIdentity: 'ecosystem.public'");
    const thStart = eco.indexOf('export async function listThemes');
    const thBody = eco.slice(thStart, eco.indexOf('export async function activateTheme'));
    expect(thBody).toContain('withTenantContext(ecosystemPlatformContext()');
  });

  it('no RLS-bound app-store/theme read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/appStore.service.ts', 'listApps'],
      ['src/services/appStoreApp.service.ts', 'listAppStoreApps'],
      ['src/services/appStoreApp.service.ts', 'getAppStoreApp'],
      ['src/services/appStoreApp.service.ts', 'getAppStoreAppBySlug'],
      ['src/services/appStoreVersion.service.ts', 'listAppStoreVersions'],
      ['src/services/appStoreVersion.service.ts', 'getAppStoreVersion'],
      ['src/services/appStoreVersion.service.ts', 'getAppStoreVersionByKey'],
      ['src/services/appStoreVersion.service.ts', 'getLatestVersion'],
      ['src/services/themeStudio.service.ts', 'listPackages'],
      ['src/services/ecosystem.service.ts', 'listThemes'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(appStoreApp|appStoreVersion|themePackage|theme)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 40 (2026-08-12) — Vendor Store / SLA / Success read posture.
// getVendorSlaScore + getVendorPerformance + getHealthScore are the
// VENDOR's OWN console (record-derived tenant). getAverageVendorRevenue
// is a marketplace-wide benchmark (platform). getStoreSettings /
// getSlaConfig stay get-or-CREATE writers. getVendorBenchmark is an
// orchestrator (calls the two wrapped helpers as separate txs).
// Evidence: scripts/pg-evidence/vendor-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §36.
// ------------------------------------------------------------------
describe('module 40 — vendor store/sla/success read posture', () => {
  it('vendorSla.service: getVendorSlaScore runs under the record-derived tenant; getSlaConfig stays get-or-CREATE', () => {
    const svc = read('src/services/vendorSla.service.ts');
    expect((svc.match(/withTenantContext\(vendorSlaUserContext\(await resolveVendorSlaUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'vendorSla.user'");
    expect(svc).toContain("platformRole: tenantId === null ? 'SUPER_ADMIN' : null");
    expect(svc).toContain('export async function resolveVendorSlaUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    const start = svc.indexOf('export async function getVendorSlaScore');
    const body = svc.slice(start, svc.indexOf('function round2'));
    expect(body).toContain('withTenantContext(vendorSlaUserContext(');
    expect((svc.match(/withTenantContext\(getServiceContext\('vendorSla\.service'\)/g) ?? []).length).toBe(2);
  });

  it('vendorSuccess.service: performance + health record-derived; marketplace average platform-scoped', () => {
    const svc = read('src/services/vendorSuccess.service.ts');
    expect((svc.match(/withTenantContext\(vendorSuccessUserContext\(await resolveVendorSuccessUserTenant\(/g) ?? []).length).toBe(3);
    expect((svc.match(/withTenantContext\(vendorSuccessPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'vendorSuccess.user'");
    expect(svc).toContain("serviceIdentity: 'vendorSuccess.public'");
    expect(svc).toContain('export async function resolveVendorSuccessUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['getVendorPerformance', 'getHealthScore', 'aiBusinessCoachSuggestion']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter vendorSuccessUserContext`).toContain('withTenantContext(vendorSuccessUserContext(');
    }
    const avgStart = svc.indexOf('export async function getAverageVendorRevenue');
    const avgBody = svc.slice(avgStart, svc.indexOf('export async function getVendorPerformance'));
    expect(avgBody).toContain('withTenantContext(vendorSuccessPlatformContext()');
  });

  it('vendorStore.service: settings run under the record-derived vendor tenant (dashboard audit)', () => {
    const svc = read('src/services/vendorStore.service.ts');
    const start = svc.indexOf('export async function getStoreSettings');
    const body = svc.slice(start, svc.indexOf('export async function updateStoreSettings'));
    // The ambient wrapper rejected every real vendor NOT_VENDOR (the
    // nested identity read was hidden by the NULL-GUC outer tx) and its
    // lazy create stamped NULL tenant. Both settings functions now
    // resolve the vendor row first, then run under that tenant.
    expect(body).toContain('resolveVendorTenant(vendorId)');
    expect(body).toContain('withTenantContext(vendorStoreUserContext(tenantId)');
    expect(svc).toContain('withFreshTenantContext(authIdentityContext()');
    expect((svc.match(/withTenantContext\(getServiceContext\('vendorStore\.service'\)/g) ?? []).length).toBe(0);
    expect((svc.match(/withTenantContext\(vendorStoreUserContext\(tenantId\)/g) ?? []).length).toBe(2);
  });

  it('no RLS-bound vendor sla/success read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/vendorSla.service.ts', 'getVendorSlaScore'],
      ['src/services/vendorSuccess.service.ts', 'getAverageVendorRevenue'],
      ['src/services/vendorSuccess.service.ts', 'getVendorPerformance'],
      ['src/services/vendorSuccess.service.ts', 'getHealthScore'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 3000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(order|vendorSla|vendorPerformance|vendorHealthScore)\.(findUnique|findFirst|findMany|count|groupBy)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 41 (2026-08-12) — Media / Files read posture.
// listMedia is a PUBLIC by-product-id mall gallery. Asset register
// + assignment list/by-id/current are PUBLIC read-only routes.
// Content-intelligence DAM + transcode + document library + EAM
// lists are AUTH but not user-filtered. Writers stay ambient
// (phases 3/4). Evidence: scripts/pg-evidence/media-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §37.
// ------------------------------------------------------------------
describe('module 41 — media/files read posture', () => {
  it('productMedia.service: listMedia runs platform-scoped; 6 writers stay ambient', () => {
    const svc = read('src/services/productMedia.service.ts');
    expect((svc.match(/withTenantContext\(productMediaPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'productMedia.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    const start = svc.indexOf('export async function listMedia');
    const body = svc.slice(start, svc.indexOf('export async function add360Images'));
    expect(body).toContain('withTenantContext(productMediaPlatformContext()');
    expect((svc.match(/withTenantContext\(getServiceContext\('productMedia\.service'\)/g) ?? []).length).toBe(6);
  });

  it('asset + assetAssignment + enterpriseAsset: public/auth lists run platform-scoped', () => {
    const asset = read('src/services/asset.service.ts');
    expect((asset.match(/withTenantContext\(assetPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(asset).toContain("serviceIdentity: 'asset.public'");
    for (const fn of ['listAssets', 'getAsset']) {
      const start = asset.indexOf(`export async function ${fn}`);
      const next = asset.indexOf('\nexport ', start + 10);
      const body = asset.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter assetPlatformContext`).toContain('withTenantContext(assetPlatformContext()');
    }

    const asg = read('src/services/assetAssignment.service.ts');
    expect((asg.match(/withTenantContext\(assetAssignmentPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(asg).toContain("serviceIdentity: 'assetAssignment.public'");
    for (const fn of ['listAssetAssignments', 'getAssetAssignment', 'getCurrentAssignment']) {
      const start = asg.indexOf(`export async function ${fn}`);
      const next = asg.indexOf('\nexport ', start + 10);
      const body = asg.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter assetAssignmentPlatformContext`).toContain('withTenantContext(assetAssignmentPlatformContext()');
    }

    const eam = read('src/services/enterpriseAsset.service.ts');
    expect((eam.match(/withTenantContext\(enterpriseAssetPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(eam).toContain("serviceIdentity: 'enterpriseAsset.public'");
    const listStart = eam.indexOf('export async function listAssets');
    const listBody = eam.slice(listStart, eam.indexOf('export async function assignAsset'));
    expect(listBody).toContain('withTenantContext(enterpriseAssetPlatformContext()');
    const mStart = eam.indexOf('export async function listMaintenance');
    const mBody = eam.slice(mStart, eam.indexOf('export async function recordDepreciation'));
    expect(mBody).toContain('withTenantContext(enterpriseAssetPlatformContext()');
  });

  it('contentIntelligence + documentManagement: DAM lists run platform-scoped', () => {
    const ci = read('src/services/contentIntelligence.service.ts');
    expect((ci.match(/withTenantContext\(contentIntelligencePlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(ci).toContain("serviceIdentity: 'contentIntelligence.public'");
    expect(ci).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listContentAssets', 'listTags', 'listClassifications', 'listTranscodeJobs']) {
      const start = ci.indexOf(`export async function ${fn}`);
      const next = ci.indexOf('\nexport ', start + 10);
      const body = ci.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter contentIntelligencePlatformContext`).toContain('withTenantContext(contentIntelligencePlatformContext()');
    }

    const docs = read('src/services/documentManagement.service.ts');
    expect((docs.match(/withTenantContext\(documentManagementPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(docs).toContain("serviceIdentity: 'documentManagement.public'");
    const listStart = docs.indexOf('export async function listDocuments');
    const listBody = docs.slice(listStart, docs.indexOf('export async function getDocument'));
    expect(listBody).toContain('withTenantContext(documentManagementPlatformContext()');
    const getStart = docs.indexOf('export async function getDocument');
    const getBody = docs.slice(getStart, docs.indexOf('export async function newVersion'));
    expect(getBody).toContain('withTenantContext(documentManagementPlatformContext()');
  });

  it('no RLS-bound media/files read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/productMedia.service.ts', 'listMedia'],
      ['src/services/asset.service.ts', 'listAssets'],
      ['src/services/asset.service.ts', 'getAsset'],
      ['src/services/assetAssignment.service.ts', 'listAssetAssignments'],
      ['src/services/assetAssignment.service.ts', 'getAssetAssignment'],
      ['src/services/assetAssignment.service.ts', 'getCurrentAssignment'],
      ['src/services/enterpriseAsset.service.ts', 'listAssets'],
      ['src/services/enterpriseAsset.service.ts', 'listMaintenance'],
      ['src/services/contentIntelligence.service.ts', 'listContentAssets'],
      ['src/services/contentIntelligence.service.ts', 'listTags'],
      ['src/services/contentIntelligence.service.ts', 'listClassifications'],
      ['src/services/contentIntelligence.service.ts', 'listTranscodeJobs'],
      ['src/services/documentManagement.service.ts', 'listDocuments'],
      ['src/services/documentManagement.service.ts', 'getDocument'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 3000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(productMedia|asset|assetAssignment|assetMaintenance|contentAsset|contentTag|contentClassification|transcodeJob|managedDocument)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 42 (2026-08-12) — Livestream read posture.
// listStreams / getStream are PUBLIC mall surfaces. vendorStreams
// is the VENDOR's OWN console (record-derived tenant). Product
// stream sessions stay on the module-21 wrappers. Writers stay
// ambient (phase 4). Evidence: scripts/pg-evidence/livestream-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §38.
// ------------------------------------------------------------------
describe('module 42 — livestream read posture', () => {
  it('livestream.service: listStreams + getStream + incrementViewerCount run platform-scoped', () => {
    const svc = read('src/services/livestream.service.ts');
    expect((svc.match(/withTenantContext\(livestreamPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'livestream.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listStreams', 'getStream', 'incrementViewerCount']) {
      // Match the exact signature start, not a prefix: `getStream` would
      // otherwise bind to `getStreamIngestCredentials`, which is a different
      // (owner-scoped) function and would silently stop guarding getStream.
      const start = svc.indexOf(`export async function ${fn}(`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 3000);
      expect(body, `${fn} must enter livestreamPlatformContext`).toContain('withTenantContext(livestreamPlatformContext()');
    }
    // 5 owner-authenticated operations: getStreamIngestCredentials, createStream,
    // updateStream, startStream, endStream.
    expect((svc.match(/withTenantContext\(getServiceContext\('livestream\.service'\)/g) ?? []).length).toBe(5);
  });

  it('livestream.service: vendorStreams runs under the record-derived tenant', () => {
    const svc = read('src/services/livestream.service.ts');
    expect((svc.match(/withTenantContext\(livestreamUserContext\(await resolveLivestreamUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'livestream.user'");
    expect(svc).toContain('export async function resolveLivestreamUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    const start = svc.indexOf('export async function vendorStreams');
    const body = svc.slice(start, start + 2500);
    expect(body).toContain('withTenantContext(livestreamUserContext(');
  });

  it('no RLS-bound livestream read runs before its wrapper open', () => {
    const svc = read('src/services/livestream.service.ts');
    for (const fn of ['listStreams', 'getStream', 'vendorStreams']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 3500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(liveStream|liveStreamProduct|user)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 43 (2026-08-12) — B2B read posture.
// Admin / unscoped account+PO+quote lists are platform consoles.
// Owner/vendor-filtered lists are the USER's OWN data. Public
// by-id / by-reg / by-quote-number + quote consoles are platform.
// Procurement supplier/tender/bid/contract lists are AUTH
// consoles. procurementDashboard stays get-or-CREATE.
// Evidence: scripts/pg-evidence/b2b-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §39.
// ------------------------------------------------------------------
describe('module 43 — b2b read posture', () => {
  it('b2b.service: admin lists platform-scoped; owner/vendor lists record-derived', () => {
    const svc = read('src/services/b2b.service.ts');
    expect((svc.match(/withTenantContext\(b2bPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect((svc.match(/withTenantContext\(b2bUserContext\(await resolveB2BUserTenant\(/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'b2b.public'");
    expect(svc).toContain("serviceIdentity: 'b2b.user'");
    expect(svc).toContain('export async function resolveB2BUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['listB2BAccounts', 'listPurchaseOrders', 'listQuotes']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must split platform vs user`).toContain('withTenantContext(b2bPlatformContext()');
      expect(body, `${fn} must split platform vs user`).toContain('withTenantContext(b2bUserContext(');
    }
    const teamStart = svc.indexOf('export async function listTeams');
    const teamBody = svc.slice(teamStart, svc.indexOf('export async function createQuote'));
    expect(teamBody).toContain('withTenantContext(b2bPlatformContext()');
    expect((svc.match(/withTenantContext\(getServiceContext\('b2b\.service'\)/g) ?? []).length).toBe(9);
  });

  it('b2bAccount + b2bQuote: public/by-id/by-number platform; by-owner record-derived', () => {
    const acct = read('src/services/b2bAccount.service.ts');
    expect((acct.match(/withTenantContext\(b2bAccountPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect((acct.match(/withTenantContext\(b2bAccountUserContext\(await resolveB2BAccountUserTenant\(/g) ?? []).length).toBe(1);
    expect(acct).toContain("serviceIdentity: 'b2bAccount.public'");
    expect(acct).toContain("serviceIdentity: 'b2bAccount.user'");
    for (const fn of ['listB2BAccounts', 'getB2BAccount', 'getB2BAccountByRegNumber']) {
      const start = acct.indexOf(`export async function ${fn}`);
      const next = acct.indexOf('\nexport ', start + 10);
      const body = acct.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter b2bAccountPlatformContext`).toContain('withTenantContext(b2bAccountPlatformContext()');
    }
    const ownStart = acct.indexOf('export async function getB2BAccountsByOwner');
    const ownBody = acct.slice(ownStart, acct.indexOf('export async function updateB2BAccount'));
    expect(ownBody).toContain('withTenantContext(b2bAccountUserContext(');

    const qt = read('src/services/b2bQuote.service.ts');
    expect((qt.match(/withTenantContext\(b2bQuotePlatformContext\(\)/g) ?? []).length).toBe(7);
    expect(qt).toContain("serviceIdentity: 'b2bQuote.public'");
    for (const fn of ['listB2BQuotes', 'getB2BQuote', 'getB2BQuoteByNumber', 'getB2BQuotesByAccount', 'getB2BQuotesByVendor', 'getQuotesNeedingFollowUp', 'getExpiredQuotes']) {
      const start = qt.indexOf(`export async function ${fn}`);
      const next = qt.indexOf('\nexport ', start + 10);
      const body = qt.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter b2bQuotePlatformContext`).toContain('withTenantContext(b2bQuotePlatformContext()');
    }
  });

  it('procurement.service: list consoles platform-scoped; dashboard stays get-or-CREATE', () => {
    const svc = read('src/services/procurement.service.ts');
    expect((svc.match(/withTenantContext\(procurementPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'procurement.public'");
    for (const fn of ['listSuppliers', 'listTenders', 'listBids', 'listContracts']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter procurementPlatformContext`).toContain('withTenantContext(procurementPlatformContext()');
    }
    const dash = svc.slice(svc.indexOf('export async function procurementDashboard'));
    expect(dash).toContain("withTenantContext(getServiceContext('procurement.service')");
    const ctrl = read('src/controllers/procurement.controller.ts');
    expect(ctrl).not.toContain('new PrismaClient(prismaClientOptions())');
  });

  it('no RLS-bound b2b read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/b2b.service.ts', 'listB2BAccounts'],
      ['src/services/b2b.service.ts', 'listPurchaseOrders'],
      ['src/services/b2b.service.ts', 'listTeams'],
      ['src/services/b2b.service.ts', 'listQuotes'],
      ['src/services/b2bAccount.service.ts', 'listB2BAccounts'],
      ['src/services/b2bAccount.service.ts', 'getB2BAccount'],
      ['src/services/b2bAccount.service.ts', 'getB2BAccountByRegNumber'],
      ['src/services/b2bAccount.service.ts', 'getB2BAccountsByOwner'],
      ['src/services/b2bQuote.service.ts', 'listB2BQuotes'],
      ['src/services/b2bQuote.service.ts', 'getB2BQuote'],
      ['src/services/b2bQuote.service.ts', 'getB2BQuoteByNumber'],
      ['src/services/b2bQuote.service.ts', 'getExpiredQuotes'],
      ['src/services/procurement.service.ts', 'listSuppliers'],
      ['src/services/procurement.service.ts', 'listTenders'],
      ['src/services/procurement.service.ts', 'listBids'],
      ['src/services/procurement.service.ts', 'listContracts'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 3000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(b2BAccount|purchaseOrder|b2BTeam|b2BQuote|supplierRegistration|tender|bid|contractManagement)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 44 (2026-08-12) — Omnichannel / POS edge read posture.
// listChannels / listChannelOrders are AUTH admin consoles
// (channel names are globally unique). listDevices / listQueue
// are AUTH POS/edge consoles (not user-filtered). Writers stay
// ambient (phase 4). Evidence: scripts/pg-evidence/omnichannel-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §40.
// ------------------------------------------------------------------
describe('module 44 — omnichannel/pos-edge read posture', () => {
  it('omnichannel.service: listChannels + listChannelOrders run platform-scoped; writers stay ambient', () => {
    const svc = read('src/services/omnichannel.service.ts');
    expect((svc.match(/withTenantContext\(omnichannelPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'omnichannel.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('names are globally unique');
    for (const fn of ['listChannels', 'listChannelOrders']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter omnichannelPlatformContext`).toContain('withTenantContext(omnichannelPlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('omnichannel\.service'\)/g) ?? []).length).toBe(3);
  });

  it('edgeOffline.service: listDevices + listQueue run platform-scoped; writers stay ambient', () => {
    const svc = read('src/services/edgeOffline.service.ts');
    expect((svc.match(/withTenantContext\(edgeOfflinePlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'edgeOffline.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('POS reuses omnichannel');
    for (const fn of ['listDevices', 'listQueue']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter edgeOfflinePlatformContext`).toContain('withTenantContext(edgeOfflinePlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('edgeOffline\.service'\)/g) ?? []).length).toBe(6);
  });

  it('no RLS-bound omnichannel/POS read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/omnichannel.service.ts', 'listChannels'],
      ['src/services/omnichannel.service.ts', 'listChannelOrders'],
      ['src/services/edgeOffline.service.ts', 'listDevices'],
      ['src/services/edgeOffline.service.ts', 'listQueue'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(omnichannelChannel|channelOrder|channelInventorySync|edgeDevice|offlineQueue)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 45 (2026-08-12) — Image / Voice Search read posture.
// searchByImage is a PUBLIC mall surface. Voice STT has no Prisma
// (feeds searchProducts — module 14). Writers stay ambient (phase 4);
// session 36 module 3 promoted reindexAllProductImages (a platform-admin
// mall operation) to the same platform scope — index rows still inherit
// each product's OWN tenant_id, so isolation is unchanged.
// Evidence: scripts/pg-evidence/imagesearch-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §41.
// ------------------------------------------------------------------
describe('module 45 — image/voice search read posture', () => {
  it('imageSearch.service: every product read is platform-scoped; the indexer writes under the product tenant', () => {
    const svc = read('src/services/imageSearch.service.ts');
    // 8 platform-scoped reads: searchByImage (the public visual-search mall),
    // reindexAllProductImages (admin re-hash sweep: the product read + the
    // index-row write loop), clearVisualIndexIfStillCurrent (session 36
    // module 3), visualIndexStats — the coverage probe behind GET
    // /search/capabilities, which must report "no product images are indexed
    // yet" truthfully instead of letting the UI show an empty grid that looks
    // like a working feature — indexProductImage's product lookup, and the
    // backfillMissingProductImages sweep pair (the missing-image count and the
    // remaining-work read behind the visual-index backfill sweep). The indexer
    // used to read that product under an ambient service context (NULL tenant
    // GUC), which under FORCE RLS sees no row at all: it threw
    // PRODUCT_NOT_FOUND for existing products, the post-commit hook swallowed
    // it, and the visual index silently stayed empty.
    expect((svc.match(/withTenantContext\(imageSearchPlatformContext\(\)/g) ?? []).length).toBe(8);
    expect(svc).toContain("serviceIdentity: 'imageSearch.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain('public visual-search mall');
    const start = svc.indexOf('export async function searchByImage');
    const next = svc.indexOf('\nexport ', start + 10);
    const body = svc.slice(start, next > 0 ? next : start + 2500);
    expect(body).toContain('withTenantContext(imageSearchPlatformContext()');
    // No ambient service context is left in this module: the index WRITE runs
    // under the product's own tenant GUC (constructed inline from the row it
    // just read), so the `tenant_isolation` WITH CHECK still stamps and
    // enforces the product's tenant — isolation is preserved, and the read no
    // longer depends on a NULL-GUC posture that FORCE RLS rejects.
    expect((svc.match(/withTenantContext\(getServiceContext\('imageSearch\.service'\)/g) ?? []).length).toBe(0);
    // No import either: this module has no ambient-context code path left.
    expect(svc).not.toMatch(/getServiceContext[,}]|getServiceContext\(/);
    expect(svc).toContain("serviceIdentity: 'imageSearch.index'");
  });

  it('voiceSearch.service: transcribeAudio stays unwrapped (no Prisma; feeds module-14 search)', () => {
    const svc = read('src/services/voiceSearch.service.ts');
    expect(svc).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(svc).not.toContain('withTenantContext(');
    expect(svc).not.toContain('PrismaClient');
    expect(svc).not.toContain('prisma.');
    const start = svc.indexOf('export async function transcribeAudio');
    const body = svc.slice(start);
    expect(body).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(body).not.toContain('withTenantContext(');
  });

  it('no RLS-bound visual-index read runs before its wrapper open', () => {
    const svc = read('src/services/imageSearch.service.ts');
    const start = svc.indexOf('export async function searchByImage');
    const next = svc.indexOf('\nexport ', start + 10);
    const body = svc.slice(start, next > 0 ? next : start + 2500);
    const wrapperAt = body.indexOf('withTenantContext(');
    const firstRead = body.search(/prisma\.(productVisualIndex|product)\.(findUnique|findFirst|findMany|count)/);
    expect(wrapperAt).toBeGreaterThan(-1);
    expect(firstRead, 'searchByImage: read before wrapper open').toBeGreaterThan(wrapperAt);
  });
});

// ------------------------------------------------------------------
// Module 46 (2026-08-12) — Customer Care / AI Workforce / Support
// Tickets read posture.
// getTimeline + crm360.customer360 are USER-owned. listSegments +
// care-agent/escalation/analytics/supervision + AI-OS catalogs +
// commerce-OS agent/task lists are AUTH admin consoles.
// listCareConversations splits customer vs admin.
// getOrCreate360Profile stays get-or-CREATE.
// Evidence: scripts/pg-evidence/customercare-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §42.
// ------------------------------------------------------------------
describe('module 46 — customer care/ai workforce/support tickets read posture', () => {
  it('customer360 + crm360: timeline/360 record-derived; segments platform; getOrCreate stays writer', () => {
    const c360 = read('src/services/customer360.service.ts');
    // getTimeline and listOwnSupportTickets are both user-owned reads.
    expect((c360.match(/withTenantContext\(customer360UserContext\(await resolveCustomer360UserTenant\(/g) ?? []).length).toBe(2);
    expect(c360).toContain("serviceIdentity: 'customer360.user'");
    expect(c360).toContain('export async function resolveCustomer360UserTenant(userId: number): Promise<number | null>');
    expect(c360).toContain('withTenantContext(authIdentityContext()');
    const tl = c360.slice(c360.indexOf('export async function getTimeline'), c360.indexOf('export async function createSupportTicket'));
    expect(tl).toContain('withTenantContext(customer360UserContext(');
    expect((c360.match(/withTenantContext\(getServiceContext\('customer360\.service'\)/g) ?? []).length).toBe(4);

    const crm = read('src/services/crm360.service.ts');
    expect((crm.match(/withTenantContext\(crm360PlatformContext\(\)/g) ?? []).length).toBe(1);
    expect((crm.match(/withTenantContext\(crm360UserContext\(await resolveCrm360UserTenant\(/g) ?? []).length).toBe(1);
    expect(crm).toContain("serviceIdentity: 'crm360.admin'");
    expect(crm).toContain("serviceIdentity: 'crm360.user'");
    expect((crm.match(/withTenantContext\(getServiceContext\('crm360\.service'\)/g) ?? []).length).toBe(1);
  });

  it('customerCareWorkforce: admin lists platform-scoped; conversations split user vs admin', () => {
    const svc = read('src/services/customerCareWorkforce.service.ts');
    expect((svc.match(/withTenantContext\(customerCarePlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'customerCareWorkforce.admin'");
    expect(svc).toContain("serviceIdentity: 'customerCareWorkforce.user'");
    expect(svc).toContain('export async function resolveCustomerCareUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['listProfiles', 'listEscalations', 'listAnalytics', 'listSupervisionEvents']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter customerCarePlatformContext`).toContain('withTenantContext(customerCarePlatformContext()');
    }
    const conv = svc.slice(svc.indexOf('export async function listCareConversations'), svc.indexOf('export async function updateCareConversation'));
    expect(conv).toContain('customerCareUserContext(await resolveCustomerCareUserTenant(');
    expect(conv).toContain('customerCarePlatformContext()');
    expect((svc.match(/withTenantContext\(getServiceContext\('customerCareWorkforce\.service'\)/g) ?? []).length).toBe(9);
  });

  it('aiAgentOs + commerceOS: workforce catalogs platform-scoped; writers stay ambient', () => {
    const os = read('src/services/aiAgentOs.service.ts');
    expect((os.match(/withTenantContext\(aiAgentOsPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(os).toContain("serviceIdentity: 'aiAgentOs.admin'");
    expect(os).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listDepartments', 'listMemories', 'listTools']) {
      const start = os.indexOf(`export async function ${fn}`);
      const next = os.indexOf('\nexport ', start + 10);
      const body = os.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter aiAgentOsPlatformContext`).toContain('withTenantContext(aiAgentOsPlatformContext()');
    }
    expect((os.match(/withTenantContext\(getServiceContext\('aiAgentOs\.service'\)/g) ?? []).length).toBe(9);

    const cos = read('src/services/commerceOS.service.ts');
    expect((cos.match(/withTenantContext\(commerceOsAgentPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(cos).toContain("serviceIdentity: 'commerceOS.admin'");
    const ag = cos.slice(cos.indexOf('export async function listAgents'), cos.indexOf('export async function activateAgent'));
    expect(ag).toContain('withTenantContext(commerceOsAgentPlatformContext()');
    const tk = cos.slice(cos.indexOf('export async function listTasks'), cos.indexOf('export async function createIdentity'));
    expect(tk).toContain('withTenantContext(commerceOsAgentPlatformContext()');
    expect((cos.match(/withTenantContext\(getServiceContext\('commerceOS\.service'\)/g) ?? []).length).toBe(12);
  });

  it('no RLS-bound care/workforce read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/customer360.service.ts', 'getTimeline'],
      ['src/services/crm360.service.ts', 'listSegments'],
      ['src/services/crm360.service.ts', 'customer360'],
      ['src/services/customerCareWorkforce.service.ts', 'listProfiles'],
      ['src/services/customerCareWorkforce.service.ts', 'listCareConversations'],
      ['src/services/customerCareWorkforce.service.ts', 'listEscalations'],
      ['src/services/customerCareWorkforce.service.ts', 'listAnalytics'],
      ['src/services/customerCareWorkforce.service.ts', 'listSupervisionEvents'],
      ['src/services/aiAgentOs.service.ts', 'listDepartments'],
      ['src/services/aiAgentOs.service.ts', 'listMemories'],
      ['src/services/aiAgentOs.service.ts', 'listTools'],
      ['src/services/commerceOS.service.ts', 'listAgents'],
      ['src/services/commerceOS.service.ts', 'listTasks'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 3000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(customerInteraction|customerSegment|order|review|wallet|wishlistItem|loyaltyAccount|searchHistory|aiAgent|aiAgentProfile|customerCareConversation|escalationCase|customerCareAnalytics|agentSupervisionEvent|aiAgentDepartment|aiAgentMemory|aiAgentTool|aiAgentTask)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 47 (2026-08-12) — WhatsApp Commerce read posture.
// wa_id federation is PLATFORM identity resolution. Cart +
// order-by-number are USER-owned. Channel catalog is platform
// (unique name). secret_entries is platform-global (unwrapped).
// getOrCreateContext / resolveOrCreateIdentity stay get-or-CREATE.
// Shopping search/product/order list delegates to already-wrapped
// services. Evidence: scripts/pg-evidence/whatsapp-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §43.
// ------------------------------------------------------------------
describe('module 47 — whatsapp commerce read posture', () => {
  it('config: channel catalog platform-scoped; secret_entries stay unwrapped; writers ambient', () => {
    const svc = read('src/services/whatsapp/whatsApp.config.service.ts');
    expect((svc.match(/withTenantContext\(whatsAppConfigPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'whatsapp.config'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    const ch = svc.slice(svc.indexOf('async function getChannel'), svc.indexOf('export async function getWhatsAppPublicConfig'));
    expect(ch).toContain('withTenantContext(whatsAppConfigPlatformContext()');
    const full = svc.slice(svc.indexOf('export async function getWhatsAppFullConfig'), svc.indexOf('export async function saveWhatsAppConfig'));
    expect(full).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(full).toContain('secret_entries is');
    expect((svc.match(/withTenantContext\(getServiceContext\('whatsapp\.whatsApp\.config\.service'\)/g) ?? []).length).toBe(2);
  });

  it('identity: wa_id lookup + verify platform-scoped; get-or-CREATE stays writer', () => {
    const svc = read('src/services/whatsapp/whatsApp.identity.service.ts');
    expect((svc.match(/withTenantContext\(whatsAppIdentityPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'whatsapp.identity'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['resolveUserForWaId', 'isVerifiedIdentity']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter whatsAppIdentityPlatformContext`).toContain('withTenantContext(whatsAppIdentityPlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('whatsapp\.whatsApp\.identity\.service'\)/g) ?? []).length).toBe(2);
  });

  it('cart + shopping: user-owned cart/order-by-number; delegates stay unwrapped', () => {
    const cart = read('src/services/whatsapp/whatsApp.cart.ts');
    expect((cart.match(/withTenantContext\(whatsAppCartUserContext\(await resolveWhatsAppCartUserTenant\(/g) ?? []).length).toBe(1);
    expect(cart).toContain("serviceIdentity: 'whatsapp.cart'");
    expect(cart).toContain('export async function resolveWhatsAppCartUserTenant(userId: number): Promise<number | null>');
    expect(cart).toContain('withTenantContext(authIdentityContext()');
    const shop = read('src/services/whatsapp/whatsApp.shopping.service.ts');
    const find = shop.slice(shop.indexOf('export async function findOrderByNumber'));
    expect(find).toContain('withTenantContext(orderUserContext(await resolveOrderUserTenant(');
    const search = shop.slice(shop.indexOf('export async function searchWmpcProducts'), shop.indexOf('export async function imageSearchWmpc'));
    expect(search).not.toContain('withTenantContext(');
    const care = read('src/services/whatsapp/whatsApp.care.service.ts');
    expect((care.match(/withTenantContext\(getServiceContext\('whatsapp\.whatsApp\.care\.service'\)/g) ?? []).length).toBe(2);
  });

  it('no RLS-bound whatsapp read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/whatsapp/whatsApp.identity.service.ts', 'resolveUserForWaId'],
      ['src/services/whatsapp/whatsApp.identity.service.ts', 'isVerifiedIdentity'],
      ['src/services/whatsapp/whatsApp.cart.ts', 'getCartForUser'],
      ['src/services/whatsapp/whatsApp.shopping.service.ts', 'findOrderByNumber'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(identityFederation|user|cartSession|order|omnichannelChannel)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 48 (2026-08-12) — Workflow / Governance read posture.
// Workflow lists, governance bodies/policies/SOPs/checklists/
// risks/radar, policy versions/approvals/enforcements/evidence,
// marketplace review cases, and command-center dashboards/alerts
// are AUTH admin consoles. seedExampleWorkflows stays a seed
// writer. upsertComplianceDashboard stays get-or-CREATE.
// Identity / contract lists stay for later modules.
// Evidence: scripts/pg-evidence/workflow-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §44.
// ------------------------------------------------------------------
describe('module 48 — workflow/governance read posture', () => {
  it('workflow.service: admin lists platform-scoped; seed stays writer; writers ambient', () => {
    const svc = read('src/services/workflow.service.ts');
    expect((svc.match(/withTenantContext\(workflowPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'workflow.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listWorkflows', 'listRuns', 'listVersions', 'auditLogs']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter workflowPlatformContext`).toContain('withTenantContext(workflowPlatformContext()');
    }
    const seed = svc.slice(svc.indexOf('export async function seedExampleWorkflows'));
    expect(seed).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(seed).not.toContain('withTenantContext(');
    expect((svc.match(/withTenantContext\(getServiceContext\('workflow\.service'\)/g) ?? []).length).toBe(4);
  });

  it('governanceCharter + marketplaceGovernance: admin lists platform-scoped; writers ambient', () => {
    const ch = read('src/services/governanceCharter.service.ts');
    expect((ch.match(/withTenantContext\(governanceCharterPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(ch).toContain("serviceIdentity: 'governanceCharter.admin'");
    expect(ch).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listBodies', 'listCharterMembers']) {
      const start = ch.indexOf(`export async function ${fn}`);
      const next = ch.indexOf('\nexport ', start + 10);
      const body = ch.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter governanceCharterPlatformContext`).toContain('withTenantContext(governanceCharterPlatformContext()');
    }
    expect((ch.match(/withTenantContext\(getServiceContext\('governanceCharter\.service'\)/g) ?? []).length).toBe(2);

    const mg = read('src/services/marketplaceGovernance.service.ts');
    expect((mg.match(/withTenantContext\(marketplaceGovernancePlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(mg).toContain("serviceIdentity: 'marketplaceGovernance.admin'");
    const rc = mg.slice(mg.indexOf('export async function listReviewCases'), mg.indexOf('export async function resolveReviewCase'));
    expect(rc).toContain('withTenantContext(marketplaceGovernancePlatformContext()');
    expect((mg.match(/withTenantContext\(getServiceContext\('marketplaceGovernance\.service'\)/g) ?? []).length).toBe(2);
  });

  it('governanceRepository + policyManagement: admin catalogs platform-scoped; dashboard stays writer', () => {
    const repo = read('src/services/governanceRepository.service.ts');
    expect((repo.match(/withTenantContext\(governanceRepositoryPlatformContext\(\)/g) ?? []).length).toBe(6);
    expect(repo).toContain("serviceIdentity: 'governanceRepository.admin'");
    expect(repo).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listMetadataSchemas', 'listPolicies', 'listSops', 'listChecklists', 'listRisks', 'listRadar']) {
      const start = repo.indexOf(`export async function ${fn}`);
      const next = repo.indexOf('\nexport ', start + 10);
      const body = repo.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter governanceRepositoryPlatformContext`).toContain('withTenantContext(governanceRepositoryPlatformContext()');
    }
    expect((repo.match(/withTenantContext\(getServiceContext\('governanceRepository\.service'\)/g) ?? []).length).toBe(6);

    const pol = read('src/services/policyManagement.service.ts');
    expect((pol.match(/withTenantContext\(policyManagementPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(pol).toContain("serviceIdentity: 'policyManagement.admin'");
    for (const fn of ['listPolicyVersions', 'listPolicyApprovals', 'listEnforcements', 'listEvidence']) {
      const start = pol.indexOf(`export async function ${fn}`);
      const next = pol.indexOf('\nexport ', start + 10);
      const body = pol.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter policyManagementPlatformContext`).toContain('withTenantContext(policyManagementPlatformContext()');
    }
    const dash = pol.slice(pol.indexOf('export async function upsertComplianceDashboard'), pol.indexOf('export async function attachEvidence'));
    expect(dash).toContain("withTenantContext(getServiceContext('policyManagement.service')");
    expect(dash).not.toContain('policyManagementPlatformContext');
    expect((pol.match(/withTenantContext\(getServiceContext\('policyManagement\.service'\)/g) ?? []).length).toBe(5);
  });

  it('commerceOS command-center: dashboards/alerts platform-scoped; writers stay ambient', () => {
    const cos = read('src/services/commerceOS.service.ts');
    expect((cos.match(/withTenantContext\(commerceOsCommandPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect((cos.match(/withTenantContext\(commerceOsAgentPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(cos).toContain("serviceIdentity: 'commerceOS.command'");
    expect(cos).toContain("serviceIdentity: 'commerceOS.admin'");
    const db = cos.slice(cos.indexOf('export async function listDashboards'), cos.indexOf('export async function createAlert'));
    expect(db).toContain('withTenantContext(commerceOsCommandPlatformContext()');
    const al = cos.slice(cos.indexOf('export async function listAlerts'), cos.indexOf('export async function acknowledgeAlert'));
    expect(al).toContain('withTenantContext(commerceOsCommandPlatformContext()');
    expect((cos.match(/withTenantContext\(getServiceContext\('commerceOS\.service'\)/g) ?? []).length).toBe(12);
  });

  it('no RLS-bound workflow/governance read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/workflow.service.ts', 'listWorkflows'],
      ['src/services/workflow.service.ts', 'listRuns'],
      ['src/services/workflow.service.ts', 'listVersions'],
      ['src/services/workflow.service.ts', 'auditLogs'],
      ['src/services/governanceCharter.service.ts', 'listBodies'],
      ['src/services/governanceCharter.service.ts', 'listCharterMembers'],
      ['src/services/governanceRepository.service.ts', 'listMetadataSchemas'],
      ['src/services/governanceRepository.service.ts', 'listPolicies'],
      ['src/services/governanceRepository.service.ts', 'listSops'],
      ['src/services/governanceRepository.service.ts', 'listChecklists'],
      ['src/services/governanceRepository.service.ts', 'listRisks'],
      ['src/services/governanceRepository.service.ts', 'listRadar'],
      ['src/services/policyManagement.service.ts', 'listPolicyVersions'],
      ['src/services/policyManagement.service.ts', 'listPolicyApprovals'],
      ['src/services/policyManagement.service.ts', 'listEnforcements'],
      ['src/services/policyManagement.service.ts', 'listEvidence'],
      ['src/services/marketplaceGovernance.service.ts', 'listReviewCases'],
      ['src/services/commerceOS.service.ts', 'listDashboards'],
      ['src/services/commerceOS.service.ts', 'listAlerts'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(workflow|workflowRun|workflowVersion|workflowAuditLog|governanceBody|charterMember|metadataSchema|governancePolicy|sop|complianceChecklist|riskRegister|technologyRadar|policyVersion|policyApproval|policyEnforcement|evidenceItem|marketplaceReviewCase|commandCenterDashboard|operationalAlert)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: missing wrapper`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 49 (2026-08-12) — Data Platform / Mesh / Content Intelligence
// read posture.
// Catalog / quality / compliance reports, data products / contracts,
// twin assets / networks / replays, and knowledge-graph nodes / edges
// / semantic search are AUTH admin consoles. Content-intelligence DAM
// lists stay on module 41. BI reports stay on module 17.
// semanticSearch moved off ambient getServiceContext (census 863 → 862).
// Evidence: scripts/pg-evidence/dataplatform-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §45.
// ------------------------------------------------------------------
describe('module 49 — data platform/mesh read posture', () => {
  it('dataGovernance: catalog + quality/compliance reports platform-scoped; controller has no PrismaClient', () => {
    const svc = read('src/services/dataGovernance.service.ts');
    // +1 since the marketplace RFQ lineage writer (2026-08-12):
    // recordDataLineage resolves the source catalog row platform-scoped.
    expect((svc.match(/withTenantContext\(dataGovernancePlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'dataGovernance.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listCatalog', 'listQualityReports', 'listComplianceReports']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter dataGovernancePlatformContext`).toContain('withTenantContext(dataGovernancePlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('dataGovernance\.service'\)/g) ?? []).length).toBe(5);
    const ctrl = read('src/controllers/dataGovernance.controller.ts');
    expect(ctrl).not.toContain('new PrismaClient(prismaClientOptions())');
    expect(ctrl).toContain('svc.listQualityReports');
    expect(ctrl).toContain('svc.listComplianceReports');
  });

  it('dataMesh + digitalTwin: admin catalogs platform-scoped; writers ambient', () => {
    const mesh = read('src/services/dataMesh.service.ts');
    expect((mesh.match(/withTenantContext\(dataMeshPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(mesh).toContain("serviceIdentity: 'dataMesh.admin'");
    for (const fn of ['listDataProducts', 'listDataContracts']) {
      const start = mesh.indexOf(`export async function ${fn}`);
      const next = mesh.indexOf('\nexport ', start + 10);
      const body = mesh.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter dataMeshPlatformContext`).toContain('withTenantContext(dataMeshPlatformContext()');
    }
    expect((mesh.match(/withTenantContext\(getServiceContext\('dataMesh\.service'\)/g) ?? []).length).toBe(2);

    const twin = read('src/services/digitalTwin.service.ts');
    expect((twin.match(/withTenantContext\(digitalTwinPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(twin).toContain("serviceIdentity: 'digitalTwin.admin'");
    const assets = twin.slice(twin.indexOf('export async function listTwinAssets'), twin.indexOf('export async function recordEvent'));
    expect(assets).toContain('withTenantContext(digitalTwinPlatformContext()');
    expect((twin.match(/withTenantContext\(getServiceContext\('digitalTwin\.service'\)/g) ?? []).length).toBe(4);

    const net = read('src/services/digitalTwinPlatform.service.ts');
    expect((net.match(/withTenantContext\(digitalTwinNetworkPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(net).toContain("serviceIdentity: 'digitalTwinPlatform.admin'");
    for (const fn of ['listNetworks', 'listReplays']) {
      const start = net.indexOf(`export async function ${fn}`);
      const next = net.indexOf('\nexport ', start + 10);
      const body = net.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter digitalTwinNetworkPlatformContext`).toContain('withTenantContext(digitalTwinNetworkPlatformContext()');
    }
    expect((net.match(/withTenantContext\(getServiceContext\('digitalTwinPlatform\.service'\)/g) ?? []).length).toBe(3);
  });

  it('knowledgeGraph: nodes/edges/search platform-scoped; semanticSearch left ambient writers', () => {
    const svc = read('src/services/knowledgeGraph.service.ts');
    expect((svc.match(/withTenantContext\(knowledgeGraphPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'knowledgeGraph.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['semanticSearch', 'listNodes', 'listEdges']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter knowledgeGraphPlatformContext`).toContain('withTenantContext(knowledgeGraphPlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('knowledgeGraph\.service'\)/g) ?? []).length).toBe(3);
  });

  it('no RLS-bound data-platform read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/dataGovernance.service.ts', 'listCatalog'],
      ['src/services/dataGovernance.service.ts', 'listQualityReports'],
      ['src/services/dataGovernance.service.ts', 'listComplianceReports'],
      ['src/services/dataMesh.service.ts', 'listDataProducts'],
      ['src/services/dataMesh.service.ts', 'listDataContracts'],
      ['src/services/digitalTwin.service.ts', 'listTwinAssets'],
      ['src/services/digitalTwinPlatform.service.ts', 'listNetworks'],
      ['src/services/digitalTwinPlatform.service.ts', 'listReplays'],
      ['src/services/knowledgeGraph.service.ts', 'semanticSearch'],
      ['src/services/knowledgeGraph.service.ts', 'listNodes'],
      ['src/services/knowledgeGraph.service.ts', 'listEdges'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(dataCatalog|dataQualityReport|complianceReport|dataProduct|dataContract|digitalTwinAsset|digitalTwinNetwork|twinReplay|knowledgeGraphNode|knowledgeGraphEdge|semanticSearchIndex)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: missing wrapper`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 50 (2026-08-12) — Tax / AML / Financial Crime read posture.
// Tax-rule catalog + checkout tax resolution + AI suggestion are
// PLATFORM (jurisdiction+type unique). AML list/by-id/high-risk/stats
// and compliance-check lists are AUTH control-center consoles.
// Financial overview + event-bus list/get/dashboard are ADMIN consoles.
// resolveAddressTaxLocation stays unwrapped (geo platform-global).
// replayFinancialEvent stays a writer. operations.listComplianceChecks
// delegates. Evidence: scripts/pg-evidence/tax-aml-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §46.
// ------------------------------------------------------------------
describe('module 50 — tax/aml/financial-crime read posture', () => {
  it('taxIntelligence: rules + checkout + AI suggestion platform-scoped; geo stays unwrapped', () => {
    const svc = read('src/services/taxIntelligence.service.ts');
    expect((svc.match(/withTenantContext\(taxPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'taxIntelligence.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['resolveCheckoutTax', 'listTaxRules', 'aiTaxRecommendation']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 4000);
      expect(body, `${fn} must enter taxPlatformContext`).toContain('withTenantContext(taxPlatformContext()');
    }
    const geo = svc.slice(svc.indexOf('export async function resolveAddressTaxLocation'), svc.indexOf('export async function resolveCheckoutTax'));
    expect(geo).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(geo).not.toContain('withTenantContext(');
    expect((svc.match(/withTenantContext\(getServiceContext\('taxIntelligence\.service'\)/g) ?? []).length).toBe(3);
  });

  it('amlTransactionMonitoring: list/by-id/high-risk/stats platform-scoped; writers ambient', () => {
    const svc = read('src/services/amlTransactionMonitoring.service.ts');
    expect((svc.match(/withTenantContext\(amlPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(svc).toContain("serviceIdentity: 'amlTransactionMonitoring.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listAmlTransactionMonitoring', 'getAmlTransactionMonitoring', 'getHighRiskAmlTransactions', 'getAmlStatistics']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter amlPlatformContext`).toContain('withTenantContext(amlPlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('amlTransactionMonitoring\.service'\)/g) ?? []).length).toBe(3);
  });

  it('financialCrime + operations: check list platform-scoped; controller has no PrismaClient', () => {
    const svc = read('src/services/financialCrime.service.ts');
    expect((svc.match(/withTenantContext\(financialCrimePlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'financialCrime.admin'");
    const list = svc.slice(svc.indexOf('export async function listComplianceChecks'), svc.indexOf('export async function createComplianceCheck'));
    expect(list).toContain('withTenantContext(financialCrimePlatformContext()');
    expect((svc.match(/withTenantContext\(getServiceContext\('financialCrime\.service'\)/g) ?? []).length).toBe(4);
    const ctrl = read('src/controllers/financialCrime.controller.ts');
    expect(ctrl).not.toContain('new PrismaClient(prismaClientOptions())');
    expect(ctrl).toContain('svc.listComplianceChecks');
    const ops = read('src/services/operations.service.ts');
    const opList = ops.slice(ops.indexOf('export async function listComplianceChecks'), ops.indexOf('export async function resolveCheck'));
    expect(opList).toContain("import('./financialCrime.service.js')");
    expect(opList).not.toContain('prisma.complianceCheck');
  });

  it('financialOverview + financialEvents: admin consoles platform-scoped; replay stays writer', () => {
    const ov = read('src/services/financialOverview.service.ts');
    expect((ov.match(/withTenantContext\(financialOverviewPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(ov).toContain("serviceIdentity: 'financialOverview.admin'");
    const go = ov.slice(ov.indexOf('export async function getFinancialOverview'), ov.indexOf('export function assertAdmin'));
    expect(go).toContain('withTenantContext(financialOverviewPlatformContext()');

    const ev = read('src/services/financialEvents.service.ts');
    expect((ev.match(/withTenantContext\(financialEventsPlatformContext\(\)/g) ?? []).length).toBe(4);
    expect(ev).toContain("serviceIdentity: 'financialEvents.admin'");
    for (const fn of ['listFinancialEvents', 'getFinancialEvent', 'financialEventDashboard']) {
      const start = ev.indexOf(`export async function ${fn}`);
      const next = ev.indexOf('\nexport ', start + 10);
      const body = ev.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter financialEventsPlatformContext`).toContain('withTenantContext(financialEventsPlatformContext()');
    }
    const dispatch = ev.slice(ev.indexOf('export async function dispatchFinancialEvent'), ev.indexOf('export async function replayFinancialEvent'));
    expect(dispatch).toContain('withTenantContext(financialEventsPlatformContext()');
    expect(dispatch).toContain('financialEventTenantContext(eventScope.tenant_id)');
    const replay = ev.slice(ev.indexOf('export async function replayFinancialEvent'), ev.indexOf('export async function listFinancialEvents'));
    expect(replay).toContain('return dispatchFinancialEvent(eventId)');
    expect(replay).not.toContain('prisma.financialDomainEvent');
    expect((ev.match(/withTenantContext\(getServiceContext\('financialEvents\.service'\)/g) ?? []).length).toBe(1);
  });

  it('no RLS-bound tax/AML/financial-crime read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/taxIntelligence.service.ts', 'resolveCheckoutTax'],
      ['src/services/taxIntelligence.service.ts', 'listTaxRules'],
      ['src/services/taxIntelligence.service.ts', 'aiTaxRecommendation'],
      ['src/services/amlTransactionMonitoring.service.ts', 'listAmlTransactionMonitoring'],
      ['src/services/amlTransactionMonitoring.service.ts', 'getAmlTransactionMonitoring'],
      ['src/services/amlTransactionMonitoring.service.ts', 'getHighRiskAmlTransactions'],
      ['src/services/amlTransactionMonitoring.service.ts', 'getAmlStatistics'],
      ['src/services/financialCrime.service.ts', 'listComplianceChecks'],
      ['src/services/financialOverview.service.ts', 'getFinancialOverview'],
      ['src/services/financialEvents.service.ts', 'listFinancialEvents'],
      ['src/services/financialEvents.service.ts', 'getFinancialEvent'],
      ['src/services/financialEvents.service.ts', 'financialEventDashboard'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 4000);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(taxRule|taxJurisdiction|taxExemption|amlTransactionMonitoring|complianceCheck|order|escrowLedger|commissionRecord|financialDomainEvent)\.(findUnique|findFirst|findMany|count|groupBy|aggregate)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: missing wrapper`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 51 (2026-08-12) — Announcements read posture.
// listAnnouncements + getActiveBar are PUBLIC mall surfaces.
// analytics is an AUTH by-id console. getActiveBar moved off
// ambient getServiceContext (census 862 → 861). resolveAudience
// stays a dispatch helper. Evidence:
// scripts/pg-evidence/announcement-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §47.
// ------------------------------------------------------------------
describe('module 51 — announcements read posture', () => {
  it('announcement.service: list + bar + analytics + admin writes platform-scoped', () => {
    const svc = read('src/services/announcement.service.ts');
    // 8 = listAnnouncements + getActiveBar + analytics + campaignAnalytics
    // (campaignAnalytics rolls up config-driven seasonal bar clicks, which have
    // no announcement row, so it is a platform-scoped read like analytics.)
    // + create/update/status/dispatch admin writes (2026-10-19 dashboard
    // audit: the ambient wrapper failed RLS for header-less admins).
    expect((svc.match(/withTenantContext\(announcementPlatformContext\(\)/g) ?? []).length).toBe(10);
    expect(svc).toContain("serviceIdentity: 'announcement.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listAnnouncements', 'getActiveBar', 'analytics', 'createAnnouncement', 'setAnnouncementStatus']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter announcementPlatformContext`).toContain('withTenantContext(announcementPlatformContext()');
    }
    // Interaction and maintenance writes no longer rely on ambient/null tenant
    // context; all remaining contexts in this service are explicit.
    expect((svc.match(/withTenantContext\(getServiceContext\('announcement\.service'\)/g) ?? []).length).toBe(0);
  });

  it('announcement.service: resolveAudience uses a fresh platform context during dispatch', () => {
    const svc = read('src/services/announcement.service.ts');
    const start = svc.indexOf('export async function resolveAudience');
    const next = svc.indexOf('async function audit', start + 10);
    const body = svc.slice(start, next > 0 ? next : start + 2000);
    expect(body).toContain('withFreshTenantContext(announcementPlatformContext()');
    expect(body).toContain('dbtx.user.findMany');
    expect(body).not.toContain('new PrismaClient');
  });

  it('no RLS-bound announcement read runs before its wrapper open', () => {
    const svc = read('src/services/announcement.service.ts');
    for (const fn of ['listAnnouncements', 'getActiveBar', 'analytics']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.search(/with(?:Fresh)?TenantContext\(/);
      const firstRead = body.search(/(?:prisma|dbtx)\.(announcement|announcementImpression|announcementClick|announcementDismissal|announcementNotification)\.(findUnique|findFirst|findMany|count|groupBy|updateMany)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${fn}: missing wrapper`).toBeGreaterThan(-1);
      expect(firstRead, `${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 52 (2026-08-12) — Legal / Compliance pages read posture.
// Public ToS/privacy/cookie pages + admin document list are PLATFORM.
// Acceptance status needs the full active catalog (platform).
// My data-requests + GDPR export + consents/privacy-requests are
// USER-owned. Accessibility list/get + audits are public/admin
// catalogs. commerceOS listContracts is an AUTH legal console.
// Identity lists stay for user-profile. Evidence:
// scripts/pg-evidence/legal-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §48.
// ------------------------------------------------------------------
describe('module 52 — legal/compliance pages read posture', () => {
  it('legal.service: documents/acceptance/admin-requests platform; my-requests + export record-derived', () => {
    const svc = read('src/services/legal.service.ts');
    expect((svc.match(/withTenantContext\(legalPlatformContext\(\)/g) ?? []).length).toBe(4);
    // 1 after phase 9: exportUserData delegates to dataSubjectRights.service,
    // which derives the subject's tenant itself (asserted below).
    expect((svc.match(/withTenantContext\(legalUserContext\(await resolveLegalUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'legal.public'");
    expect(svc).toContain("serviceIdentity: 'legal.user'");
    expect(svc).toContain('export async function resolveLegalUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['listDocuments', 'getActiveDocument', 'getAcceptanceStatus', 'listAllDataRequests']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter legalPlatformContext`).toContain('withTenantContext(legalPlatformContext()');
    }
    // Phase 9: exportUserData now delegates to the registry-driven export in
    // dataSubjectRights.service, so the record-derived invariant moved with
    // it rather than disappearing. Both halves are asserted.
    {
      const start = svc.indexOf('export async function exportUserData');
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, 'exportUserData must delegate to the registry-driven export').toContain(
        'buildSubjectAccessExport',
      );
      const dsr = read('src/services/dataSubjectRights.service.ts');
      expect(
        (dsr.match(/withTenantContext\(subjectContext\(await resolveSubjectTenant\(/g) ?? []).length,
        'export and erasure must both run under the subject record-derived tenant',
      ).toBe(2);
      expect(dsr).toContain("serviceIdentity: 'dataSubjectRights.subject'");
      expect(dsr).toContain('withTenantContext(authIdentityContext()');
      // A rights request must never widen to a platform-wide context.
      expect(dsr).not.toContain("getServiceContext('dataSubjectRights");
    }
    for (const fn of ['listMyDataRequests']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter legalUserContext`).toContain('withTenantContext(legalUserContext(');
    }
    // 5 after phase 9: fulfillDataRequest reads the request, performs the
    // real erasure/export, then closes it in a separate scoped transaction;
    // exportUserData's own wrapper moved into dataSubjectRights.service.
    expect((svc.match(/withTenantContext\(getServiceContext\('legal\.service'\)/g) ?? []).length).toBe(5);
  });

  it('consentPrivacy.service: consents + privacy requests run under the record-derived tenant', () => {
    const svc = read('src/services/consentPrivacy.service.ts');
    expect((svc.match(/withTenantContext\(consentUserContext\(await resolveConsentUserTenant\(/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'consentPrivacy.user'");
    expect(svc).toContain('export async function resolveConsentUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    for (const fn of ['listConsents', 'listPrivacyRequests']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter consentUserContext`).toContain('withTenantContext(consentUserContext(');
    }
    // 5 after phase 9: completePrivacyRequest reads the request before doing
    // the work, so it can refuse to re-run a completed erasure.
    expect((svc.match(/withTenantContext\(getServiceContext\('consentPrivacy\.service'\)/g) ?? []).length).toBe(5);
  });

  it('accessibility + commerceOS contracts: catalogs platform-scoped; writers stay ambient', () => {
    const ac = read('src/services/accessibilityCompliance.service.ts');
    expect((ac.match(/withTenantContext\(accessibilityCompliancePlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(ac).toContain("serviceIdentity: 'accessibilityCompliance.public'");
    for (const fn of ['listAccessibilityCompliance', 'getAccessibilityCompliance']) {
      const start = ac.indexOf(`export async function ${fn}`);
      const next = ac.indexOf('\nexport ', start + 10);
      const body = ac.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter accessibilityCompliancePlatformContext`).toContain('withTenantContext(accessibilityCompliancePlatformContext()');
    }
    expect((ac.match(/withTenantContext\(getServiceContext\('accessibilityCompliance\.service'\)/g) ?? []).length).toBe(3);

    const fw = read('src/services/accessibilityFramework.service.ts');
    expect((fw.match(/withTenantContext\(accessibilityFrameworkPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(fw).toContain("serviceIdentity: 'accessibilityFramework.admin'");
    const audits = fw.slice(fw.indexOf('export async function listAccessibilityAudits'));
    expect(audits).toContain('withTenantContext(accessibilityFrameworkPlatformContext()');
    expect((fw.match(/withTenantContext\(getServiceContext\('accessibilityFramework\.service'\)/g) ?? []).length).toBe(1);

    const cos = read('src/services/commerceOS.service.ts');
    expect((cos.match(/withTenantContext\(commerceOsLegalPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(cos).toContain("serviceIdentity: 'commerceOS.legal'");
    const ct = cos.slice(cos.indexOf('export async function listContracts'), cos.indexOf('export async function executeContract'));
    expect(ct).toContain('withTenantContext(commerceOsLegalPlatformContext()');
    expect((cos.match(/withTenantContext\(getServiceContext\('commerceOS\.service'\)/g) ?? []).length).toBe(12);
  });

  it('no RLS-bound legal/compliance read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/legal.service.ts', 'listDocuments'],
      ['src/services/legal.service.ts', 'getActiveDocument'],
      ['src/services/legal.service.ts', 'getAcceptanceStatus'],
      ['src/services/legal.service.ts', 'listMyDataRequests'],
      ['src/services/legal.service.ts', 'listAllDataRequests'],
      ['src/services/legal.service.ts', 'exportUserData'],
      ['src/services/consentPrivacy.service.ts', 'listConsents'],
      ['src/services/consentPrivacy.service.ts', 'listPrivacyRequests'],
      ['src/services/accessibilityCompliance.service.ts', 'listAccessibilityCompliance'],
      ['src/services/accessibilityCompliance.service.ts', 'getAccessibilityCompliance'],
      ['src/services/accessibilityFramework.service.ts', 'listAccessibilityAudits'],
      ['src/services/commerceOS.service.ts', 'listContracts'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 3500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(legalDocument|legalAcceptance|dataRequest|user|order|review|wallet|wishlistItem|notification|searchHistory|consentRecord|privacyRequest|accessibilityCompliance|accessibilityAudit|contract)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: missing wrapper`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 53 (2026-08-12) — Monetization read posture.
// listFeatured / listBanners are PUBLIC mall surfaces (and the
// admin banner console). API-pricing list/by-id/by-api-id are
// PUBLIC. quoteFeaturedPlacement only reads platform_settings
// (unwrapped). Evidence:
// scripts/pg-evidence/monetization-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §49.
// ------------------------------------------------------------------
describe('module 53 — monetization read posture', () => {
  it('monetization.service: featured + banners platform-scoped; quote stays unwrapped; writers ambient', () => {
    const svc = read('src/services/monetization.service.ts');
    expect((svc.match(/withTenantContext\(monetizationPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'monetization.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listFeatured', 'listBanners']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2000);
      expect(body, `${fn} must enter monetizationPlatformContext`).toContain('withTenantContext(monetizationPlatformContext()');
    }
    const quote = svc.slice(svc.indexOf('export async function quoteFeaturedPlacement'), svc.indexOf('export async function listFeatured'));
    expect(quote).toContain('Intentionally NOT wrapped in withTenantContext');
    expect(quote).not.toContain('withTenantContext(');
    expect((svc.match(/withTenantContext\(getServiceContext\('monetization\.service'\)/g) ?? []).length).toBe(4);
  });

  it('apiMonetization.service: list + by-id + by-api-id platform-scoped; writers ambient', () => {
    const svc = read('src/services/apiMonetization.service.ts');
    expect((svc.match(/withTenantContext\(apiMonetizationPlatformContext\(\)/g) ?? []).length).toBe(3);
    expect(svc).toContain("serviceIdentity: 'apiMonetization.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listApiMonetizations', 'getApiMonetization', 'getApiMonetizationByApiId']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter apiMonetizationPlatformContext`).toContain('withTenantContext(apiMonetizationPlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('apiMonetization\.service'\)/g) ?? []).length).toBe(3);
  });

  it('no RLS-bound monetization read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/monetization.service.ts', 'listFeatured'],
      ['src/services/monetization.service.ts', 'listBanners'],
      ['src/services/apiMonetization.service.ts', 'listApiMonetizations'],
      ['src/services/apiMonetization.service.ts', 'getApiMonetization'],
      ['src/services/apiMonetization.service.ts', 'getApiMonetizationByApiId'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 2500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(featuredPlacement|bannerAd|apiMonetization|product)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: missing wrapper`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});


// ------------------------------------------------------------------
// Module 54 (2026-08-12) — User profile read posture.
// getUserProfile is the USER's OWN header-less profile.
// listUsers / getUserById are ADMIN consoles. listCredentials /
// listVerifiableCredentials are AUTH by-id catalogs. listProviders
// is an AUTH catalog; listAttempts splits user vs admin.
// listIdentities is the leftover commerceOS AUTH catalog.
// Evidence: scripts/pg-evidence/userprofile-read-probe.mjs +
// docs/ops/embedded-pg-evidence-2026-08-12.md §50.
// ------------------------------------------------------------------
describe('module 54 — user profile read posture', () => {
  it('user.service: getUserProfile record-derived; listUsers + getUserById platform; writers ambient', () => {
    const svc = read('src/services/user.service.ts');
    expect((svc.match(/withTenantContext\(userProfileUserContext\(await resolveUserProfileUserTenant\(/g) ?? []).length).toBe(2); // getUserProfile + updateUserProfile, both under the user tenant
    expect((svc.match(/withTenantContext\(userAdminPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'user.profile'");
    expect(svc).toContain("serviceIdentity: 'user.admin'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    expect(svc).toContain("platformRole: tenantId === null ? 'SUPER_ADMIN' : null");
    expect(svc).toContain('export async function resolveUserProfileUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    const profile = svc.slice(svc.indexOf('export async function getUserProfile'), svc.indexOf('export async function updateUserProfile'));
    expect(profile).toContain('withTenantContext(userProfileUserContext(');
    for (const fn of ['listUsers', 'getUserById']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 2500);
      expect(body, `${fn} must enter userAdminPlatformContext`).toContain('withTenantContext(userAdminPlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('user\.service'\)/g) ?? []).length).toBe(3); // profile update moved to the user tenant context (4 -> 3)
  });

  it('digitalIdentity.service: listCredentials + listVerifiableCredentials platform-scoped; writers ambient', () => {
    const svc = read('src/services/digitalIdentity.service.ts');
    expect((svc.match(/withTenantContext\(digitalIdentityPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect(svc).toContain("serviceIdentity: 'digitalIdentity.public'");
    expect(svc).toContain("platformRole: 'SUPER_ADMIN'");
    for (const fn of ['listCredentials', 'listVerifiableCredentials']) {
      const start = svc.indexOf(`export async function ${fn}`);
      const next = svc.indexOf('\nexport ', start + 10);
      const body = svc.slice(start, next > 0 ? next : start + 1500);
      expect(body, `${fn} must enter digitalIdentityPlatformContext`).toContain('withTenantContext(digitalIdentityPlatformContext()');
    }
    expect((svc.match(/withTenantContext\(getServiceContext\('digitalIdentity\.service'\)/g) ?? []).length).toBe(5);
  });

  it('identityVerification.service: listProviders platform; listAttempts splits user vs admin; writers ambient', () => {
    const svc = read('src/services/identityVerification.service.ts');
    expect((svc.match(/withTenantContext\(identityVerificationPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect((svc.match(/withTenantContext\(identityVerificationUserContext\(await resolveIdentityVerificationUserTenant\(/g) ?? []).length).toBe(1);
    expect(svc).toContain("serviceIdentity: 'identityVerification.admin'");
    expect(svc).toContain("serviceIdentity: 'identityVerification.user'");
    expect(svc).toContain('export async function resolveIdentityVerificationUserTenant(userId: number): Promise<number | null>');
    expect(svc).toContain('withTenantContext(authIdentityContext()');
    const providers = svc.slice(svc.indexOf('export async function listProviders'), svc.indexOf('export async function createAttempt'));
    expect(providers).toContain('withTenantContext(identityVerificationPlatformContext()');
    const attempts = svc.slice(svc.indexOf('export async function listAttempts'), svc.indexOf('export async function attachDocument'));
    expect(attempts).toContain('identityVerificationUserContext(await resolveIdentityVerificationUserTenant(');
    expect(attempts).toContain('identityVerificationPlatformContext()');
    expect((svc.match(/withTenantContext\(getServiceContext\('identityVerification\.service'\)/g) ?? []).length).toBe(3);
  });

  it('commerceOS listIdentities platform-scoped; agent/command/legal pins stay put; writers ambient', () => {
    const cos = read('src/services/commerceOS.service.ts');
    expect((cos.match(/withTenantContext\(commerceOsIdentityPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect((cos.match(/withTenantContext\(commerceOsAgentPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect((cos.match(/withTenantContext\(commerceOsCommandPlatformContext\(\)/g) ?? []).length).toBe(2);
    expect((cos.match(/withTenantContext\(commerceOsLegalPlatformContext\(\)/g) ?? []).length).toBe(1);
    expect(cos).toContain("serviceIdentity: 'commerceOS.identity'");
    expect(cos).toContain("serviceIdentity: 'commerceOS.admin'");
    expect(cos).toContain("serviceIdentity: 'commerceOS.command'");
    expect(cos).toContain("serviceIdentity: 'commerceOS.legal'");
    const id = cos.slice(cos.indexOf('export async function listIdentities'), cos.indexOf('export async function addCredential'));
    expect(id).toContain('withTenantContext(commerceOsIdentityPlatformContext()');
    expect((cos.match(/withTenantContext\(getServiceContext\('commerceOS\.service'\)/g) ?? []).length).toBe(12);
  });

  it('no RLS-bound user-profile read runs before its wrapper open', () => {
    const checks: Array<[string, string]> = [
      ['src/services/user.service.ts', 'getUserProfile'],
      ['src/services/user.service.ts', 'listUsers'],
      ['src/services/user.service.ts', 'getUserById'],
      ['src/services/digitalIdentity.service.ts', 'listCredentials'],
      ['src/services/digitalIdentity.service.ts', 'listVerifiableCredentials'],
      ['src/services/identityVerification.service.ts', 'listProviders'],
      ['src/services/identityVerification.service.ts', 'listAttempts'],
      ['src/services/commerceOS.service.ts', 'listIdentities'],
    ];
    for (const [f, fn] of checks) {
      const srcF = read(f);
      const start = srcF.indexOf(`export async function ${fn}`);
      const next = srcF.indexOf('\nexport ', start + 10);
      const body = srcF.slice(start, next > 0 ? next : start + 3500);
      const wrapperAt = body.indexOf('withTenantContext(');
      const firstRead = body.search(/prisma\.(user|vendorProfile|loginActivity|digitalIdentity|digitalCredential|verifiableCredential|verificationProvider|verificationAttempt)\.(findUnique|findFirst|findMany|count)/);
      if (firstRead === -1) continue;
      expect(wrapperAt, `${f} ${fn}: missing wrapper`).toBeGreaterThan(-1);
      expect(firstRead, `${f} ${fn}: read before wrapper open`).toBeGreaterThan(wrapperAt);
    }
  });
});

// ------------------------------------------------------------------
// Module 55 (PR #136) — store builder explicit context posture.
//
// The vendor store builder (visual page builder + builder studio: media
// library, form designer, A/B experiments) left the ambient census: its
// call sites run under explicit contexts instead of getServiceContext(...).
//  • builderActorContext(actor, vendorId, tenantId) — writes. The tenant GUC
//    comes from the edited record or the actor's own store; NULL-tenant
//    stores and admins get the platform role, so store-level authorization
//    (assertCan / resolveTargetVendor) is the gate and must run first.
//  • builderPublicContext() — public storefront reads and the record lookups
//    that precede authorization.
//  • authIdentityContext() / inline record-derived contexts — resolving the
//    actor, and public form submissions / experiment events stored under the
//    owning record's tenant.
// Because the census no longer sees these files, the properties that keep
// them safe are pinned here instead.
// ------------------------------------------------------------------

const BUILDER_SERVICES = ['src/services/builderStudio.service.ts', 'src/services/visualBuilder.service.ts'];

/** Top-level async functions of a source file with their bodies (up to the next one). */
function asyncFunctions(src: string): { name: string; body: string }[] {
  const starts = [...src.matchAll(/(?:export )?async function (\w+)\s*\(/g)].map((m) => ({ name: m[1], at: m.index ?? 0 }));
  return starts.map((fn, i) => ({ name: fn.name, body: src.slice(fn.at, i + 1 < starts.length ? starts[i + 1].at : src.length) }));
}

describe('module 55 — store builder explicit context posture (PR #136)', () => {
  it('both builder services left the ambient census (no getServiceContext wrapper)', () => {
    for (const file of BUILDER_SERVICES) {
      expect((read(file).match(/withTenantContext\(getServiceContext/g) ?? []).length, file).toBe(0);
    }
  });

  it('every query runs inside a scoped transaction (no module-client access)', () => {
    for (const file of BUILDER_SERVICES) {
      expect(read(file).match(/(^|[^\w.$])prisma\.[\w$]/gm) ?? [], file).toEqual([]);
    }
  });

  it('scoped calls use only the builder, identity or record-derived contexts', () => {
    const allowed = /^(builderActorContext|builderPublicContext|authIdentityContext)\(|^\{/;
    for (const file of BUILDER_SERVICES) {
      const src = read(file);
      const calls = [...src.matchAll(/with(?:Fresh)?TenantContext\(\s*/g)];
      expect(calls.length, `${file}: scoped calls`).toBeGreaterThan(0);
      for (const call of calls) {
        const next = src.slice((call.index ?? 0) + call[0].length, (call.index ?? 0) + call[0].length + 48);
        expect(allowed.test(next), `${file}: unexpected context ${next}`).toBe(true);
      }
    }
  });

  it('the public context is the platform read identity; actor writes keep the actor and builder identity', () => {
    const svc = read('src/services/visualBuilder.service.ts');
    const publicCtx = svc.slice(svc.indexOf('export function builderPublicContext'), svc.indexOf('export function builderActorContext'));
    expect(publicCtx).toContain("serviceIdentity: 'visualBuilder.public'");
    expect(publicCtx).toContain('userId: null');
    const actorCtx = svc.slice(svc.indexOf('export function builderActorContext'), svc.indexOf('const MAX_VERSIONS_KEPT'));
    expect(actorCtx).toContain('userId: actor.userId');
    expect(actorCtx).toContain("serviceIdentity: 'visualBuilder.service'");
  });

  it('every actor-scoped write is authorized before its transaction opens', () => {
    for (const file of BUILDER_SERVICES) {
      const fns = asyncFunctions(read(file));
      // Same-file helpers that authorize (e.g. ownedMedia → assertCan) count.
      const authHelpers = fns.filter((fn) => fn.body.includes('assertCan(')).map((fn) => fn.name);
      let writers = 0;
      for (const fn of fns) {
        const at = fn.body.indexOf('withTenantContext(builderActorContext');
        if (at < 0) continue;
        writers += 1;
        const preamble = fn.body.slice(0, at);
        const authorized = /assertCan\(|resolveTargetVendor\(/.test(preamble)
          || authHelpers.some((helper) => helper !== fn.name && preamble.includes(`${helper}(`));
        expect(authorized, `${file} ${fn.name}: writes under builderActorContext before authorizing`).toBe(true);
      }
      expect(writers, `${file}: actor-scoped writers`).toBeGreaterThan(0);
    }
  });
});
