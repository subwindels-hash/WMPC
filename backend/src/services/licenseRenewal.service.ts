import { sandbox } from '../config/licenseProfile.js';
import { withTenantId } from '../config/database.js';
import { salesAllowed, upgradesEnabled } from '../config/licenseRollout.js';
import { createHmac } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { audit, licenseState, receipt, type Principal } from './licenseActivation.service.js';
import { compatibleUpgrade, addOns, type addOn } from './licensePlan.service.js';
import {
  archivedAgreement,
  agreementDocument,
  canonicalJson,
  policyScopeReady,
  policyAvailable,
  legalPolicy,
  packageOffers,
  keyMaterial,
  rightWindow,
  termsDigest,
} from './licensing.service.js';
import { recordCommission } from './commission.service.js';
import { resolveCheckoutTax, createTaxInvoice } from './taxIntelligence.service.js';

type Tx = Prisma.TransactionClient;
type State = Awaited<ReturnType<typeof licenseState>>;
type Offer = z.infer<typeof addOn>;
const stale = () =>
  createError(409, 'REQUOTE_REQUIRED', 'Refresh and accept the current license offer before paying.');
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const acceptance = z
  .object({
    quoteId: digest,
    acceptedTermsDigest: digest,
    acceptedAgreementDigest: digest.optional(), // absent on historical idempotent retries
    expiresAt: z.string().datetime(),
    kind: z.enum(['RENEW_USE', 'RENEW_SUPPORT', 'RENEW_UPDATE', 'ADD_SEATS', 'UPGRADE']),
  })
  .strict();

type Coverage = { kind: 'SUPPORT' | 'UPDATE'; before: string; after: string };
type Upgrade = {
  kind: 'UPGRADE';
  amount: string;
  source: string;
  target: string;
  sourceRevisionId: number;
  sourcePrice: string;
  targetPrice: string;
  count: number;
  coverage: Coverage[];
};
// Credit the original, undiscounted fixed price once. A package's finite
// coverage runs from the original purchase, NOT a new term at upgrade time.
async function upgradeCandidates(tx: Tx, s: State, price: Prisma.Decimal) {
  const { tenant_id, digital_product_id, seller_id, revision_id, order_item_id } = s.line;
  if (
    !upgradesEnabled(tenant_id, s.decision.productId) ||
    !salesAllowed(tenant_id, s.decision.productId, 'WALLET') ||
    !s.decision.use.allowed ||
    s.currentRevisionId !== revision_id ||
    !s.key.purchased_at ||
    !s.key.activation_cap
  )
    return [];
  const original = await tx.orderItem.findFirst({
    where: {
      tenant_id,
      id: order_item_id,
      license_revision_id: revision_id,
      order: {
        tenant_id,
        id: s.line.order_id,
        currency: 'NGN',
        payment_method: 'WALLET',
        discount_amount: 0,
        promotion_discount: 0,
      },
    },
    select: { unit_price: true },
  });
  if (!original) return [];
  const packages = await packageOffers(
    tx,
    tenant_id,
    s.decision.productId,
    digital_product_id,
    seller_id,
    price,
    'NGN',
  );
  const source = packages.find((pkg) => pkg.row.id === revision_id);
  if (!source || !original.unit_price.eq(source.amount)) return [];
  const result = [];
  for (const target of packages) {
    if (target.terms.upgradeFromRevisionId !== revision_id || !compatibleUpgrade(source.terms, target.terms))
      continue;
    const count = target.terms.activation.limit! - source.terms.activation.limit!;
    if (s.key.activation_cap + count > 1000000) continue;
    const coverage: Coverage[] = [];
    for (const kind of ['SUPPORT', 'UPDATE'] as const) {
      const existing = s.rights.find((r) => r.kind === kind)!;
      const term = kind === 'SUPPORT' ? target.terms.support : target.terms.updates;
      const end = rightWindow(s.key.purchased_at, term).ends_at;
      const before = existing.ends_at?.toISOString() ?? existing.mode;
      const after =
        existing.mode === 'PERPETUAL' || term.mode === 'PERPETUAL'
          ? 'PERPETUAL'
          : end && (!existing.ends_at || end > existing.ends_at)
            ? end.toISOString()
            : before;
      // Don't charge for newly included coverage that has already lapsed.
      if (after !== before && end && end <= s.decision.asOf && after !== 'PERPETUAL') break;
      coverage.push({ kind, before, after });
    }
    if (coverage.length !== 2) continue;
    const offer: Upgrade = {
      kind: 'UPGRADE',
      amount: target.amount.minus(source.amount).toFixed(2),
      source: source.terms.name,
      target: target.terms.name,
      sourceRevisionId: revision_id,
      sourcePrice: source.amount.toFixed(2),
      targetPrice: target.amount.toFixed(2),
      count,
      coverage,
    };
    result.push({ offer, plan: target.row, terms: target.terms });
  }
  return result;
}

