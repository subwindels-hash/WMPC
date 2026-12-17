import { policyProducts, upgradesEnabled, packagesEnabled, salesAllowed } from '../config/licenseRollout.js';
import { withTenantId } from '../config/database.js';
import { randomUUID } from 'node:crypto';
import type { LicensePlanRevision, Prisma } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { audit, receipt, type Principal } from './licenseActivation.service.js';
import {
  checkoutAgreement,
  policyAvailable,
  policyScopeReady,
  packageOffers,
  planInput,
  termsDigest,
  stableRelease,
  checkoutDigest,
} from './licensing.service.js';

type Tx = Prisma.TransactionClient;
const missing = () => createError(404, 'NOT_FOUND', 'License plan or digital product not found');
const stale = () => createError(412, 'STALE_REVISION', 'Refresh the plan and review the current terms');
export { addOn, addOns, planInput } from './licensing.service.js';
export const transitionInput = z
  .object({ state: z.enum(['PUBLISHED', 'RETIRED']), reason: z.string().trim().min(3).max(500) })
  .strict();

export async function ownedProduct(tx: Tx, p: Principal, productId: number) {
  if (p.scope !== 'VENDOR') throw missing();
  const dp = await tx.digitalProduct.findFirst({
    where: {
      tenant_id: p.tenant,
      product_id: productId,
      product: { tenant_id: p.tenant, vendor_id: p.actor, product_type: 'DIGITAL' },
    },
    select: { id: true },
  });
  if (!dp) throw missing();
  return dp.id;
}
function dto(row: LicensePlanRevision) {
  return {
    planId: row.plan_id,
    revision: row.revision,
    licenseRevisionId: row.id,
    state: row.retired_at ? 'RETIRED' : row.published_at ? 'PUBLISHED' : 'DRAFT',
    terms: row.terms,
    termsDigest: termsDigest(row.terms),
    ...(row.policy_decision
      ? { policyDecision: row.policy_decision, policyReviewedAt: row.policy_reviewed_at }
      : {}),
    publishedAt: row.published_at,
    retiredAt: row.retired_at,
  };
}
const scope = (p: Principal) => ({ tenant_id: p.tenant, seller_id: p.actor });
export async function plans(tx: Tx, p: Principal, productId: number, before?: number) {
  const digital_product_id = await ownedProduct(tx, p, productId);
  const rows = await tx.licensePlanRevision.findMany({
    where: { ...scope(p), digital_product_id, id: { lt: before } },
    orderBy: { id: 'desc' },
    take: 26,
  });
  const sources = upgradesEnabled(p.tenant, productId)
    ? await tx.licensePlanRevision.findMany({
        where: { ...scope(p), digital_product_id, published_at: { lte: new Date() }, retired_at: null },
        orderBy: { id: 'desc' },
        take: 10,
      })
    : [];
  const upgradeSources = sources.flatMap((row) => {
    const plan = planInput.safeParse(row.terms);
    return plan.success && plan.data.activation.limit && plan.data.use.mode === 'PERPETUAL'
      ? [
          {
            planId: row.plan_id,
            licenseRevisionId: row.id,
            name: plan.data.name,
            revision: row.revision,
            amount: plan.data.price.amount,
          },
        ]
      : [];
  });
  return {
    policyRequired: policyProducts(p.tenant).includes(productId),
    upgradeSources,
    items: rows.slice(0, 25).map(dto),
    nextBefore: rows.length > 25 ? rows[24].id : null,
  };
}
async function lockProduct(tx: Tx, p: Principal, dp: number) {
  await tx.$queryRaw`SELECT id FROM digital_products WHERE tenant_id=${p.tenant} AND id=${dp} FOR UPDATE`;
  const current = await tx.digitalProduct.findFirst({
    where: {
      id: dp,
      tenant_id: p.tenant,
      product: { tenant_id: p.tenant, vendor_id: p.actor, product_type: 'DIGITAL' },
    },
    select: { product: { select: { id: true, price: true, currency: true } } },
  });
  if (!current || p.scope !== 'VENDOR') throw missing();
  return current.product;
}
async function planProduct(tx: Tx, p: Principal, plan_id: string) {
  const row = await tx.licensePlanRevision.findFirst({
    where: { ...scope(p), plan_id },
    select: { digital_product_id: true },
  });
  if (!row) throw missing();
  return row.digital_product_id;
}
async function validatePolicyScope(tx: Tx, p: Principal, dp: number, productId: number, structured: boolean) {
  const enabled = policyProducts(p.tenant).includes(productId);
  if (enabled !== structured || !(await policyScopeReady(tx, p.tenant, dp, productId)))
    throw createError(409, 'POLICY_SCOPE', 'Check product enrollment and include the required policy');
}

