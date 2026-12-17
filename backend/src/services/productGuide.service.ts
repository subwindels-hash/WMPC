import {published as publishedBrand} from './licenseBrand.service.js';
import { withTenantId } from '../config/database.js';
import { randomUUID } from 'node:crypto';
import { Prisma, type ProductGuideRevision } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { audit, licenseState, receipt, type Principal } from './licenseActivation.service.js';
import { ownedProduct } from './licensePlan.service.js';
import { stableRelease } from './licensing.service.js';
import { compareVersion, purchasedNumber } from './productVersion.service.js';

type Tx = Prisma.TransactionClient;
const missing = () => createError(404, 'GUIDE_NOT_FOUND', 'Documentation or product not found');
const stale = () => createError(409, 'GUIDE_CHANGED', 'Refresh the documentation and review the latest revision');
const id = z.number().int().positive().max(2147483647);
const version = z.string().regex(/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/);
const language = z
  .string()
  .trim()
  .min(2)
  .max(35)
  .transform((value, ctx) => {
    try {
      const tag = Intl.getCanonicalLocales(value)[0];
      if (tag.length > 35) throw new RangeError();
      return tag;
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Use a language tag such as en or fr-CA' });
      return z.NEVER;
    }
  });
// External tutorials are explicit links only. No HTML, iframes, redirects or arbitrary hosts.
const video = z
  .string()
  .trim()
  .regex(
    /^https:\/\/(?:(?:www\.)?youtube\.com\/watch\?v=[\w-]{11}|youtu\.be\/[\w-]{11}|vimeo\.com\/[1-9]\d{0,11})$/,
    'Use a direct HTTPS YouTube or Vimeo link',
  );
export const guideInput = z
  .discriminatedUnion('action', [
    z.strictObject({
      action: z.literal('DRAFT'),
      previousId: id.optional(),
      locale: language,
      audience: z.enum(['PUBLIC', 'BUYER']),
      fromVersion: version.optional(),
      beforeVersion: version.optional(),
      content: z.strictObject({
        kind: z.enum(['INSTALLATION', 'CONFIGURATION', 'VIDEO', 'API', 'TROUBLESHOOTING']),
        title: z.string().trim().min(1).max(140),
        body: z.string().trim().min(1).max(16000),
        videoUrl: video.optional(),
        captionsConfirmed: z.literal(true).optional(),
      }),
    }),
    z.strictObject({ action: z.enum(['PUBLISH', 'RETIRE']), id }),
  ])
  .superRefine((v, ctx) => {
    if (v.action !== 'DRAFT') return;
    if (v.beforeVersion && compareVersion(v.fromVersion ?? '0.0.0', v.beforeVersion) >= 0)
      ctx.addIssue({ code: 'custom', path: ['beforeVersion'], message: 'Use a higher exclusive upper bound' });
    const c = v.content;
    if (c.kind === 'VIDEO' ? !c.videoUrl || !c.captionsConfirmed : c.videoUrl || c.captionsConfirmed)
      ctx.addIssue({
        code: 'custom',
        message: 'Only video tutorials require a link, transcript and caption confirmation',
      });
  });