function effect(s: State, offer: Offer | Upgrade, now: Date) {
  if (offer.kind === 'ADD_SEATS' || offer.kind === 'UPGRADE') {
    const before = s.key.activation_cap;
    if (!before || before + offer.count > 1000000) return null;
    return { right: 'SEATS' as const, before, after: before + offer.count };
  }
  const right =
    offer.kind === 'RENEW_SUPPORT'
      ? ('SUPPORT' as const)
      : offer.kind === 'RENEW_UPDATE'
        ? ('UPDATE' as const)
        : ('USE' as const);
  const current =
    right === 'SUPPORT' ? s.decision.support : right === 'UPDATE' ? s.decision.updates : s.decision.use;
  if (current.mode === 'PERPETUAL') return null;
  const end = current.endsAt;
  const anchor = end && end > now ? end : now;
  const day =
    anchor === end && offer.unit === 'MONTH'
      ? s.rights.find((r) => r.kind === right)!.starts_at!.getUTCDate()
      : anchor.getUTCDate();
  const next = rightWindow(anchor, { mode: 'FINITE', unit: offer.unit, count: offer.count }, day).ends_at!;
  return { right, before: end?.toISOString() ?? null, after: next.toISOString() };
}

export async function quotes(tx: Tx, s: State, expiresAt: string) {
  if (!salesAllowed(s.line.tenant_id, s.decision.productId, 'CHANGE')) return [];
  if (!s.standing || s.ownership.epoch !== 1 || s.line.agreement_id !== null) return [];
  const { tenant_id, digital_product_id, seller_id } = s.line;
  const customer_id = s.ownership.operatorId;
  if (!(await tx.tenant.findFirst({ where: { id: tenant_id, status: 'ACTIVE' }, select: { id: true } })))
    return [];
  // Seller publication takes the exclusive product lock. Re-read after waiting.
  await tx.$queryRaw`SELECT id FROM digital_products WHERE id=${digital_product_id} AND tenant_id=${tenant_id} FOR SHARE`;
  await tx.$queryRaw`SELECT id FROM products WHERE id=${s.decision.productId} AND tenant_id=${tenant_id} FOR SHARE`;
  const dp = await tx.digitalProduct.findFirst({
    where: {
      id: digital_product_id,
      tenant_id,
      managed_licensing: true,
      product: { tenant_id, vendor_id: seller_id, product_type: 'DIGITAL', status: 'ACTIVE', is_demo: false },
    },
    select: { product: { select: { price: true, currency: true, name: true, category_id: true } } },
  });
  if (!dp || dp.product.currency !== s.terms.price.currency || customer_id === seller_id) return [];
  const plan = await tx.licensePlanRevision.findFirst({
    where: {
      tenant_id,
      digital_product_id,
      seller_id,
      plan_id: s.planId,
      published_at: { lte: s.decision.asOf },
      retired_at: null,
    },
  });
  if (!plan || !policyAvailable(plan, s.decision.productId)) return [];
  if (!(await policyScopeReady(tx, tenant_id, digital_product_id, s.decision.productId))) return [];
  const terms = z
    .object({
      legalPolicy: legalPolicy.optional(),
      addOns: addOns.optional(),
      terms: z.string(),
      refundPolicy: z.string(),
      price: z.object({ currency: z.string() }),
    })
    .parse(plan.terms);
  if (terms.price.currency !== dp.product.currency) return [];
  // New policy revisions cannot amend a prior purchase via a paid add-on.
  if (termsDigest(terms.legalPolicy ?? null) !== termsDigest(s.terms.legalPolicy ?? null)) return [];
  const result = [];
  const candidates = [
    ...(terms.addOns ?? []).map((offer) => ({ offer, plan, terms })),
    ...(await upgradeCandidates(tx, s, dp.product.price)),
  ];
  for (const { offer, plan, terms } of candidates) {
    const preview = effect(s, offer, s.decision.asOf);
    if (!preview) continue;
    const amount = Number(offer.amount);
    const tax = await resolveCheckoutTax({
      vendorId: seller_id,
      customerId: customer_id,
      taxableAmount: amount,
      shippingAmount: 0,
    });
    const total = (Math.round((amount + (tax.inclusive ? 0 : tax.taxAmount)) * 100) / 100).toFixed(2);
    if (Number(total) > 9999999999.99) continue;
    const binding = {
      tenant_id,
      customer_id,
      seller_id,
      licenseId: s.decision.licenseId,
      sequence: s.decision.revision,
      revisionId: plan.id,
      termsDigest: termsDigest(plan.terms),
      currency: dp.product.currency,
      offer,
      total,
      tax: tax.taxAmount.toFixed(2),
      inclusive: tax.inclusive,
      taxType: tax.taxType ?? null,
      taxRate: tax.taxRate ?? null,
      before: preview.before,
    };
    // The preview end can move between quote and payment for expired rights.
    // Bind the extension rule and previous state; record the applied end separately.
    const change =
      offer.kind === 'UPGRADE'
        ? [
            `Upgrade: ${offer.source} → ${offer.target}`,
            `${binding.currency} ${offer.targetPrice} less ${offer.sourcePrice} credit = ${offer.amount}.`,
            `Activation slots: ${preview.before} → ${preview.after}.`,
            ...offer.coverage.map((c) => `${c.kind}: ${c.before} → ${c.after}`),
            'Coverage runs from original purchase. Existing extensions and installations are retained.',
          ]
        : offer.kind === 'ADD_SEATS'
          ? [`Activation slots: ${preview.before} → ${preview.after}. This does not add organization members.`]
          : [
              `${preview.right}: extend by ${offer.count} ${offer.unit.toLowerCase()}${offer.count === 1 ? '' : 's'}.`,
              `Previous end: ${preview.before ?? 'not included'}. Coverage starts at payment or the previous end, whichever is later.`,
            ];
    const document = archivedAgreement(
      [
        ...(sandbox ? ['SANDBOX · Synthetic wallet · No monetary value'] : []),
        'Windels one-time license amendment · English · TEXT_V1',
        `License ${binding.licenseId} · Product #${s.decision.productId} · Seller #${seller_id}`,
        `Original purchase revision #${s.line.revision_id} · Amendment revision #${plan.id}`,
        ...change,
        'Download limits do not reset. This payment does not start recurring billing.',
        `Price ${binding.currency} ${offer.amount} · Tax ${binding.tax}${binding.inclusive ? ' (included)' : ''} · Total ${binding.currency} ${total}`,
        `Quote expires: ${expiresAt}`,
        '',
        'Seller terms',
        terms.terms,
        '',
        'Refund policy',
        terms.refundPolicy,
        ...(terms.legalPolicy ? ['', 'Usage policy (JSON)', canonicalJson(terms.legalPolicy)] : []),
        '',
        'I accept these terms and authorize this one-time wallet payment.',
      ].join('\n'),
    );
    const quoteId = createHmac('sha256', keyMaterial().lookup)
      .update(`amend:v2:${termsDigest(binding)}:${document.sha256}:${expiresAt}`)
      .digest('hex');
    result.push({
      document,
      quoteId,
      expiresAt,
      termsDigest: binding.termsDigest,
      offer,
      currency: binding.currency,
      total,
      tax: binding.tax,
      inclusive: binding.inclusive,
      categoryId: dp.product.category_id,
      revisionId: plan.id,
      ...(terms.legalPolicy ? { legalPolicy: terms.legalPolicy } : {}),
      terms: terms.terms,
      refundPolicy: terms.refundPolicy,
      preview,
      product: dp.product.name,
      taxType: tax.taxType,
      taxRate: tax.taxRate,
    });
  }
  return result;
}