export const policyDecision = z.strictObject({
  subject: z.literal('LICENSE_PLAN'),
  policyId: z.number().int().positive().max(2147483647),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  decision: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().trim().min(3).max(500),
});

// The governance API uses a typed subject; its id is an immutable licensing
// revision, never an unscoped governance policy id or a caller-supplied actor.
export async function reviewPolicy(
  tx: Tx,
  p: Principal,
  id: number,
  reason: string,
  command?: { input: z.infer<typeof policyDecision>; token: string; revision: number },
) {
  const products = policyProducts(p.tenant);
  if (p.scope !== 'ADMIN' || !products.length) throw missing();
  if (command)
    await tx.$queryRaw`SELECT id FROM license_plan_revisions WHERE tenant_id=${p.tenant} AND id=${id} FOR UPDATE`;
  const row = await tx.licensePlanRevision.findFirst({ where: { id, tenant_id: p.tenant } });
  if (!row || row.seller_id === p.actor || !planInput.safeParse(row.terms).data?.legalPolicy) throw missing();
  const dp = await tx.digitalProduct.findFirst({
    where: {
      tenant_id: p.tenant,
      id: row.digital_product_id,
      product_id: { in: products },
      product: { tenant_id: p.tenant, vendor_id: row.seller_id, product_type: 'DIGITAL' },
    },
    select: { product_id: true, product: { select: { name: true } } },
  });
  if (!dp) throw missing();
  const digest = termsDigest(row.terms);
  const evidence = { planId: row.plan_id, revision: row.revision, digest, productId: dp.product_id, reason };
  if (!command) {
    const prior = await tx.licensePlanRevision.findFirst({
      where: {
        tenant_id: p.tenant,
        plan_id: row.plan_id,
        digital_product_id: row.digital_product_id,
        seller_id: row.seller_id,
        revision: { lt: row.revision },
        published_at: { not: null },
      },
      orderBy: { revision: 'desc' },
    });
    await audit(tx, p, 'POLICY_INSPECT', undefined, evidence);
    return {
      ...dto(row),
      productId: dp.product_id,
      product: dp.product.name,
      sellerId: row.seller_id,
      previous: prior ? dto(prior) : null,
    };
  }
  const { input, token, revision } = command;
  if (input.policyId !== id || revision !== row.revision || digest !== input.digest) throw stale();
  const prior = await receipt(tx, p, 'POLICY_REVIEW', token, JSON.stringify([revision, input]), row.plan_id);
  if (prior) return dto(row);
  if (row.policy_decision || row.retired_at || row.published_at) throw stale();
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  const result = await tx.licensePlanRevision.update({
    where: { id: row.id, tenant_id: p.tenant },
    data: {
      policy_decision: input.decision,
      policy_reviewer_id: p.actor,
      policy_reviewed_at: now,
      policy_digest: digest,
      policy_reason: input.reason,
    },
  });
  await audit(tx, p, `POLICY_${input.decision}`, undefined, evidence);
  return dto(result);
}

