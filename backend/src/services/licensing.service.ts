import { licensePrefix } from '../config/licenseProfile.js';
import { withTenantId } from '../config/database.js';
import { policyProducts, packagesEnabled, salesAllowed } from '../config/licenseRollout.js';
import { createCipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Prisma, type LicensePlanRevision, type LicenseAgreement, type Order, type OrderItem } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';

type Tx = Prisma.TransactionClient;
export const scanStates = () => (process.env.NODE_ENV === 'test' ? ['CLEAN', 'TEST_ONLY'] : ['CLEAN']);
export const term = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('NONE') }).strict(),
  z.object({ mode: z.literal('PERPETUAL') }).strict(),
  z
    .object({
      mode: z.literal('FINITE'),
      unit: z.enum(['DAY', 'MONTH']),
      count: z.number().int().positive().max(36500),
    })
    .strict(),
]);
// Absent means a historical free-text agreement, never an implied permission.
export const legalPolicy = z.strictObject({
  version: z.literal(1),
  commercialUse: z.enum(['PROHIBITED', 'OWN_BUSINESS', 'CLIENT_WORK']),
  redistribution: z.enum(['PROHIBITED', 'EMBEDDED_ONLY']),
  resale: z.literal('PROHIBITED'),
  transfer: z.enum(['PROHIBITED', 'ONE_GIFT_AFTER_30_DAYS']),
  enterprise: z.enum(['NOT_INCLUDED', 'NAMED_MEMBERS']),
  termination: z.string().trim().min(10).max(1500),
  noticeDays: z.number().int().min(1).max(365),
  cureDays: z.number().int().min(1).max(365),
  changeSummary: z.string().trim().min(5).max(500),
}).refine(p => p.cureDays <= p.noticeDays &&
  (p.redistribution !== 'EMBEDDED_ONLY' || p.commercialUse === 'CLIENT_WORK'),
  'Cure must fit within notice; embedded distribution requires client work');

export const baseTerms = z.object({
  legalPolicy: legalPolicy.optional(),
  offer: z.literal('BASE'),
  type: z.enum(['SINGLE_SITE', 'MULTI_SITE', 'DEVELOPER', 'EXTENDED', 'ENTERPRISE', 'UNLIMITED', 'LIFETIME']),
  price: z.object({ amount: z.string().regex(/^\d{1,10}\.\d{2}$/), currency: z.string().regex(/^[A-Z]{3}$/) }),
  activation: z.object({
    environments: z
      .array(z.enum(['PRODUCTION', 'STAGING', 'DEVELOPMENT', 'LOCALHOST']))
      .min(1)
      .default(['PRODUCTION']),
    limit: z.number().int().positive().max(1000000).nullable(),
    unlimited: z.boolean(),
  }),
  use: term,
  support: term,
  updates: term,
  // Optional, plan-scoped offline authorization lease. Missing legacy values
  // default to online-only; the cap bounds delayed revocation exposure.
  offlineGraceHours: z.number().int().min(0).max(24).default(0),
  responsePolicy: z.string().trim().min(1).max(1000).optional(),
  terms: z.string().min(1),
  refundPolicy: z.string().min(1),
});
export const termsSchema = baseTerms.refine(
  (t) =>
    (!t.legalPolicy || (
      (t.legalPolicy.transfer === 'PROHIBITED' || t.type === 'SINGLE_SITE') &&
      (t.legalPolicy.enterprise === 'NAMED_MEMBERS') === (t.type === 'ENTERPRISE') &&
      (t.type !== 'ENTERPRISE' || t.legalPolicy.commercialUse !== 'PROHIBITED')
    )) &&
    t.use.mode !== 'NONE' &&
    (t.activation.limit === null) === t.activation.unlimited &&
    (t.type !== 'SINGLE_SITE' || t.activation.limit === 1) &&
    (t.type !== 'LIFETIME' || t.use.mode === 'PERPETUAL'),
);

const amount = baseTerms.shape.price.shape.amount.refine((v) => Number(v) > 0);
export const addOn = z.union([
  z
    .object({
      kind: z.enum(['RENEW_USE', 'RENEW_SUPPORT', 'RENEW_UPDATE']),
      amount,
      unit: z.enum(['DAY', 'MONTH']),
      count: z.number().int().positive().max(3650),
    })
    .strict()
    .refine((v) => v.unit === 'DAY' || v.count <= 120),
  z.object({ kind: z.literal('ADD_SEATS'), amount, count: z.number().int().positive().max(10000) }).strict(),
]);
export const addOns = z
  .array(addOn)
  .max(4)
  .refine((rows) => new Set(rows.map((r) => r.kind)).size === rows.length, 'Only one offer per entitlement');