// Legacy purchases have no document or separate archive digest. History and
// idempotent replies must never present mismatched bytes as accepted terms.
function receiptView(purchase: Prisma.JsonValue) {
  if (
    !purchase ||
    typeof purchase !== 'object' ||
    Array.isArray(purchase) ||
    !('document' in purchase || 'acceptedAgreementDigest' in purchase)
  )
    return purchase;
  const { document, ...facts } = purchase;
  const parsed = agreementDocument.safeParse(document);
  return parsed.success && parsed.data.sha256 === facts.acceptedAgreementDigest
    ? purchase
    : { ...facts, evidenceUnavailable: true };
}

export async function options(tx: Tx, p: Principal, id: string, before?: number) {
  const s = await licenseState(tx, p, { publicId: id });
  const rows = await tx.licenseChange.findMany({
    where: { ...s.base, change_order_id: { not: null }, sequence: { lt: before } },
    orderBy: { sequence: 'desc' },
    take: 26,
    select: { sequence: true, purchase: true },
  });
  const offers = await quotes(tx, s, new Date(+s.decision.asOf + 300000).toISOString());
  return {
    supportRenewal: await (await import('./licenseMandate.service.js')).summary(tx, s, offers),
    offers,
    items: rows.slice(0, 25).map(({ purchase }) => receiptView(purchase)),
    nextBefore: rows.length > 25 ? rows[24].sequence : null,
  };
}