export async function draft(
  tx: Tx,
  p: Principal,
  selector: { productId: number } | { planId: string; revision: number },
  terms: z.infer<typeof planInput>,
  token: string,
) {
  const creating = 'productId' in selector;
  const dp = creating ? await ownedProduct(tx, p, selector.productId) : await planProduct(tx, p, selector.planId);
  const product = await lockProduct(tx, p, dp);
  const candidate = creating ? randomUUID() : selector.planId;
  const revision = creating ? 1 : selector.revision + 1;
  const previous = await receipt(tx, p, 'PLAN_DRAFT', token, JSON.stringify([selector, terms]), candidate);
  const plan_id = previous ?? candidate;
  const where = { ...scope(p), digital_product_id: dp, plan_id };
  if (previous) return dto(await tx.licensePlanRevision.findFirstOrThrow({ where: { ...where, revision } }));
  await validatePolicyScope(tx, p, dp, product.id, !!terms.legalPolicy);
  if (!creating) {
    const latest = await tx.licensePlanRevision.findFirstOrThrow({ where, orderBy: { revision: 'desc' } });
    if (latest.revision !== selector.revision) throw stale();
    if (!latest.published_at && !latest.retired_at)
      throw createError(409, 'DRAFT_EXISTS', 'Publish or retire the outstanding draft first');
  }
  const row = await tx.licensePlanRevision.create({ data: withTenantId({ ...where, revision, terms, published_at: null }) });
  await audit(tx, p, 'PLAN_DRAFT', undefined, { planId: plan_id, revision, digitalProductId: dp });
  return dto(row);
}
// The pilot only changes capacity and coverage. Never change the binding
// policy, download quota, contractual terms or use window as a side effect.
export function compatibleUpgrade(source: z.infer<typeof planInput>, target: z.infer<typeof planInput>) {
  const policy = (t: typeof source) =>
    termsDigest({
      environments: [...t.activation.environments].sort(),
      delivery: t.delivery ?? null,
      legalPolicy: t.legalPolicy ? { ...t.legalPolicy, changeSummary: null } : null,
      terms: t.terms,
      refundPolicy: t.refundPolicy,
      response: t.responsePolicy ?? null,
    });
  const sites = ['SINGLE_SITE', 'MULTI_SITE'];
  return (
    source.price.currency === 'NGN' &&
    target.price.currency === 'NGN' &&
    Number(target.price.amount) > Number(source.price.amount) &&
    source.use.mode === 'PERPETUAL' &&
    target.use.mode === 'PERPETUAL' &&
    (source.type === target.type || (sites.includes(source.type) && target.type === 'MULTI_SITE')) &&
    source.activation.limit !== null &&
    target.activation.limit !== null &&
    target.activation.limit > source.activation.limit &&
    policy(source) === policy(target) &&
    (['support', 'updates'] as const).every((k) => {
      const a = source[k],
        b = target[k];
      return (
        a.mode === 'NONE' ||
        b.mode === 'PERPETUAL' ||
        (a.mode === 'FINITE' && b.mode === 'FINITE' && a.unit === b.unit && b.count >= a.count)
      );
    })
  );
}

export async function transition(
  tx: Tx,
  p: Principal,
  plan_id: string,
  revision: number,
  input: z.infer<typeof transitionInput>,
  token: string,
) {
  const dp = await planProduct(tx, p, plan_id);
  const product = await lockProduct(tx, p, dp);
  const where = { ...scope(p), digital_product_id: dp, plan_id };
  const row = await tx.licensePlanRevision.findFirst({ where: { ...where, revision } });
  if (!row) throw missing();
  if (await receipt(tx, p, 'PLAN_STATE', token, JSON.stringify([plan_id, revision, input]), plan_id))
    return dto(row);
  const publish = input.state === 'PUBLISHED';
  if (row.retired_at || (publish && row.published_at)) throw stale();
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  if (publish) {
    const validated = planInput.parse(row.terms);
    await validatePolicyScope(tx, p, dp, product.id, !!validated.legalPolicy);
    if (
      validated.legalPolicy &&
      (row.policy_decision !== 'APPROVED' || row.policy_digest !== termsDigest(row.terms))
    )
      throw createError(409, 'POLICY_REVIEW_REQUIRED', 'Independent approval of this exact revision is required');
    const packages = packagesEnabled(p.tenant, product.id);
    if (validated.upgradeFromRevisionId) {
      if (!upgradesEnabled(p.tenant, product.id))
        throw createError(409, 'UPGRADES_PAUSED', 'Upgrade publication is paused');
      const source = await tx.licensePlanRevision.findFirst({
        where: {
          ...scope(p),
          digital_product_id: dp,
          id: validated.upgradeFromRevisionId,
          plan_id: { not: plan_id },
          published_at: { lte: now },
          retired_at: null,
        },
      });
      const parsed = planInput.safeParse(source?.terms);
      if (!parsed.success || !compatibleUpgrade(parsed.data, validated))
        throw createError(
          409,
          'INVALID_UPGRADE',
          'Choose a published lower package with matching policies, perpetual use and no reduction in coverage',
        );
    }
    if (packages) {
      if (product.currency !== 'NGN')
        throw createError(409, 'LICENSE_PRICE_MISMATCH', 'Fixed wallet packages currently require NGN');
      const others = await tx.licensePlanRevision.findMany({
        where: {
          ...scope(p),
          digital_product_id: dp,
          plan_id: { not: plan_id },
          retired_at: null,
          published_at: { lte: now },
        },
        select: { terms: true },
        take: 10,
      });
      if (others.length >= 10)
        throw createError(409, 'PACKAGE_LIMIT', 'Retire a package before publishing more than ten');
      if (
        !product.price.eq(validated.price.amount) &&
        !others.some((o) => {
          const parsed = planInput.safeParse(o.terms);
          return (
            parsed.success &&
            parsed.data.price.currency === product.currency &&
            product.price.eq(parsed.data.price.amount)
          );
        })
      )
        throw createError(409, 'BASE_PLAN_REQUIRED', 'Publish a plan at the listing price first');
    }
    if (
      product.currency !== validated.price.currency ||
      (packages ? product.price.gt(validated.price.amount) : !product.price.eq(validated.price.amount)) ||
      product.price.lte(0)
    ) {
      throw createError(
        409,
        'LICENSE_PRICE_MISMATCH',
        packages
          ? 'Use the listing currency and at least the listing price'
          : 'Paid base plans must match the catalog price and currency',
      );
    }
    await tx.licensePlanRevision.updateMany({
      where: { ...where, retired_at: null, published_at: { not: null } },
      data: { retired_at: now },
    });
  }
  const updated = await tx.licensePlanRevision.update({
    where: { id: row.id },
    data: publish ? { published_at: now } : { retired_at: now },
  });
  await audit(tx, p, `PLAN_${input.state}`, undefined, {
    planId: plan_id,
    revision,
    productId: product.id,
    reason: input.reason,
  });
  return dto(updated);
}

