import { packagesEnabled, salesAllowed } from '../config/licenseRollout.js';
import { createCipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Prisma, type Order, type OrderItem } from '@prisma/client';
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
export const baseTerms = z.object({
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
  responsePolicy: z.string().trim().min(1).max(1000).optional(),
  terms: z.string().min(1),
  refundPolicy: z.string().min(1),
});
export const termsSchema = baseTerms.refine(
  (t) =>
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
  const value = `WIND-${symbols.match(/.{4}/g)!.join('-')}`;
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
export function termsDigest(terms: Prisma.JsonValue): string {
  const canonical = JSON.stringify(terms, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
  return createHash('sha256').update(canonical).digest('hex');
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

type Selection = { productId: number; licenseRevisionId?: number; acceptedTermsDigest?: string };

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
  if (rows.length > 10 || price.lte(0) || currency !== 'NGN') return [];
  const offers = rows.flatMap((row) => {
    const parsed = planInput.safeParse(row.terms);
    if (!parsed.success || parsed.data.price.currency !== currency || price.gt(parsed.data.price.amount)) return [];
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
  const accepted = items.filter((i) => i.licenseRevisionId || i.acceptedTermsDigest);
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
      terms: Prisma.JsonValue;
      units: number;
      id: string;
      compatibility: Prisma.JsonValue;
    }>
  >`
    SELECT d.product_id,l.revision_id,l.units,r.terms,v.id,v.compatibility,i.unit_price,i.license_quote_digest digest FROM license_lines l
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
  items: (Selection & { quantity?: number })[],
) {
  const managed = await tx.digitalProduct.findMany({
    where: { product_id: { in: order.items.map((i) => i.product_id) }, managed_licensing: true },
    select: { id: true, product_id: true, tenant_id: true },
  });
  const changed = () => createError(409, 'REQUOTE_REQUIRED', 'Review the current license terms before checkout');
  if (
    items.some(
      (i) => (i.licenseRevisionId || i.acceptedTermsDigest) && !managed.some((p) => p.product_id === i.productId),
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
  let units = 0;
  for (const dp of managed) {
    const selected = items.filter((i) => i.productId === dp.product_id);
    const lines = order.items.filter((i) => i.product_id === dp.product_id);
    if (dp.tenant_id !== tenant_id || !selected.length || selected.length !== lines.length) throw changed();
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
          choice?.quantity !== line.quantity ||
          line.license_quote_digest !== choice.acceptedTermsDigest ||
          line.license_quote_digest !== packageDigest(dp.product_id, revision_id, plan.terms, stable)
        )
          throw changed();
        await tx.licenseLine.create({
          data: {
            tenant_id,
            order_id: order.id,
            order_item_id: line.id,
            digital_product_id: dp.id,
            seller_id: order.vendor_id,
            customer_id: order.customer_id,
            revision_id,
            units: line.quantity,
            purchased_version_id: stable?.id,
          },
        });
      }
      continue;
    }
    if (selected.length !== 1 || !selected[0].licenseRevisionId || lines[0].license_revision_id) throw changed();
    const line = lines[0];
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
    if (!plan || checkoutDigest(plan.terms, baseVersion) !== selected[0].acceptedTermsDigest) throw changed();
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
    await tx.licenseLine.create({
      data: {
        purchased_version_id: baseVersion?.id,
        tenant_id,
        order_id: order.id,
        order_item_id: line.id,
        digital_product_id: dp.id,
        seller_id: order.vendor_id,
        customer_id: order.customer_id,
        revision_id: plan.id,
        units: line.quantity,
      },
    });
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