// No asynchronous reservation: the license lock spans re-pricing, the existing
// wallet checkout, tax receipt, entitlement change and immutable evidence.
export async function purchase(
  tx: Tx,
  p: Principal,
  id: string,
  input: z.infer<typeof acceptance>,
  token: string,
  cycle?: { mandateId: string; cycle: number; acceptedAt: string; document?: z.infer<typeof agreementDocument> },
) {
  if (p.scope !== 'OWNER') throw createError(403, 'FORBIDDEN', 'Only the license owner can pay for changes');
  // Refunds credit the buyer wallet before changing order status. Take that
  // same lock first, then read payment evidence in a new READ COMMITTED
  // statement. Otherwise a waiter can charge using pre-refund eligibility.
  const [wallet] = await tx.$queryRaw<{ id: number; currency: string }[]>`
    SELECT id,currency FROM wallets WHERE tenant_id=${p.tenant} AND user_id=${p.actor} FOR UPDATE`;
  const s = await licenseState(tx, p, { publicId: id });
  const prior = await receipt(tx, p, 'PAID_CHANGE', token, JSON.stringify([id, input]), id);
  const source_fact_id = `amend:${token}`;
  if (prior) {
    const saved = await tx.licenseChange.findFirstOrThrow({ where: { ...s.base, source_fact_id } });
    return receiptView(saved.purchase);
  }
  if (Date.parse(input.expiresAt) <= +s.decision.asOf) throw stale();
  const q = (await quotes(tx, s, input.expiresAt)).find(
    (x) =>
      x.quoteId === input.quoteId && x.offer.kind === input.kind && x.termsDigest === input.acceptedTermsDigest,
  );
  if (!q || (!cycle && input.acceptedAgreementDigest !== q.document.sha256)) throw stale();
  // Never label an automated debit as fresh one-time consent.
  const document = cycle ? cycle.document : q.document;
  const { tenant_id, seller_id: vendor_id } = s.line;
  const customer_id = s.ownership.operatorId;
  const { newOrderNumber, payOrderWithWallet } = await import('./order.service.js');
  if (wallet?.currency !== q.currency)
    throw createError(422, 'WALLET_REQUIRED', 'A funded wallet in the quoted currency is required');
  const order = await tx.order.create({
    data: withTenantId({
      tenant_id,
      vendor_id,
      customer_id,
      order_number: newOrderNumber(),
      currency: q.currency,
      payment_method: 'WALLET',
      subtotal: q.offer.amount,
      tax_amount: q.tax,
      total_amount: q.total,
      items: {
        create: {
          tenant_id,
          product_id: s.decision.productId,
          product_name:
            `${q.offer.kind === 'UPGRADE' ? `Upgrade to ${q.offer.target}` : input.kind.replaceAll('_', ' ')} · ${q.product}`.slice(
              0,
              240,
            ),
          quantity: 1,
          unit_price: q.offer.amount,
          total_price: q.offer.amount,
        },
      },
      status_history: {
        create: { tenant_id, status: 'PENDING', changed_by: customer_id, note: 'License amendment' },
      },
    }),
  });
  await payOrderWithWallet({
    customerId: customer_id,
    vendorId: vendor_id,
    orderId: order.id,
    amount: Number(q.total),
  });
  const paid = await tx.order.findUniqueOrThrow({ where: { id: order.id, tenant_id } });
  if (!paid.paid_at || paid.status !== 'PAID' || +paid.paid_at >= Date.parse(input.expiresAt)) throw stale();
  await recordCommission({
    orderId: order.id,
    vendorId: vendor_id,
    orderAmount: Number(q.total),
    categoryId: q.categoryId,
  });
  if (Number(q.tax) > 0) await createTaxInvoice(order.id, q.taxType, Number(q.tax), q.taxRate);
  const debit = await tx.walletLedger.findFirstOrThrow({
    where: {
      tenant_id,
      wallet_id: wallet.id,
      related_entity: 'order',
      related_entity_id: order.id,
      category: 'PURCHASE',
      type: 'DEBIT',
    },
  });
  const applied = effect(s, q.offer, paid.paid_at);
  if (!applied) throw stale();
  if (applied.right === 'SEATS')
    await tx.licenseKey.update({ where: { id: s.key.id, tenant_id }, data: { activation_cap: applied.after } });
  else
    await tx.licenseRight.update({
      where: { tenant_id_license_id_kind: { ...s.base, kind: applied.right } },
      data: {
        mode: 'FINITE',
        starts_at: applied.before && Date.parse(applied.before) > +paid.paid_at ? undefined : paid.paid_at,
        ends_at: new Date(applied.after),
      },
    });
  if (q.offer.kind === 'UPGRADE') {
    for (const { kind, before, after } of q.offer.coverage) {
      if (before === after) continue;
      const ends_at = after === 'PERPETUAL' ? null : new Date(after);
      if (ends_at && ends_at <= paid.paid_at) throw stale();
      await tx.licenseRight.update({
        where: { tenant_id_license_id_kind: { ...s.base, kind } },
        data: {
          mode: ends_at ? 'FINITE' : 'PERPETUAL',
          ends_at,
          starts_at: before === 'NONE' || Date.parse(before) <= +paid.paid_at ? paid.paid_at : undefined,
        },
      });
    }
  }
  const purchase = {
    ...(cycle ? { mandateId: cycle.mandateId, cycle: cycle.cycle } : {}),
    ...(document
      ? {
          document,
          acceptedAgreementDigest: document.sha256,
          acceptedAt: cycle?.acceptedAt ?? s.decision.asOf.toISOString(),
        }
      : {}),
    orderId: order.id,
    orderNumber: order.order_number,
    paidAt: paid.paid_at.toISOString(),
    revisionId: q.revisionId,
    termsDigest: q.termsDigest,
    offer: q.offer,
    currency: q.currency,
    total: q.total,
    tax: q.tax,
    inclusive: q.inclusive,
    applied,
  };
  await tx.licenseChange.create({
    data: withTenantId({
      ...s.base,
      sequence: s.decision.revision + 1,
      kind: input.kind,
      source_fact_id,
      wallet_ledger_id: debit.id,
      change_order_id: order.id,
      upgrade_revision_id: input.kind === 'UPGRADE' ? q.revisionId : null,
      purchase,
    }),
  });
  await audit(tx, p, input.kind, s.key.id, {
    orderId: order.id,
    revision: s.decision.revision + 1,
    ...(document ? { agreementSha256: document.sha256 } : {}),
  });
  return purchase;
}
