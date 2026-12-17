import { randomUUID } from 'node:crypto';
import { withTenantId } from '../config/database.js';
import sharp from 'sharp';
import { z } from 'zod';
import type { LicenseBrandRevision, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
import { audit, receipt, type Principal } from './licenseActivation.service.js';

type Tx = Prisma.TransactionClient;
const id = z.number().int().positive().max(2147483647);
const rule = z.strictObject({
  tenant: id,
  seller: id,
  product: id,
  host: z
    .string()
    .max(253)
    .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/),
});
function grants() {
  if (!['test', 'development'].includes(process.env.NODE_ENV ?? '')) return [];
  try {
    const rows = z
      .array(rule)
      .max(100)
      .parse(JSON.parse(process.env.LICENSE_ENTERPRISE_BRANDS_V1 || '[]'));
    return new Set(rows.map((r) => `${r.tenant}:${r.product}`)).size === rows.length ? rows : [];
  } catch {
    return [];
  }
}
export const brandGrant = (tenant: number, seller: number, product: number) =>
  grants().find((g) => g.tenant === tenant && g.seller === seller && g.product === product);
export const hasBrands = (tenant: number) => grants().some((g) => g.tenant === tenant);
const missing = () => createError(404, 'BRAND_NOT_FOUND', 'Approved enterprise product not found');
const changed = () => createError(409, 'BRAND_CHANGED', 'Refresh and check the current branding revision.');
const invalid = () =>
  createError(422, 'BRAND_INVALID', 'Use an approved HTTPS destination and a valid single PNG logo.');
// Both header text and links are fixed white on the selected color.
export function contrast(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.05 + 0.2126 * r + 0.7152 * g + 0.0722 * b);
}
const label = z
  .string()
  .min(2)
  .max(48)
  .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} &'-]*$/u)
  .refine((v) => !/windels|wmpc/i.test(v));
const link = z
  .string()
  .max(256)
  .regex(/^https:\/\/[a-z0-9.-]+\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*$/);
