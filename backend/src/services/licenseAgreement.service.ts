import { salesAllowed } from '../config/licenseRollout.js';
import { withTenantId } from '../config/database.js';
import { resolveCheckoutTax, createTaxInvoice } from './taxIntelligence.service.js';
import { recordCommission } from './commission.service.js';
import { manualPools } from './licenseTeam.service.js';
import { createHmac, randomUUID } from 'node:crypto';
import { type LicenseAgreement, Prisma } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { audit, receipt, type Principal } from './licenseActivation.service.js';
import { archivedAgreement, enterpriseOfferText, policyScopeReady, policyAvailable, agreementDigest, planInput, termsDigest, stableRelease, keyMaterial } from './licensing.service.js';

type Tx = Prisma.TransactionClient;
const id = z.number().int().positive().max(2147483647);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const channel = z.object({ tenant: id, org: id, ownerMember: id, owner: id, seller: id, product: id }).strict();
const missing = () => createError(404, 'NOT_FOUND', 'Enterprise agreement unavailable');
const conflict = () => createError(409, 'AGREEMENT_CHANGED', 'Refresh the agreement and review the current terms');
export function agreementChannel(p: Principal, product?: number) {
  if (!['development', 'test'].includes(process.env.NODE_ENV ?? '') || !process.env.LICENSE_AGREEMENT_CHANNELS) return;
  try {
    const rows = z.array(channel).max(100).parse(JSON.parse(process.env.LICENSE_AGREEMENT_CHANNELS));
    if (new Set(rows.map((c) => c.tenant)).size !== rows.length) return;
    return rows.find(
      (c) =>
        c.tenant === p.tenant &&
        c.owner !== c.seller &&
        (p.scope === 'OWNER'
          ? c.owner === p.actor
          : p.scope === 'VENDOR' && p.actor === c.seller && product === c.product),
    );
  } catch {
    return;
  }
}
const decision = { agreementId: z.string().uuid(), digest: hash };
const checkoutInput = z.discriminatedUnion('action', [
  z.object({ ...decision, action: z.literal('REVIEW_TOTAL') }).strict(),
  z
    .object({
      ...decision,
      action: z.literal('PAY_WALLET'),
      confirm: z.literal(true),
      checkoutDigest: hash,
      expiresAt: z.string().datetime(),
    })
    .strict(),
]);
function checkoutEnabled(c: z.infer<typeof channel>) {
  const list = process.env.LICENSE_AGREEMENT_WALLET_TENANTS?.split(',') ?? [];
  return (
    ['development', 'test'].includes(process.env.NODE_ENV ?? '') &&
    list.every((v) => /^[1-9]\d{0,9}$/.test(v) && Number(v) <= 2147483647) &&
    list.includes(String(c.tenant)) &&
    salesAllowed(c.tenant, c.product, 'WALLET') &&
    !manualPools(c.tenant).length
  );
}
async function checkout(
  tx: Tx,
  p: Principal,
  c: z.infer<typeof channel>,
  row: LicenseAgreement,
  product: { id: number; name: string; category: number | null },
  input: z.infer<typeof checkoutInput>,
  token: string,
  terms: Prisma.JsonValue,
  available: boolean,
) {
  const tenant_id = c.tenant;
  if (
    !checkoutEnabled(c) ||
    p.scope !== 'OWNER' ||
    row.decision !== 'ACCEPTED' ||
    input.digest !== row.digest ||
    agreementDigest(row, termsDigest(c), terms) !== row.digest
  )
    throw conflict();
  const replay =
    input.action === 'PAY_WALLET' &&
    (await receipt(tx, p, 'AGREEMENT_PAYMENT', token, JSON.stringify(input), row.public_id));
  const existing = await tx.licenseLine.findFirst({ where: { tenant_id, agreement_id: row.id } });
  // A lost response may be retried after the seller retires the plan.
  // Only the original committed request can bypass new-sale availability.
  if (replay === row.public_id && existing && input.action === 'PAY_WALLET' &&
      input.checkoutDigest === existing.checkout_digest) return { orderId: existing.order_id };
  if (!available || existing || replay) throw conflict();
  // Serialized across checkout requests, including different agreements for this tenant.
  const allocations = await tx.$queryRaw<
    { holder_id: number; owner_member_id: number }[]
  >`SELECT holder_id,owner_member_id FROM license_ownership_history WHERE tenant_id=${tenant_id} AND holder_type='ORGANIZATION' LIMIT 8`;
  if (allocations.length >= 8 || allocations.some((a) => a.holder_id !== c.org || a.owner_member_id !== c.ownerMember))
    throw conflict();
  const now = await clock(tx);
  const expiresAt =
    input.action === 'PAY_WALLET' ? input.expiresAt : new Date(Math.min(+row.expires_at, +now + 300000)).toISOString();
  if (+now >= Date.parse(expiresAt) || Date.parse(expiresAt) > +row.expires_at) throw conflict();
  const release = await stableRelease(tx, tenant_id, product.id, c.seller);
  if (!release) throw createError(409, 'RELEASE_REQUIRED', 'No eligible stable release is available');
  // Pin availability through settlement, including after a concurrent withdrawal.
  const [eligible] = await tx.$queryRaw<{ id: number }[]>`SELECT r.id FROM license_plan_revisions r
    JOIN product_versions v ON v.tenant_id=r.tenant_id AND v.digital_product_id=r.digital_product_id
    WHERE r.tenant_id=${tenant_id} AND r.id=${row.revision_id} AND r.retired_at IS NULL
      AND v.id=${release.id}::uuid AND v.withdrawn_at IS NULL FOR SHARE OF r,v`;
  if (!eligible) throw conflict();
  const directory = await tx.$queryRaw<{ id: number }[]>`SELECT m.id FROM organization_members m
    JOIN users u ON u.id=m.user_id AND u.tenant_id=m.tenant_id
    WHERE m.tenant_id=${tenant_id} AND m.org_id=${c.org} AND u.account_status='ACTIVE' AND u.email_verified
      AND m.role IN ('OWNER','ADMIN','MANAGER','DELEGATED_ADMIN','MEMBER') LIMIT 101`;
  if (directory.length > 100) throw conflict();
  const amount = row.amount.toFixed(2);
  const tax = await resolveCheckoutTax({
    vendorId: c.seller,
    customerId: c.owner,
    taxableAmount: Number(amount),
    shippingAmount: 0,
  });
  // The private quote explicitly promises a pre-tax price. Do not silently
  // reinterpret it for a merchant configured for tax-inclusive sales.
  if (tax.inclusive && tax.taxAmount > 0) throw createError(409, 'TAX_POLICY', 'A tax-exclusive agreement is required');
  const taxAmount = new Prisma.Decimal(tax.taxAmount.toFixed(2));
  const total = row.amount.plus(taxAmount);
  if (taxAmount.lt(0) || total.gt('9999999999.99')) throw conflict();
  const summary = {
    amount,
    currency: row.currency,
    tax: taxAmount.toFixed(2),
    total: total.toFixed(2),
    expiresAt,
    version: release.version,
  };
  const checkoutDigest = createHmac('sha256', keyMaterial().lookup)
    .update(
      JSON.stringify([
        'ORG_PAY_V1',
        row.digest,
        release.id,
        termsDigest(release.compatibility),
        tax.taxType,
        tax.taxRate,
        tax.jurisdiction,
        summary,
      ]),
    )
    .digest('hex');
  if (input.action === 'REVIEW_TOTAL') return { ...summary, checkoutDigest };
  if (input.checkoutDigest !== checkoutDigest) throw conflict();
  const { newOrderNumber, payOrderWithWallet } = await import('./order.service.js');
  const order = await tx.order.create({
    data: withTenantId({
      tenant_id,
      vendor_id: c.seller,
      customer_id: c.owner,
      order_number: newOrderNumber(),
      managed_units: 1,
      payment_method: 'WALLET',
      currency: row.currency,
      subtotal: amount,
      tax_amount: summary.tax,
      total_amount: summary.total,
      items: {
        create: {
          tenant_id,
          product_id: c.product,
          product_name: product.name,
          quantity: 1,
          unit_price: amount,
          total_price: amount,
          license_revision_id: row.revision_id,
          license_quote_digest: row.digest,
        },
      },
      status_history: { create: { tenant_id, status: 'PENDING', changed_by: c.owner, note: 'Enterprise license' } },
    }),
    include: { items: true },
  });
  await tx.licenseLine.create({
    data: withTenantId({
      tenant_id,
      agreement_id: row.id,
      checkout_digest: checkoutDigest,
      order_id: order.id,
      order_item_id: order.items[0].id,
      digital_product_id: product.id,
      seller_id: c.seller,
      customer_id: c.owner,
      revision_id: row.revision_id,
      units: 1,
      purchased_version_id: release.id,
    }),
  });
  await payOrderWithWallet({ customerId: c.owner, vendorId: c.seller, orderId: order.id, amount: total.toNumber() });
  await recordCommission({
    orderId: order.id,
    vendorId: c.seller,
    orderAmount: total.toNumber(),
    categoryId: product.category,
  });
  if (taxAmount.gt(0)) await createTaxInvoice(order.id, tax.taxType, taxAmount.toNumber(), tax.taxRate);
  const [issued] = await tx.$queryRaw<
    { license_id: number }[]
  >`SELECT license_id FROM license_ownership_history WHERE tenant_id=${tenant_id} AND order_id=${order.id} AND holder_type='ORGANIZATION' AND holder_id=${c.org} AND operator_active`;
  if (!issued || +(await clock(tx)) >= Date.parse(expiresAt)) throw conflict();
  await audit(tx, p, 'AGREEMENT_PAID', issued.license_id, {
    orderId: order.id,
    agreementId: row.public_id,
    organization: c.org,
  });
  return { orderId: order.id };
}