export const pageQuery = z.strictObject({
  before: z
    .string()
    .regex(/^[1-9]\d{0,9}$/)
    .transform(Number)
    .pipe(id)
    .optional(),
});
export const buyerQuery = pageQuery.extend({
  licenseId: z.string().uuid().optional(),
  edition: z.enum(['purchase', 'latest', 'original']).default('purchase'),
});
function dto(row: ProductGuideRevision) {
  return {
    id: row.id,
    revision: row.revision,
    locale: row.locale,
    audience: row.audience,
    fromVersion: row.from_version,
    beforeVersion: row.before_version,
    content: row.content,
    publishedAt: row.published_at,
    state: row.retired_at ? 'RETIRED' : row.published_at ? 'PUBLISHED' : 'DRAFT',
  };
}
function page(rows: ProductGuideRevision[]) {
  return { items: rows.slice(0, 10).map(dto), nextBefore: rows.length > 10 ? rows[9].id : null };
}
export async function sellerList(tx: Tx, p: Principal, productId: number, before?: number) {
  const digital_product_id = await ownedProduct(tx, p, productId);
  const scope = { tenant_id: p.tenant, digital_product_id, seller_id: p.actor };
  const rows = await tx.productGuideRevision.findMany({
    where: { ...scope, id: { lt: before } },
    orderBy: { id: 'desc' },
    take: 11,
  });
  const heads = await tx.productGuideRevision.groupBy({
    by: ['guide_id'],
    where: { ...scope, guide_id: { in: rows.map((r) => r.guide_id) } },
    _max: { revision: true },
  });
  const result = page(rows);
  return {
    ...result,
    items: result.items.map((item, i) => ({
      ...item,
      canRevise: heads.some((h) => h.guide_id === rows[i].guide_id && h._max.revision === item.revision),
    })),
  };
}
export async function writeGuide(
  tx: Tx,
  p: Principal,
  productId: number,
  input: z.infer<typeof guideInput>,
  token: string,
) {
  const digital_product_id = await ownedProduct(tx, p, productId);
  const scope = { tenant_id: p.tenant, digital_product_id, seller_id: p.actor };
  // Serialize authors on the same product, including competing draft replacements.
  await tx.$queryRaw`SELECT id FROM digital_products WHERE tenant_id=${p.tenant} AND id=${digital_product_id} FOR UPDATE`;
  if ((await ownedProduct(tx, p, productId)) !== digital_product_id) throw missing();
  const prior = await receipt(tx, p, 'GUIDE_WRITE', token, JSON.stringify([productId, input]), randomUUID());
  if (prior) return { saved: true };
  const target = input.action === 'DRAFT' ? input.previousId : input.id;
  const row = target ? await tx.productGuideRevision.findFirst({ where: { ...scope, id: target } }) : null;
  if (target && !row) throw missing();
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  let revisionId = target;
  if (input.action === 'DRAFT') {
    if (row) {
      const head = await tx.productGuideRevision.findFirstOrThrow({
        where: { ...scope, guide_id: row.guide_id },
        orderBy: { revision: 'desc' },
      });
      if (head.id !== row.id) throw stale();
      if (!row.published_at && !row.retired_at)
        await tx.productGuideRevision.update({ where: { id: row.id }, data: { retired_at: now } });
    }
    const draft = await tx.productGuideRevision.create({
      data: withTenantId({
        ...scope,
        guide_id: row?.guide_id ?? randomUUID(),
        revision: (row?.revision ?? 0) + 1,
        locale: input.locale,
        audience: input.audience,
        content: input.content,
        from_version: input.fromVersion,
        before_version: input.beforeVersion,
      }),
    });
    revisionId = draft.id;
  } else {
    if (!row || row.retired_at) throw stale();
    if (input.action === 'PUBLISH') {
      if (row.published_at) throw stale();
      await tx.productGuideRevision.updateMany({
        where: { ...scope, guide_id: row.guide_id, published_at: { not: null }, retired_at: null },
        data: { retired_at: now },
      });
      await tx.productGuideRevision.update({ where: { id: row.id }, data: { published_at: now } });
    } else await tx.productGuideRevision.update({ where: { id: row.id }, data: { retired_at: now } });
  }
  await audit(tx, p, `GUIDE_${input.action}`, undefined, { productId, revisionId: revisionId! });
  return { saved: true };
}