const input = baseTerms
  .extend({
    addOns: addOns.optional(),
    upgradeFromRevisionId: z.number().int().positive().max(2147483647).optional(),
    name: z.string().trim().min(1).max(120),
    price: baseTerms.shape.price.strict(),
    activation: baseTerms.shape.activation
      .extend({
        required: z.literal(true),
        environments: baseTerms.shape.activation.shape.environments.removeDefault().max(4),
      })
      .strict(),
    terms: z.string().trim().min(1).max(10000),
    refundPolicy: z.string().trim().min(1).max(5000),
    documentationUrl: z.string().url().max(1000).startsWith('https://').optional(),
    delivery: z
      .object({
        days: z.number().int().positive().max(36500).nullable(),
        maxDownloads: z.number().int().positive().max(1000000).nullable(),
      })
      .strict()
      .optional(),
  })
  .strict();
// Validate the same entitlement rules again at checkout. The extra disclosure
// fields must also survive the immutable snapshot and digest.
export const planInput = input.refine(
  (value) => termsSchema.safeParse(value).success,
  'Invalid license type, use or activation limits',
);

export function rightWindow(start: Date, t: z.infer<typeof term>, anchorDay = start.getUTCDate()) {
  if (t.mode === 'NONE') return { mode: t.mode, starts_at: null, ends_at: null };
  if (t.mode === 'PERPETUAL') return { mode: t.mode, starts_at: start, ends_at: null };
  const end = new Date(start);
  if (t.unit === 'DAY') end.setUTCDate(end.getUTCDate() + t.count);
  else {
    // Move from the first so Jan 31 + 1 month cannot overflow into March.
    end.setUTCMonth(end.getUTCMonth() + t.count, 1);
    const last = new Date(end);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    // A continuous renewal restores the original day after a short month.
    end.setUTCDate(Math.min(Math.max(anchorDay, start.getUTCDate()), last.getUTCDate()));
  }
  return { mode: t.mode, starts_at: start, ends_at: end };
}

export function keyMaterial() {
  const encryption = process.env.LICENSE_ENCRYPTION_KEY_V1;
  const lookup = process.env.LICENSE_LOOKUP_KEY;
  const valid = /^[a-f\d]{64}$/i;
  if (
    !encryption ||
    !lookup ||
    !valid.test(encryption) ||
    !valid.test(lookup) ||
    encryption.toLowerCase() === lookup.toLowerCase()
  ) {
    throw createError(503, 'LICENSING_UNAVAILABLE', 'Licensing key material is unavailable');
  }
  return { encryption: Buffer.from(encryption, 'hex'), lookup: Buffer.from(lookup, 'hex') };
}

export function sealKey(tenant: number, material: ReturnType<typeof keyMaterial>, public_id: string = randomUUID()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  // 32 independent five-bit symbols; 256 is divisible by 32.
  const symbols = Array.from(randomBytes(32), (byte) => alphabet[byte & 31]).join('');
  const value = `${licensePrefix}-${symbols.match(/.{4}/g)!.join('-')}`;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', material.encryption, iv);
  cipher.setAAD(Buffer.from(`license:1:${tenant}:${public_id}`));
  const ciphertext = Buffer.concat([cipher.update(value, 'ascii'), cipher.final()]);
  return {
    public_id,
    key_version: 1,
    key_suffix: value.slice(-4),
    key_digest: createHmac('sha256', material.lookup).update(value).digest('hex'),
    key_envelope: Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64'),
  };
}