// The caller resolves the tenant from an active public listing, then opens
// a fresh, non-platform transaction. Recheck ownership and availability here.
export async function catalogPlans(tx: Tx, tenant_id: number, productId: number, before?: number) {
  if (!(await tx.tenant.findFirst({ where: { id: tenant_id, status: 'ACTIVE' }, select: { id: true } })))
    throw missing();
  const dp = await tx.digitalProduct.findFirst({
    where: {
      tenant_id,
      product_id: productId,
      managed_licensing: true,
      product: { tenant_id, product_type: 'DIGITAL', status: 'ACTIVE' },
    },
    select: { id: true, product: { select: { vendor_id: true, price: true, currency: true } } },
  });
  if (!dp) throw missing();
  if (!salesAllowed(tenant_id, productId)) return { items: [], nextBefore: null };
  if (packagesEnabled(tenant_id, productId)) {
    const offers = salesAllowed(tenant_id, productId, 'WALLET')
      ? await packageOffers(
          tx,
          tenant_id,
          productId,
          dp.id,
          dp.product.vendor_id,
          dp.product.price,
          dp.product.currency,
        )
      : [];
    const stable = offers[0]?.stable;
    const items = offers.map(({ row, digest, terms }) => ({
      licenseRevisionId: row.id,
      revision: row.revision,
      terms,
      agreement: checkoutAgreement(row, productId, stable ?? null),
      termsDigest: digest,
    }));
    return {
      packages: true,
      items,
      stable: stable ? { version: stable.version, compatibility: stable.compatibility } : null,
      nextBefore: null,
    };
  }
  if (!(await policyScopeReady(tx, tenant_id, dp.id, productId))) return { items: [], nextBefore: null };
  const rows = await tx.licensePlanRevision.findMany({
    where: {
      tenant_id,
      digital_product_id: dp.id,
      seller_id: dp.product.vendor_id,
      published_at: { lte: new Date() },
      retired_at: null,
      id: { lt: before },
    },
    orderBy: { id: 'desc' },
    take: 11,
  });
  const stable = await stableRelease(tx, tenant_id, dp.id, dp.product.vendor_id);
  const items = rows.slice(0, 10).flatMap((row) => {
    const parsed = planInput.safeParse(row.terms);
    if (
      !parsed.success ||
      !policyAvailable(row, productId) ||
      parsed.data.price.currency !== dp.product.currency ||
      !dp.product.price.eq(parsed.data.price.amount)
    )
      return [];
    return [
      {
        licenseRevisionId: row.id,
        revision: row.revision,
        terms: parsed.data,
        agreement: checkoutAgreement(row, productId, stable),
        termsDigest: checkoutDigest(row.terms, stable),
      },
    ];
  });
  return {
    items,
    stable: items.length && stable ? { version: stable.version, compatibility: stable.compatibility } : null,
    nextBefore: rows.length > 10 ? rows[9].id : null,
  };
}