// No client-provided version numbers or access dates. Apply visibility and
// numeric [from,before) bounds before pagination, not in the browser.
async function read(
  tx: Tx,
  tenant: number,
  dp: number,
  seller: number,
  number: string | null,
  before?: number,
  buyer = false,
  at?: Date,
) {
  const v = number?.split('.');
  const normalized = v && v.length <= 3 ? [...v, ...Array(3 - v.length).fill('0')].join('.') : null;
  const target = version.safeParse(normalized).success ? normalized : null;
  const rows = await tx.$queryRaw<ProductGuideRevision[]>`
    SELECT * FROM product_guide_revisions WHERE tenant_id=${tenant} AND digital_product_id=${dp} AND seller_id=${seller}
      ${buyer ? Prisma.empty : Prisma.sql`AND audience='PUBLIC'`}
      ${before ? Prisma.sql`AND id<${before}` : Prisma.empty}
      ${at ? Prisma.sql`AND published_at<=${at} AND (retired_at IS NULL OR retired_at>${at})` : Prisma.sql`AND published_at<=now() AND retired_at IS NULL`}
      AND (from_version IS NULL OR string_to_array(from_version,'.')::int[]<=string_to_array(${target}::text,'.')::int[])
      AND (before_version IS NULL OR string_to_array(before_version,'.')::int[]>string_to_array(${target}::text,'.')::int[])
    ORDER BY id DESC LIMIT 11`;
  return { ...page(rows), version: target };
}
export async function publicGuides(tx: Tx, tenant: number, productId: number, before?: number) {
  if (!(await tx.tenant.findFirst({ where: { id: tenant, status: 'ACTIVE' } }))) throw missing();
  const dp = await tx.digitalProduct.findFirst({
    where: {
      tenant_id: tenant,
      product_id: productId,
      product: { tenant_id: tenant, status: 'ACTIVE', product_type: 'DIGITAL' },
    },
    select: { id: true, managed_licensing: true, version: true, product: { select: { vendor_id: true } } },
  });
  if (!dp) throw missing();
  const seller = dp.product.vendor_id;
  const current = dp.managed_licensing
    ? ((await stableRelease(tx, tenant, dp.id, seller))?.version ?? null)
    : dp.version;
  return read(tx, tenant, dp.id, seller, current, before);
}
export async function buyerGuides(tx: Tx, p: Principal, productId: number, input: z.infer<typeof buyerQuery>) {
  if (p.scope !== 'OWNER') throw missing();
  const { licenseId, edition, before } = input;
  if (licenseId) {
    const s = await licenseState(tx, p, { publicId: licenseId, productId });
    if (!s.standing) throw missing();
    const { digital_product_id: dp, seller_id: seller } = s.line;
    const base = await purchasedNumber(tx, s);
    const latest = s.decision.updates.allowed ? await stableRelease(tx, p.tenant, dp, seller) : null;
    const hasUpdate = !!latest && (!base || compareVersion(latest.version, base) > 0);
    if (edition === 'latest' && !hasUpdate) throw missing();
    return {
      ...(await read(
        tx,
        p.tenant,
        dp,
        seller,
        edition === 'latest' ? latest!.version : base,
        before,
        true,
        edition === 'original' ? s.key.purchased_at! : undefined,
      )),
      hasUpdate,
      brand: await publishedBrand(tx,p.tenant,seller,productId),
    };
  }
  // Legacy DigitalAccess is never sufficient for a managed product.
  const access = await tx.digitalAccess.findFirst({
    where: {
      tenant_id: p.tenant,
      user_id: p.actor,
      revoked: false,
      OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
      digital_product: {
        tenant_id: p.tenant,
        product_id: productId,
        managed_licensing: false,
        product: { tenant_id: p.tenant, product_type: 'DIGITAL' },
      },
    },
    select: {
      granted_by_order_id: true,
      created_at: true,
      digital_product: { select: { id: true, version: true, product: { select: { vendor_id: true } } } },
    },
  });
  if (!access || edition === 'latest') throw missing();
  const dp = access.digital_product;
  if (
    access.granted_by_order_id &&
    !(await tx.order.findFirst({
      where: {
        id: access.granted_by_order_id,
        tenant_id: p.tenant,
        customer_id: p.actor,
        vendor_id: dp.product.vendor_id,
        cancelled_at: null,
        status: { notIn: ['CANCELLED', 'REFUNDED', 'PENDING'] },
      },
      select: { id: true },
    }))
  )
    throw missing();
  // Legacy grants do not pin a release. Never guess a historical version.
  return read(
    tx,
    p.tenant,
    dp.id,
    dp.product.vendor_id,
    edition === 'original' ? null : dp.version,
    before,
    true,
    edition === 'original' ? access.created_at : undefined,
  );
}