const text = z.strictObject({ locale: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/), docs: label, help: label });
export const content = z.strictObject({
  name: label,
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .refine((v) => contrast(v) >= 4.5, 'Choose a darker color for white text (4.5:1 minimum)'),
  logo: z
    .string()
    .max(87384)
    .regex(/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/)
    .optional(),
  docsUrl: link,
  helpUrl: link,
  labels: z
    .array(text)
    .min(1)
    .max(6)
    .refine(
      (rows) => rows.some((r) => r.locale === 'en') && new Set(rows.map((r) => r.locale)).size === rows.length,
      'Provide unique locales including en',
    ),
});
export const input = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('SUBMIT'), content }),
  z.strictObject({
    action: z.enum(['PUBLISH', 'ROLLBACK', 'RESET']),
    id,
    version: id,
    liveId: id.nullable(),
    liveVersion: id.nullable(),
  }),
]);
export const decision = z.strictObject({
  action: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().min(3).max(500),
});
function matches(value: z.infer<typeof content>, host: string) {
  return [value.docsUrl, value.helpUrl].every((url) => url.startsWith(`https://${host}/`));
}
async function normalize(value: z.infer<typeof content>, host: string) {
  if (!matches(value, host)) throw invalid();
  if (!value.logo) return value;
  const bytes = Buffer.from(value.logo, 'base64');
  if (bytes.length > 65536 || bytes.includes(Buffer.from('acTL')) || bytes.toString('base64') !== value.logo)
    throw invalid();
  try {
    const image = sharp(bytes, { limitInputPixels: 512 * 512, failOn: 'warning' });
    const meta = await image.metadata();
    if (meta.format !== 'png' || (meta.pages ?? 1) !== 1 || meta.width > 512 || meta.height > 512) throw invalid();
    const logo = (
      await image
        .resize(96, 96, { fit: 'contain', background: '#ffffff' })
        .flatten({ background: '#ffffff' })
        .png()
        .toBuffer()
    ).toString('base64');
    return { ...value, logo };
  } catch {
    throw invalid();
  }
}
function visible(row: LicenseBrandRevision, host: string) {
  const parsed = content.safeParse(row.content);
  return parsed.success && matches(parsed.data, host) ? parsed.data : null;
}
const dto = (r: LicenseBrandRevision, host: string) => ({
  id: r.id,
  version: r.version,
  revision: r.revision,
  state: r.state,
  productId: r.product_id,
  sellerId: r.seller_id,
  content: visible(r, host),
});
const scope = (tenant_id: number, seller_id: number, product_id: number) => ({ tenant_id, seller_id, product_id });
// Resolve approval on every read, without a process-global or public catalog cache.
export async function published(tx: Tx, tenant: number, seller: number, product: number) {
  const grant = brandGrant(tenant, seller, product);
  if (!grant) return null;
  const row = await tx.licenseBrandRevision.findFirst({ where: { ...scope(tenant, seller, product), state: 'LIVE' } });
  if (
    !row ||
    !row.reviewer_id ||
    !(await tx.digitalProduct.findFirst({
      where: {
        tenant_id: tenant,
        product_id: product,
        managed_licensing: true,
        product: { tenant_id: tenant, vendor_id: seller, status: 'ACTIVE', is_demo: false, product_type: 'DIGITAL' },
      },
      select: { id: true },
    }))
  )
    return null;
  return visible(row, grant.host);
}
async function productScope(tx: Tx, tenant: number, seller: number, product: number) {
  const grant = brandGrant(tenant, seller, product);
  if (!grant) throw missing();
  const [row] = await tx.$queryRaw<
    { id: number }[]
  >`SELECT d.id FROM digital_products d JOIN products p ON p.tenant_id=d.tenant_id AND p.id=d.product_id
 WHERE d.tenant_id=${tenant} AND d.managed_licensing AND p.id=${product} AND p.vendor_id=${seller} AND p.product_type='DIGITAL' AND NOT p.is_demo FOR UPDATE OF d,p`;
  if (!row) throw missing();
  return { where: scope(tenant, seller, product), host: grant.host };
}
const windowSize = 8;
export async function history(tx: Tx, p: Principal, product: number, before?: number) {
  if (p.scope !== 'VENDOR') throw missing();
  const { where, host } = await productScope(tx, p.tenant, p.actor, product);
  const rows = await tx.licenseBrandRevision.findMany({
    where: { ...where, id: { lt: before } },
    orderBy: { id: 'desc' },
    take: windowSize + 1,
  });
  const live = await tx.licenseBrandRevision.findFirst({ where: { ...where, state: 'LIVE' } });
  return {
    host,
    live: live ? dto(live, host) : null,
    items: rows.slice(0, windowSize).map((r) => dto(r, host)),
    nextBefore: rows.length > windowSize ? rows[windowSize - 1].id : null,
  };
}
export async function manage(tx: Tx, p: Principal, product: number, body: z.infer<typeof input>, token: string) {
  if (p.scope !== 'VENDOR') throw missing();
  const { where, host } = await productScope(tx, p.tenant, p.actor, product);
  const key = randomUUID();
  const replay = await receipt(tx, p, 'BRAND_MANAGE', token, JSON.stringify([product, body]), key);
  if (replay) return { receipt: replay };
  let target: number;
  if (body.action === 'SUBMIT') {
    const normalized = await normalize(body.content, host);
    const head = await tx.licenseBrandRevision.findFirst({
      where,
      orderBy: { revision: 'desc' },
      select: { revision: true },
    });
    const saved = await tx.licenseBrandRevision.create({
      data: withTenantId({ ...where, revision: (head?.revision ?? 0) + 1, content: normalized }),
    });
    target = saved.id;
  } else {
    const row = await tx.licenseBrandRevision.findFirst({ where: { ...where, id: body.id, version: body.version } });
    const live = await tx.licenseBrandRevision.findFirst({ where: { ...where, state: 'LIVE' } });
    const expected = { PUBLISH: 'APPROVED', ROLLBACK: 'ARCHIVED', RESET: 'LIVE' }[body.action];
    if (
      !row ||
      row.state !== expected ||
      (live?.id ?? null) !== body.liveId ||
      (live?.version ?? null) !== body.liveVersion
    )
      throw changed();
    if (body.action !== 'RESET' && !visible(row, host)) throw changed();
    if (live)
      await tx.licenseBrandRevision.update({
        where: { id: live.id, ...where },
        data: { state: 'ARCHIVED', version: { increment: 1 } },
      });
    if (body.action !== 'RESET')
      await tx.licenseBrandRevision.update({
        where: { id: row.id, ...where },
        data: { state: 'LIVE', version: { increment: 1 } },
      });
    target = row.id;
  }
  await audit(tx, p, `BRAND_${body.action}`, undefined, { product, target, receipt: key });
  return { receipt: key };
}
export async function queue(tx: Tx, p: Principal, reason: string, before?: number) {
  if (p.scope !== 'ADMIN' || !hasBrands(p.tenant)) throw missing();
  const allowed = grants().filter((g) => g.tenant === p.tenant && g.seller !== p.actor);
  const rows = await tx.licenseBrandRevision.findMany({
    where: {
      tenant_id: p.tenant,
      state: 'PENDING',
      id: { lt: before },
      OR: allowed.map((g) => ({ seller_id: g.seller, product_id: g.product })),
    },
    orderBy: { id: 'desc' },
    take: windowSize + 1,
  });
  await audit(tx, p, 'BRAND_QUEUE', undefined, { reason });
  return {
    items: rows.slice(0, windowSize).map((r) => dto(r, brandGrant(p.tenant, r.seller_id, r.product_id)!.host)),
    nextBefore: rows.length > windowSize ? rows[windowSize - 1].id : null,
  };
}
export async function review(
  tx: Tx,
  p: Principal,
  target: number,
  body: z.infer<typeof decision> & { version: number },
  token: string,
) {
  if (p.scope !== 'ADMIN') throw missing();
  const row = await tx.licenseBrandRevision.findFirst({ where: { id: target, tenant_id: p.tenant } });
  if (!row || row.seller_id === p.actor) throw missing();
  const { where, host } = await productScope(tx, p.tenant, row.seller_id, row.product_id);
  const key = randomUUID();
  const replay = await receipt(tx, p, 'BRAND_REVIEW', token, JSON.stringify([target, body]), key);
  if (replay) return { receipt: replay };
  if (body.action === 'APPROVE' && !visible(row, host)) throw changed();
  const result = await tx.licenseBrandRevision.updateMany({
    where: { ...where, id: target, state: 'PENDING', version: body.version },
    data: {
      state: body.action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      reviewer_id: p.actor,
      version: { increment: 1 },
    },
  });
  if (!result.count) throw changed();
  await audit(tx, p, `BRAND_${body.action}`, undefined, { target, reason: body.reason, receipt: key });
  return { receipt: key };
}