export const ownerDecision = z.union([
  checkoutInput,
  z.object({ ...decision, action: z.literal('ACCEPT'), offerSha256: hash.optional() }).strict(),
  z.object({ ...decision, action: z.literal('DECLINE') }).strict(),
]);
export const vendorDecision = z.discriminatedUnion('action', [
  z.object({ ...decision, action: z.literal('WITHDRAW') }).strict(),
  z
    .object({
      action: z.literal('OFFER'),
      channel: hash,
      revisionId: id,
      amount: z
        .string()
        .regex(/^(0|[1-9]\d{0,9})\.\d{2}$/)
        .refine((x) => x !== '0.00'),
      seats: id.max(100),
      validDays: id.max(30),
    })
    .strict(),
]);
type Action = z.infer<typeof vendorDecision> | z.infer<typeof ownerDecision>;
async function clock(tx: Tx) {
  return (await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`)[0].now;
}
// Only the negotiated unit price replaces the published base price. Never
// create a public revision, order, or payment from a negotiation response.
export async function agreements(
  tx: Tx,
  p: Principal,
  productId?: number,
  before?: number,
  input?: Action,
  token = '',
) {
  const c = agreementChannel(p, productId);
  if (!c) throw missing();
  if (input?.action === 'PAY_WALLET') {
    if (!checkoutEnabled(c)) throw missing();
    const [wallet] = await tx.$queryRaw<
      { currency: string }[]
    >`SELECT currency FROM wallets WHERE tenant_id=${c.tenant} AND user_id=${c.owner} FOR UPDATE`;
    if (wallet?.currency !== 'NGN') throw createError(422, 'WALLET_REQUIRED', 'A funded NGN wallet is required');
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(213478,${c.tenant}::int)`;
  }
  const vendor = p.scope === 'VENDOR';
  const [org] = await tx.$queryRaw<{ name: string }[]>`SELECT o.name FROM organizations o
 JOIN organization_members m ON m.org_id=o.id AND m.tenant_id=o.tenant_id
 JOIN users u ON u.id=m.user_id AND u.tenant_id=m.tenant_id
 WHERE o.tenant_id=${c.tenant} AND o.id=${c.org} AND o.status='ACTIVE' AND m.id=${c.ownerMember} AND m.role='OWNER'
 AND u.id=${c.owner} AND u.email_verified AND u.account_status='ACTIVE' FOR SHARE OF o,m,u`;
  const [product] = await tx.$queryRaw<
    { id: number; name: string; category: number | null; active: boolean }[]
  >`SELECT d.id,p.name,p.category_id category,(NOT p.is_demo AND d.managed_licensing AND p.status='ACTIVE' AND p.currency='NGN') active
 FROM digital_products d JOIN products p ON p.id=d.product_id AND p.tenant_id=d.tenant_id
 JOIN users u ON u.id=p.vendor_id AND u.tenant_id=p.tenant_id
 WHERE d.tenant_id=${c.tenant} AND p.id=${c.product} AND p.vendor_id=${c.seller} AND u.account_status='ACTIVE' AND p.product_type='DIGITAL' FOR SHARE OF d,p,u`;
  if (!org || !product) throw missing();
  const channel = termsDigest(c);
  const planKey = { tenant_id: c.tenant, digital_product_id: product.id, seller_id: c.seller };
  const where = { ...planKey, product_id: c.product, org_id: c.org, owner_member_id: c.ownerMember, owner_id: c.owner };
  const plans = await tx.licensePlanRevision.findMany({
    where: { ...planKey, retired_at: null, published_at: { lte: await clock(tx) } },
    take: 101,
    orderBy: { id: 'desc' },
  });
  const available = product.active && await policyScopeReady(tx, c.tenant, product.id, c.product)
    ? plans.flatMap((plan) => {
        const t = planInput.safeParse(plan.terms);
        return t.success && policyAvailable(plan, c.product, true) &&
          t.data.type === 'ENTERPRISE' &&
          t.data.price.currency === 'NGN' &&
          t.data.activation.limit !== null &&
          !t.data.upgradeFromRevisionId
          ? [{ revisionId: plan.id, revision: plan.revision, terms: t.data }]
          : [];
      })
    : [];
  if (input) {
    if (vendor !== (input.action === 'OFFER' || input.action === 'WITHDRAW')) throw missing();
    if (input.action === 'PAY_WALLET' || input.action === 'REVIEW_TOTAL') {
      const [lock] = await tx.$queryRaw<
        { id: number }[]
      >`SELECT id FROM license_agreements WHERE tenant_id=${c.tenant} AND public_id=${input.agreementId}::uuid AND owner_id=${p.actor} FOR UPDATE`;
      if (!lock) throw missing();
      const row = await tx.licenseAgreement.findFirst({ where: { ...where, id: lock.id } });
      if (!row) throw missing();
      const active = available.some((a) => a.revisionId === row.revision_id);
      if (!active && input.action !== 'PAY_WALLET') throw conflict();
      const plan = plans.find((r) => r.id === row.revision_id) ??
        await tx.licensePlanRevision.findFirst({ where: { ...planKey, id: row.revision_id } });
      if (!plan) throw conflict();
      return checkout(tx, p, c, row, product, input, token, plan.terms, active);
    }
    const candidate = input.action === 'OFFER' ? randomUUID() : input.agreementId;
    const prior = await receipt(tx, p, 'AGREEMENT', token, JSON.stringify([channel, input]), candidate);
    if (prior) return { agreementId: prior };
    if (input.action === 'OFFER') {
      const plan = plans.find((row) => row.id === input.revisionId);
      if (!plan || input.channel !== channel || !available.some((row) => row.revisionId === plan.id)) throw conflict();
      const now = await clock(tx);
      const offer = {
        ...where,
        public_id: candidate,
        revision_id: plan.id,
        amount: new Prisma.Decimal(input.amount),
        currency: 'NGN',
        seats: input.seats,
        offered_at: now,
        expires_at: new Date(+now + 86400000 * input.validDays),
      };
      const snapshot = { ...offer, offer_en_v1: enterpriseOfferText(offer, plan, org.name, product.name) };
      await tx.licenseAgreement.create({ data: withTenantId({ ...snapshot, digest: agreementDigest(snapshot, channel, plan.terms) }) });
    } else {
      const [lock] = await tx.$queryRaw<
        { id: number }[]
      >`SELECT id FROM license_agreements WHERE tenant_id=${c.tenant} AND public_id=${candidate}::uuid AND owner_id=${c.owner} AND seller_id=${c.seller} AND org_id=${c.org} FOR UPDATE`;
      if (!lock) throw missing();
      const row = await tx.licenseAgreement.findFirst({ where: { ...where, id: lock.id } });
      if (!row) throw missing();
      const now = await clock(tx);
      if (row.decision || row.expires_at <= now || input.digest !== row.digest) throw conflict();
      if (input.action === 'ACCEPT') {
        const plan = plans.find((plan) => plan.id === row.revision_id);
        if (
          !plan ||
          !row.offer_en_v1 ||
          archivedAgreement(row.offer_en_v1).sha256 !== input.offerSha256 ||
          !available.some((a) => a.revisionId === plan.id) ||
          agreementDigest(row, channel, plan.terms) !== row.digest
        )
          throw conflict();
      }
      const result = await tx.licenseAgreement.updateMany({
        where: { ...where, id: row.id, decision: null, expires_at: { gt: now } },
        data: {
          decision: input.action === 'ACCEPT' ? 'ACCEPTED' : input.action === 'DECLINE' ? 'DECLINED' : 'WITHDRAWN',
          decided_at: now,
        },
      });
      if (result.count !== 1) throw conflict();
    }
    await audit(tx, p, `AGREEMENT_${input.action}`, undefined, {
      agreementId: candidate,
      ...(input.action === 'ACCEPT' ? { offerSha256: input.offerSha256 } : {}),
      org: c.org,
      product: c.product,
    });
    return { agreementId: candidate };
  }
  const rows = await tx.licenseAgreement.findMany({
    where: { ...where, id: { lt: before } },
    orderBy: { id: 'desc' },
    take: 21,
  });
  const revisions = await tx.licensePlanRevision.findMany({
    where: { ...planKey, id: { in: rows.map((row) => row.revision_id) } },
  });
  const redemptions = await tx.licenseLine.findMany({
    where: { tenant_id: c.tenant, agreement_id: { in: rows.map((r) => r.id) } },
    select: { agreement_id: true, order_id: true },
  });
  const now = await clock(tx);
  const items = rows.slice(0, 20).map((row) => {
    const plan = revisions.find((r) => r.id === row.revision_id);
    if (!plan || agreementDigest(row, channel, plan.terms) !== row.digest) throw conflict();
    const terms = planInput.parse(plan.terms);
    const state =
      row.decision ??
      (row.expires_at <= now ? 'EXPIRED' : row.offer_en_v1 && available.some((a) => a.revisionId === plan.id) ? 'OFFERED' : 'UNAVAILABLE');
    const paid = redemptions.find((r) => r.agreement_id === row.id);
    return {
      ...(paid ? { redeemed: true, ...(!vendor ? { orderId: paid.order_id } : {}) } : {}),
      ...(!vendor &&
      !paid &&
      checkoutEnabled(c) &&
      state === 'ACCEPTED' &&
      row.expires_at > now &&
      available.some((a) => a.revisionId === plan.id)
        ? { canCheckout: true }
        : {}),
      agreementId: row.public_id,
      ...(row.offer_en_v1 ? { document: archivedAgreement(row.offer_en_v1) } : {}),
      digest: row.digest,
      revision: plan.revision,
      terms: { ...terms, price: { amount: row.amount.toFixed(2), currency: row.currency } },
      seats: row.seats,
      offeredAt: row.offered_at,
      expiresAt: row.expires_at,
      state,
      decidedAt: row.decided_at,
    };
  });
  return {
    items,
    nextBefore: rows.length > 20 ? rows[19].id : null,
    organization: org.name,
    product: product.name,
    sellerId: c.seller,
    ...(vendor ? { channel, available } : {}),
  };
}