// Digest the exact immutable JSONB revision with deterministic object key ordering.
export function canonicalJson(terms: Prisma.JsonValue): string {
  return JSON.stringify(terms, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
export function termsDigest(terms: Prisma.JsonValue): string {
  return createHash('sha256').update(canonicalJson(terms)).digest('hex');
}

// A private quote replaces the public list price, not the plan's activation
// limit. Never render this document with the personal checkout clauses.
export function enterpriseOfferText(
  row: Pick<LicenseAgreement, 'public_id' | 'org_id' | 'product_id' | 'seller_id' | 'amount' | 'currency' |
    'seats' | 'offered_at' | 'expires_at' | 'revision_id'>,
  plan: Pick<LicensePlanRevision, 'revision' | 'terms'>,
  organization: string,
  product: string,
) {
  const t = planInput.parse(plan.terms);
  const price = { currency: row.currency, amount: row.amount.toFixed(2) };
  const p = t.legalPolicy;
  const duration = (v: z.infer<typeof term>) => v.mode === 'FINITE'
    ? `${v.count} ${v.unit.toLowerCase()}${v.count === 1 ? '' : 's'}`
    : v.mode === 'NONE' ? 'not included' : 'perpetual';
  return [
    'Windels enterprise license offer · English · TEXT_V1',
    `Quote ${row.public_id}`,
    `Organization: ${organization} (#${row.org_id})`,
    `Product: ${product} (#${row.product_id}) · Seller #${row.seller_id}`,
    `${t.name} · Plan revision ${plan.revision} (#${row.revision_id})`,
    `Offered: ${row.offered_at.toISOString()} · Respond and pay before: ${row.expires_at.toISOString()}`,
    '', 'Negotiated terms',
    `One organization license · ${price.currency} ${price.amount} before tax.`,
    `Team seats: ${row.seats}. Activation slots: ${t.activation.limit}. These limits are separate.`,
    `Activation required. Environments: ${t.activation.environments.join(', ')}.`,
    `Use: ${duration(t.use)}. Support: ${duration(t.support)}. Updates: ${duration(t.updates)}.`,
    `Offline validation grace: ${t.offlineGraceHours ?? 0} hours; revocation may take effect when that signed lease expires.`,
    ...(p ? [
      '', 'Named organization members only. No resale or ownership transfer.',
      `Commercial use: ${p.commercialUse === 'CLIENT_WORK' ? 'business and client work' : 'own business only'}.`,
      `Redistribution: ${p.redistribution === 'EMBEDDED_ONLY' ? 'only embedded in a finished client project' : 'prohibited'}.`,
      '', 'Termination conditions', p.termination,
      `${p.noticeDays} days’ notice, including ${p.cureDays} days to correct the issue.`,
      '', 'Revision summary', p.changeSummary,
    ] : []),
    '', 'Seller terms', t.terms, '', 'Refund policy', t.refundPolicy,
    ...(t.responsePolicy ? ['', 'Support response policy', t.responsePolicy] : []),
    '', 'Complete negotiated plan (JSON)', canonicalJson({ ...t, price }),
    '', 'I accept this offer and refund policy on behalf of the organization.',
    'Acceptance alone does not charge the wallet or issue a license. Review the tax and release before paying.',
  ].join('\n');
}

// Shared by enterprise checkout and historical evidence reconciliation.
export function agreementDigest(
  row: Pick<
    LicenseAgreement,
    'public_id' | 'amount' | 'seats' | 'currency' | 'offered_at' | 'expires_at' | 'revision_id' | 'offer_en_v1'
  >,
  channel: string,
  terms: Prisma.JsonValue,
) {
  return termsDigest({
    // V1 receipts predate the archive. Do not regenerate or upgrade them.
    ...(row.offer_en_v1 == null ? { version: 1 } : {
      version: 2, offerSha256: archivedAgreement(row.offer_en_v1).sha256,
    }),
    channel,
    agreementId: row.public_id,
    revisionId: row.revision_id,
    terms,
    amount: row.amount.toFixed(2),
    currency: row.currency,
    seats: row.seats,
    offeredAt: row.offered_at.toISOString(),
    expiresAt: row.expires_at.toISOString(),
  });
}

// The most recent visible stable release supplies both catalog disclosure and
// checkout pin. Seller drafts use the same snapshot as a starting point.
export function stableRelease(tx: Tx, tenant_id: number, digital_product_id: number, seller_id: number) {
  return tx.productVersion.findFirst({
    where: {
      tenant_id,
      digital_product_id,
      seller_id,
      channel: 'stable',
      withdrawn_at: null,
      published_at: { lte: new Date() },
      scan_state: { in: scanStates() },
    },
    orderBy: { sequence: 'desc' },
    select: { id: true, version: true, compatibility: true },
  });
}
export function checkoutDigest(
  terms: Prisma.JsonValue,
  release: { id: string; compatibility: Prisma.JsonValue } | null,
) {
  return release?.compatibility
    ? termsDigest({ terms, releaseId: release.id, compatibility: release.compatibility })
    : termsDigest(terms);
}

type Selection = {
  productId: number;
  licenseRevisionId?: number;
  acceptedTermsDigest?: string;
  acceptedAgreementDigest?: string;
  licenseAcceptance?: 'PERSONAL_V1';
};

// The immutable line, published revision and pinned release are the receipt's
// source records. V1 hashes the exact checkout statement, not a screenshot.
export const acceptanceStatement = 'I accept these license terms and refund policy for each unit.';
// Hash the actual UTF-8 document, not JSON encoding or regenerated HTML.
export function archivedAgreement(text: string) {
  return { locale: 'en' as const, format: 'TEXT_V1' as const, text,
    sha256: createHash('sha256').update(text, 'utf8').digest('hex') };
}

// Read the original bytes, never render old evidence from current offers.
export const agreementDocument = z.strictObject({
  locale: z.literal('en'), format: z.literal('TEXT_V1'), text: z.string().min(1), sha256: z.string(),
}).refine(d => archivedAgreement(d.text).sha256 === d.sha256);

// Only new structured personal offers use this presentation. History and
// idempotent retries always read the stored bytes, never this renderer.
export function checkoutAgreement(row: LicensePlanRevision, product: number,
  release: { version: string; compatibility: Prisma.JsonValue } | null) {
  if (!row.policy_decision) return undefined;
  const t = planInput.parse(row.terms);
  const p = t.legalPolicy;
  if (!p) return undefined;
  const coverage = (v: z.infer<typeof term>) => v.mode === 'FINITE'
    ? `${v.count} ${v.unit.toLowerCase()}${v.count === 1 ? '' : 's'}`
    : v.mode === 'NONE' ? 'not included' : 'perpetual';
  const use = { PROHIBITED: 'personal use only', OWN_BUSINESS: 'own business only', CLIENT_WORK: 'business and client work' };
  const lines = [
    'Windels license agreement · English · TEXT_V1',
    `Product #${product} · Seller #${row.seller_id} · Plan revision ${row.revision} (#${row.id})`,
    `${t.name} · ${t.type} · ${t.price.currency} ${t.price.amount} per license before tax`,
    `Activation required: ${t.activation.limit ?? 'unlimited'} slots. Environments: ${t.activation.environments.join(', ')}.`,
    `Use: ${coverage(t.use)}. Support: ${coverage(t.support)}. Updates: ${coverage(t.updates)}.`,
    `Offline validation grace: ${t.offlineGraceHours ?? 0} hours; revocation may take effect when that signed lease expires.`,
    ...(release ? [`Stable release: ${release.version}`] : []),
    ...(t.delivery ? [`Downloads: ${t.delivery.maxDownloads ?? 'unlimited'}; ${t.delivery.days ? `${t.delivery.days} days` : 'no expiry'}.`] : []),
    '', 'Permissions per license', `Commercial use: ${use[p.commercialUse]}.`,
    `Redistribution: ${p.redistribution === 'PROHIBITED' ? 'prohibited' : 'only embedded in a finished client project'}.`,
    'Resale prohibited. Enterprise use not included.',
    `Transfer: ${p.transfer === 'PROHIBITED' ? 'prohibited' : 'one gift after 30 days, subject to eligibility and Windels approval'}.`,
    '', 'Termination conditions', p.termination,
    `${p.noticeDays} days’ notice, including ${p.cureDays} days to correct the issue.`,
    '', 'Revision summary', p.changeSummary, '', 'Seller terms', t.terms, '', 'Refund policy', t.refundPolicy,
    ...(t.responsePolicy ? ['', 'Support response policy', t.responsePolicy] : []),
    '', 'Complete plan and compatibility record (JSON)',
    canonicalJson({ terms: row.terms, compatibility: release?.compatibility ?? null }),
    '', acceptanceStatement,
  ];
  return archivedAgreement(lines.join('\n'));
}

export function personalReceipt(
  line: {
    tenant_id: number;
    order_id: number;
    order_item_id: number;
    customer_id: number;
    seller_id: number;
    digital_product_id: number;
    revision_id: number;
    units: number;
    purchased_version_id: string | null;
    accepted_at: Date;
    agreement_en_v1?: string | null;
  },
  quote: string,
) {
  return termsDigest({
    profile: 'PERSONAL_V1',
    ...(line.agreement_en_v1 != null ? { agreementSha256: archivedAgreement(line.agreement_en_v1).sha256 } : {}),
    locale: 'en',
    statement: acceptanceStatement,
    tenant: line.tenant_id,
    order: line.order_id,
    item: line.order_item_id,
    actor: line.customer_id,
    seller: line.seller_id,
    digitalProduct: line.digital_product_id,
    revision: line.revision_id,
    units: line.units,
    release: line.purchased_version_id,
    acceptedAt: line.accepted_at.toISOString(),
    quote,
  });
}

const requote = () =>
  createError(409, 'REQUOTE_REQUIRED', 'Review the current license package and price before checkout');

// This is a fixed unit quote, not an amount submitted by the browser. The
// digest pins the listing, immutable revision, disclosures and stable release.
export function packageDigest(
  productId: number,
  revisionId: number,
  terms: Prisma.JsonValue,
  release: { id: string; compatibility: Prisma.JsonValue } | null,
) {
  return termsDigest({
    productId,
    revisionId,
    terms,
    releaseId: release?.id ?? null,
    compatibility: release?.compatibility ?? null,
  });
}
// Once a product has a structured draft, missing configuration must not
// reopen legacy offers. Check once per product, never per catalog row.
export async function policyScopeReady(tx: Tx, tenant: number, dp: number, product: number) {
  if (policyProducts(tenant).includes(product)) return true;
  const rows = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM license_plan_revisions WHERE tenant_id=${tenant} AND digital_product_id=${dp}
      AND terms ? 'legalPolicy' LIMIT 1`;
  return rows.length === 0;
}

// New sales only. Do not consult rollout configuration to verify an existing owner's rights.
export function policyAvailable(row: LicensePlanRevision, productId: number, organization = false) {
  const enabled = policyProducts(row.tenant_id).includes(productId);
  const structured = !!row.terms && typeof row.terms === 'object' && 'legalPolicy' in row.terms;
  if (!structured) return !enabled;
  const plan = planInput.safeParse(row.terms);
  return enabled && plan.success && (plan.data.type === 'ENTERPRISE') === organization &&
    row.policy_decision === 'APPROVED' && row.policy_digest === termsDigest(row.terms);
}

export async function packageOffers(
  tx: Tx,
  tenant_id: number,
  productId: number,
  dp: number,
  seller_id: number,
  price: Prisma.Decimal,
  currency: string,
) {
  const rows = await tx.licensePlanRevision.findMany({
    where: { tenant_id, digital_product_id: dp, seller_id, retired_at: null, published_at: { lte: new Date() } },
    orderBy: { id: 'asc' },
    take: 11,
  });
  if (!(await policyScopeReady(tx, tenant_id, dp, productId))) return [];
  if (rows.length > 10 || price.lte(0) || currency !== 'NGN') return [];
  const offers = rows.flatMap((row) => {
    const parsed = planInput.safeParse(row.terms);
    if (!policyAvailable(row, productId) || !parsed.success || parsed.data.price.currency !== currency || price.gt(parsed.data.price.amount)) return [];
    return [{ row, terms: parsed.data, amount: new Prisma.Decimal(parsed.data.price.amount) }];
  });
  // An independently priced catalog must actually offer its advertised floor.
  if (!offers.some((o) => o.amount.eq(price))) return [];
  const stable = await stableRelease(tx, tenant_id, dp, seller_id);
  return offers
    .sort((a, b) => a.amount.cmp(b.amount))
    .map((o) => ({ ...o, stable, digest: packageDigest(productId, o.row.id, o.row.terms, stable) }));
}

export async function priceLicensePackages(
  tx: Tx,
  input: {
    vendorId: number;
    currency?: string;
    paymentMethod: string;
    items: (Selection & { quantity: number; unitPrice: number; options?: unknown })[];
  },
  priced: {
    lines: {
      productId: number;
      productName: string;
      unitPrice: number;
      lineTotal: number;
      variationId?: number;
      flashApplied?: boolean;
    }[];
    subtotal: number;
  },
  special: boolean,
) {
  const pins = new Map<number, { license_revision_id: number; license_quote_digest: string }>();
  if (!process.env.LICENSE_PACKAGE_ALLOWLIST || !input.items.some((i) => i.licenseRevisionId)) return pins;
  const ids = [...new Set(input.items.filter((i) => i.licenseRevisionId).map((i) => i.productId))].sort(
    (a, b) => a - b,
  );
  for (const productId of ids) {
    const dp = await tx.digitalProduct.findFirst({
      where: { product_id: productId, managed_licensing: true },
      select: { id: true, tenant_id: true },
    });
    if (!dp?.tenant_id || !packagesEnabled(dp.tenant_id, productId)) continue;
    const tenant = dp.tenant_id;
    if (special || input.paymentMethod !== 'WALLET' || !salesAllowed(tenant, productId, 'WALLET'))
      throw createError(409, 'LICENSE_SALES_PAUSED', 'Wallet package checkout is unavailable');
    await tx.$queryRaw`SELECT id FROM digital_products WHERE tenant_id=${tenant} AND id=${dp.id} FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM products WHERE tenant_id=${tenant} AND id=${productId} FOR SHARE`;
    const product = await tx.product.findFirst({
      where: { id: productId, tenant_id: tenant, status: 'ACTIVE', vendor_id: input.vendorId, product_type: 'DIGITAL' },
      select: { price: true, currency: true, wholesale_price: true },
    });
    if (!product || product.currency !== (input.currency || 'NGN') || product.wholesale_price) throw requote();
    const offers = await packageOffers(tx, tenant, productId, dp.id, input.vendorId, product.price, product.currency);
    const seen = new Set<number>();
    for (const [index, item] of input.items.entries()) {
      if (item.productId !== productId) continue;
      const offer = offers.find((o) => o.row.id === item.licenseRevisionId);
      const line = priced.lines[index];
      if (
        !offer ||
        offer.digest !== item.acceptedTermsDigest ||
        seen.has(offer.row.id) ||
        item.options ||
        line.variationId ||
        line.flashApplied ||
        !offer.amount.eq(item.unitPrice) ||
        item.quantity > 50
      )
        throw requote();
      seen.add(offer.row.id);
      pins.set(index, { license_revision_id: offer.row.id, license_quote_digest: offer.digest });
      line.unitPrice = offer.amount.toNumber();
      line.lineTotal = offer.amount.mul(item.quantity).toNumber();
      line.productName = `${line.productName} — ${offer.terms.name} v${offer.row.revision}`;
    }
  }
  if (pins.size) {
    const subtotal = priced.lines.reduce((n, line) => n.plus(line.lineTotal), new Prisma.Decimal(0));
    if (subtotal.gt('9999999999.99')) throw requote();
    priced.subtotal = subtotal.toNumber();
  }
  return pins;
}

// A retry must use the exact accepted revision, even after retirement. Do not
// start a second purchase or silently pay the first order on changed terms.
export async function checkLicenseReplay(
  tx: Tx,
  order: Order,
  items: (Selection & { quantity: number; unitPrice?: number })[],
  request?: { currency?: string; paymentMethod: string; vendorId: number },
) {
  const accepted = items.filter((i) => i.licenseRevisionId || i.acceptedTermsDigest || i.acceptedAgreementDigest || i.licenseAcceptance);
  if (!order.managed_units && !accepted.length) return;
  const conflict = () =>
    createError(
      409,
      'IDEMPOTENCY_KEY_CONFLICT',
      'This checkout already has different license terms. Review your orders before retrying.',
    );
  if (!order.tenant_id || !accepted.length || accepted.reduce((n, i) => n + i.quantity, 0) !== order.managed_units)
    throw conflict();
  const rows = await tx.$queryRaw<
    Array<{
      product_id: number;
      revision_id: number;
      unit_price: Prisma.Decimal;
      digest: string | null;
      receipt: string | null;
      agreement_en_v1: string | null;
      terms: Prisma.JsonValue;
      units: number;
      id: string;
      compatibility: Prisma.JsonValue;
    }>
  >`
    SELECT d.product_id,l.revision_id,l.units,l.acceptance_v1 receipt,l.agreement_en_v1,r.terms,v.id,v.compatibility,i.unit_price,i.license_quote_digest digest FROM license_lines l
      JOIN order_items i ON i.id=l.order_item_id AND i.tenant_id=l.tenant_id
      LEFT JOIN product_versions v ON v.tenant_id=l.tenant_id AND v.id=l.purchased_version_id
      JOIN license_plan_revisions r ON r.id=l.revision_id AND r.tenant_id=l.tenant_id
      JOIN digital_products d ON d.id=l.digital_product_id AND d.tenant_id=l.tenant_id
    WHERE l.tenant_id=${order.tenant_id} AND l.order_id=${order.id} AND l.customer_id=${order.customer_id}`;
  if (
    rows.some((r) => r.digest) &&
    request &&
    (order.currency !== (request.currency || 'NGN') ||
      request.vendorId !== order.vendor_id ||
      request.paymentMethod !== order.payment_method)
  )
    throw conflict();
  if (
    rows.length !== accepted.length ||
    rows.some(
      (row) =>
        !accepted.some(
          (i) =>
            i.productId === row.product_id &&
            i.quantity === row.units &&
            i.acceptedAgreementDigest === (row.agreement_en_v1 ? archivedAgreement(row.agreement_en_v1).sha256 : undefined) &&
            (row.receipt ? i.licenseAcceptance === 'PERSONAL_V1' : i.licenseAcceptance === undefined) &&
            (!row.digest || !request || (i.unitPrice !== undefined && row.unit_price.eq(i.unitPrice))) &&
            i.licenseRevisionId === row.revision_id &&
            i.acceptedTermsDigest === (row.digest ?? checkoutDigest(row.terms, row)),
        ),
    )
  )
    throw conflict();
}

/** Called in createOrder, after pricing. No changes to the legacy pricing engine. */
export async function bindLicenseLines(
  tx: Tx,
  order: Order & { items: OrderItem[] },
  items: (Selection & { quantity: number })[],
) {
  const managed = await tx.digitalProduct.findMany({
    where: { product_id: { in: order.items.map((i) => i.product_id) }, managed_licensing: true },
    select: { id: true, product_id: true, tenant_id: true },
  });
  const changed = () => createError(409, 'REQUOTE_REQUIRED', 'Review the current license terms before checkout');
  if (
    items.some(
      (i) =>
        (i.licenseRevisionId || i.acceptedTermsDigest || i.acceptedAgreementDigest || i.licenseAcceptance) &&
        !managed.some((p) => p.product_id === i.productId),
    )
  )
    throw changed();
  if (!managed.length) return;
  const tenant_id = order.tenant_id;
  if (
    !tenant_id ||
    order.gift_card_id ||
    order.auction_id ||
    order.is_demo ||
    order.total_amount.lte(0) ||
    !['WALLET', 'PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL'].includes(order.payment_method)
  ) {
    throw createError(409, 'UNSUPPORTED_LICENSE_ORDER', 'This checkout cannot fulfill a paid license');
  }
  if (managed.some((dp) => !salesAllowed(tenant_id, dp.product_id, order.payment_method))) {
    throw createError(409, 'LICENSE_SALES_PAUSED', 'License checkout is unavailable for this payment method');
  }
  keyMaterial(); // Do not initiate a charge if issuance is unavailable.
  const [{ accepted_at }] = await tx.$queryRaw<
    { accepted_at: Date }[]
  >`SELECT clock_timestamp()::timestamptz(3) accepted_at`;
  let units = 0;
  for (const dp of managed) {
    const selected = items.filter((i) => i.productId === dp.product_id);
    const lines = order.items.filter((i) => i.product_id === dp.product_id);
    if (dp.tenant_id !== tenant_id || !selected.length || selected.length !== lines.length) throw changed();
    if (!(await policyScopeReady(tx, tenant_id, dp.id, dp.product_id))) throw changed();
    if (selected.some((i) => i.licenseAcceptance !== 'PERSONAL_V1')) throw changed();
    const record = async (line: OrderItem, plan: LicensePlanRevision, release: Awaited<ReturnType<typeof stableRelease>>,
      quote: string, choice: Selection) => {
      const agreement = checkoutAgreement(plan, dp.product_id, release);
      if (agreement?.sha256 !== choice.acceptedAgreementDigest) throw changed();
      const data = {
        tenant_id,
        order_id: order.id,
        order_item_id: line.id,
        digital_product_id: dp.id,
        seller_id: order.vendor_id,
        customer_id: order.customer_id,
        revision_id: plan.id,
        units: line.quantity,
        agreement_en_v1: agreement?.text ?? null,
        purchased_version_id: release?.id ?? null,
        accepted_at,
      };
      await tx.licenseLine.create({ data: withTenantId({ ...data, acceptance_v1: personalReceipt(data, quote) }) });
    };
    if (packagesEnabled(tenant_id, dp.product_id)) {
      const used = new Set<number>();
      const stable = await stableRelease(tx, tenant_id, dp.id, order.vendor_id);
      for (const line of lines) {
        const revision_id = line.license_revision_id;
        if (!revision_id || used.has(revision_id) || order.payment_method !== 'WALLET') throw changed();
        used.add(revision_id);
        const choice = selected.find((i) => i.licenseRevisionId === revision_id);
        const plan = await tx.licensePlanRevision.findFirst({
          where: {
            id: revision_id,
            tenant_id,
            digital_product_id: dp.id,
            seller_id: order.vendor_id,
            retired_at: null,
            published_at: { lte: new Date() },
          },
        });
        units += line.quantity;
        if (
          units > 50 ||
          !plan ||
          !policyAvailable(plan, dp.product_id) ||
          choice?.quantity !== line.quantity ||
          line.license_quote_digest !== choice.acceptedTermsDigest ||
          line.license_quote_digest !== packageDigest(dp.product_id, revision_id, plan.terms, stable)
        )
          throw changed();
        await record(line, plan, stable, line.license_quote_digest, choice);
      }
      continue;
    }
    if (selected.length !== 1 || !selected[0].licenseRevisionId || lines[0].license_revision_id) throw changed();
    const line = lines[0];
    if (selected[0].quantity !== line.quantity) throw changed();
    const plan = await tx.licensePlanRevision.findFirst({
      where: {
        id: selected[0].licenseRevisionId,
        tenant_id,
        digital_product_id: dp.id,
        seller_id: order.vendor_id,
        retired_at: null,
        published_at: { lte: new Date() },
      },
    });
    const baseVersion = await stableRelease(tx, tenant_id, dp.id, order.vendor_id);
    if (!plan || !policyAvailable(plan, dp.product_id) || checkoutDigest(plan.terms, baseVersion) !== selected[0].acceptedTermsDigest) throw changed();
    const parsed = termsSchema.safeParse(plan.terms);
    units += line.quantity;
    if (
      !parsed.success ||
      parsed.data.price.currency !== order.currency ||
      !line.unit_price.eq(parsed.data.price.amount) ||
      line.unit_price.lte(0) ||
      units > 50
    )
      throw changed();
    // Preserve the base release even if the seller publishes before payment.
    await record(line, plan, baseVersion, checkoutDigest(plan.terms, baseVersion), selected[0]);
  }
  await tx.order.update({ where: { id: order.id }, data: { managed_units: units } });
  order.managed_units = units;
}

type Evidence = { kind: 'wallet' | 'gateway'; id: number };
export async function paid(tx: Tx, order: Order, proof: Evidence) {
  const tenant_id = order.tenant_id;
  if (proof.kind === 'wallet') {
    return (
      order.payment_method === 'WALLET' &&
      (await tx.walletLedger.findFirst({
        where: {
          id: proof.id,
          tenant_id,
          amount: order.total_amount,
          related_entity: 'order',
          related_entity_id: order.id,
          category: 'PURCHASE',
          type: 'DEBIT',
          status: 'COMPLETED',
          reversed_by: null,
          wallet: { tenant_id, user_id: order.customer_id, currency: order.currency },
        },
        select: { id: true },
      }))
    );
  }
  const payment = await tx.paymentTransaction.findFirst({
    where: {
      id: proof.id,
      tenant_id,
      order_id: order.id,
      user_id: order.customer_id,
      status: 'SUCCESS',
      amount: order.total_amount,
      currency: order.currency,
    },
  });
  return (
    payment &&
    payment.gateway === order.payment_method &&
    payment.gateway_reference === order.payment_reference &&
    !!(payment.metadata as Record<string, unknown> | null)?.verified_at
  );
}

/** Settlement-only writer: caller owns the transaction. Never best-effort. */
export async function issuePaidLicenses(tx: Tx, orderId: number, proof: Evidence) {
  await tx.$queryRaw`SELECT id FROM orders WHERE id=${orderId} FOR UPDATE`;
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
  const tenant_id = order.tenant_id;
  if (
    !tenant_id ||
    !order.managed_units ||
    order.status !== 'PAID' ||
    !order.paid_at ||
    order.is_demo ||
    order.gift_card_id ||
    order.total_amount.lte(0) ||
    !(await paid(tx, order, proof))
  ) {
    throw createError(409, 'LICENSE_PAYMENT_REQUIRED', 'No matching confirmed purchase');
  }
  const lines = await tx.licenseLine.findMany({ where: { tenant_id, order_id: order.id } });
  if (lines.reduce((n, l) => n + l.units, 0) !== order.managed_units)
    throw createError(409, 'LICENSE_SCOPE', 'Incomplete license contract');
  const material = keyMaterial();
  for (const line of lines) {
    if (line.customer_id !== order.customer_id || line.seller_id !== order.vendor_id)
      throw createError(409, 'LICENSE_SCOPE', 'Purchase changed');
    const plan = await tx.licensePlanRevision.findUniqueOrThrow({ where: { tenant_id, id: line.revision_id } });
    const terms = termsSchema.parse(plan.terms);
    const existing = await tx.licenseKey.count({ where: { tenant_id, base_line_id: line.id } });
    if (existing === line.units) continue;
    if (existing) throw createError(409, 'LICENSE_INCOMPLETE', 'Reconciliation required');
    const licenses = await tx.licenseKey.createManyAndReturn({
      data: Array.from({ length: line.units }, (_, i) => ({
        tenant_id,
        base_line_id: line.id,
        unit_ordinal: i + 1,
        seller_id: line.seller_id,
        digital_product_id: line.digital_product_id,
        assigned_to_user_id: line.customer_id,
        status: 'ASSIGNED' as const,
        purchased_at: order.paid_at,
        activation_cap: terms.activation.limit,
        ...sealKey(tenant_id, material),
      })),
      select: { id: true },
    });
    const rights = [
      { kind: 'USE', ...rightWindow(order.paid_at, terms.use) },
      { kind: 'SUPPORT', ...rightWindow(order.paid_at, terms.support) },
      { kind: 'UPDATE', ...rightWindow(order.paid_at, terms.updates) },
    ];
    await tx.licenseRight.createMany({
      data: licenses.flatMap(({ id }) => rights.map((r) => ({ ...r, tenant_id, license_id: id }))),
    });
    await tx.licenseChange.createMany({
      data: licenses.map(({ id }) => ({
        tenant_id,
        license_id: id,
        sequence: 1,
        kind: 'ISSUE',
        source_fact_id: `${proof.kind}:${proof.id}`,
        ...(proof.kind === 'wallet' ? { wallet_ledger_id: proof.id } : { payment_transaction_id: proof.id }),
      })),
    });
  }
}
