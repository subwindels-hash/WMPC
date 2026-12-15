import { compatibilityInput } from '../utils/licenseCompatibility.js';
import { scanStates, termsDigest } from './licensing.service.js';
export { scanStates };
import { ownedProduct } from './licensePlan.service.js';
import { createPrivateKey, createPublicKey, randomUUID, sign, verify } from 'node:crypto';
import type { Prisma, ProductVersion } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { audit, licenseState, receipt, type Principal } from './licenseActivation.service.js';

type Tx = Prisma.TransactionClient;
const missing = () => createError(404,'NOT_FOUND','Release or product not found');
const number = z.string().regex(/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/);
const channel = z.enum(['stable','beta']).default('stable');
export const versionInput = z.object({
  compatibility: compatibilityInput.optional(),
  version: number, channel, kind: z.enum(['FEATURE','BUGFIX','SECURITY']),
  changelog: z.string().trim().min(1).max(10000), minimumVersion: number.optional(),
  size: z.number().int().positive().max(16*1024*1024), sha256: z.string().regex(/^[a-f0-9]{64}$/),
  contentType: z.literal('application/octet-stream'),
}).strict().refine(i => !i.minimumVersion || compareVersion(i.version,i.minimumVersion) > 0);
export const updateCheck = z.object({ activationId: z.string().uuid(), productId: z.number().int().positive(), installedVersion: number, channel }).strict();
export const versionsQuery = z.object({ channel, before: z.coerce.number().int().positive().optional() }).strict();
export const publishInput = z.object({ releaseAt: z.string().datetime().optional() }).strict();

// Numeric releases only. Beta is a separate channel, not a lexical suffix.
export function compareVersion(a: string,b: string) {
  const aa = a.split('.').map(Number);
  const bb = b.split('.').map(Number);
  return aa[0]-bb[0] || aa[1]-bb[1] || aa[2]-bb[2];
}
function signature(manifest: string) {
  try {
    const key = createPrivateKey({ key: Buffer.from(process.env.LICENSE_MANIFEST_KEY_V1 ?? '', 'base64'), format: 'der', type: 'pkcs8' });
    if (key.asymmetricKeyType !== 'ed25519') throw new Error();
    return sign(null,Buffer.from(manifest),key).toString('base64');
  } catch { throw createError(503,'SIGNER_UNAVAILABLE','Release signing is unavailable'); }
}

export function signOfflineLease(payload: Record<string, unknown>) {
  const manifest = JSON.stringify(payload);
  return { manifest, signature: signature(manifest) };
}

export async function prepare(tx: Tx,p: Principal,productId: number,input: z.infer<typeof versionInput>,token: string) {
  const digital_product_id = await ownedProduct(tx,p,productId);
  const id = randomUUID();
  const prior = await receipt(tx,p,'PREPARE_VERSION',token,JSON.stringify([productId,input]),id);
  if (!prior) {
    const created = await tx.productVersion.createMany({ skipDuplicates: true, data: [{
      id, tenant_id: p.tenant, digital_product_id, seller_id: p.actor, version: input.version,
      channel: input.channel, kind: input.kind, minimum_version: input.minimumVersion,
      compatibility:input.compatibility, changelog: input.changelog, size: input.size, sha256: input.sha256,
    }] });
    if (!created.count) throw createError(409,'DUPLICATE_VERSION','Version number already registered');
    await audit(tx,p,'RELEASE_DRAFT',undefined,{ id, productId, version: input.version });
  }
  return { versionId: prior ?? id, uploadPath: `/api/v1/licensing/vendor/versions/${prior ?? id}/package` };
}

export async function ownedVersion(tx: Tx,p: Principal,id: string) {
  if (p.scope !== 'VENDOR') throw missing();
  const row = await tx.productVersion.findFirst({ where: { id, tenant_id: p.tenant, seller_id: p.actor } });
  if (!row) throw missing();
  const dp = await tx.digitalProduct.findFirst({ where: { id: row.digital_product_id, tenant_id: p.tenant,
    product: { vendor_id: p.actor, tenant_id: p.tenant } }, select: { product_id: true } });
  if (!dp) throw missing();
  return { row, productId: dp.product_id };
}

export async function markUploaded(tx: Tx, p: Principal, id: string, scan: string) {
  const { row } = await ownedVersion(tx,p,id);
  if (row.published_at) throw createError(409,'RELEASE_IMMUTABLE','Version already published');
  const result = await tx.productVersion.updateMany({ where: { id, tenant_id: p.tenant, published_at: null }, data: { scan_state: scan } });
  if (!result.count) throw createError(409,'RELEASE_IMMUTABLE','Version already published');
  await audit(tx,p,'RELEASE_UPLOADED',undefined,{ id, scan });
  return { versionId: id, scan };
}

export async function publish(tx: Tx,p: Principal,id: string,input: z.infer<typeof publishInput>,token: string) {
  const { row: ref } = await ownedVersion(tx,p,id);
  // Serialize the next sequence across all releases of this product.
  await tx.$queryRaw`SELECT id FROM digital_products WHERE id=${ref.digital_product_id} AND tenant_id=${p.tenant} FOR UPDATE`;
  const { row, productId } = await ownedVersion(tx,p,id);
  const prior = await receipt(tx,p,'PUBLISH_VERSION',token,JSON.stringify([id,input]),id);
  if (prior) return summary(row);
  if (!scanStates().includes(row.scan_state)) throw createError(422,'SCAN_REQUIRED','Upload and scan the package before publishing');
  if (row.published_at) throw createError(409,'RELEASE_IMMUTABLE','Version already published');
  const latest = await tx.productVersion.findFirst({ where: { tenant_id: p.tenant, digital_product_id: row.digital_product_id,
    channel: row.channel, sequence: { not: null } }, orderBy: { sequence: 'desc' } });
  const sequence = (latest?.sequence ?? 0) + 1;
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  const published_at = new Date(Math.max(+now, input.releaseAt ? Date.parse(input.releaseAt) : 0));
  if (latest && (compareVersion(row.version,latest.version) <= 0 || published_at < latest.published_at!)) {
    throw createError(409,'RELEASE_ORDER','Publish a higher version in chronological order');
  }
  const manifest = releaseManifest({...row,sequence,published_at},productId);
  const result = await tx.productVersion.update({ where: { id }, data: { sequence, published_at, manifest, signature: signature(manifest) } });
  await audit(tx,p,'RELEASE_PUBLISHED',undefined,{ id, productId, sequence, version: row.version });
  return summary(result);
}
export async function withdraw(tx: Tx,p: Principal,id: string,reason: string,token: string) {
  const { row,productId } = await ownedVersion(tx,p,id);
  const prior = await receipt(tx,p,'WITHDRAW_VERSION',token,JSON.stringify([id,reason]),id);
  if (!prior) {
    const changed = await tx.productVersion.updateMany({ where: { id, tenant_id: p.tenant, published_at: { not: null }, withdrawn_at: null },
      data: { withdrawn_at: new Date(), withdrawal_reason: reason } });
    if (!changed.count) throw createError(409,'RELEASE_INACTIVE','No published release to withdraw');
    await audit(tx,p,'RELEASE_WITHDRAWN',undefined,{ id: row.id, productId, reason });
  }
  return { versionId: id, withdrawn: true };
}

/** Re-enable an unchanged published artifact after the seller's review.
 * Restoring does not alter the signed manifest, release number or package;
 * scan cleanliness and signature verification are mandatory. */
export async function restore(tx: Tx,p: Principal,id: string,reason: string,token: string) {
  const { row,productId } = await ownedVersion(tx,p,id);
  const prior = await receipt(tx,p,'RESTORE_VERSION',token,JSON.stringify([id,reason]),id);
  if (!prior) {
    await tx.$queryRaw`SELECT id FROM product_versions WHERE tenant_id=${p.tenant} AND id=${id}::uuid FOR UPDATE`;
    const current = await tx.productVersion.findFirst({ where: { id, tenant_id: p.tenant, seller_id: p.actor,
      published_at: { not: null }, withdrawn_at: { not: null } } });
    if (!current || !scanStates().includes(current.scan_state)) throw createError(409,'RELEASE_NOT_RESTORABLE','Only a clean, withdrawn release can be restored');
    verifyRelease(current,productId);
    const changed = await tx.productVersion.updateMany({ where: { id, tenant_id: p.tenant, seller_id: p.actor,
      published_at: { not: null }, withdrawn_at: { not: null } }, data: { withdrawn_at: null, withdrawal_reason: null } });
    if (!changed.count) throw createError(409,'RELEASE_NOT_RESTORABLE','Release state changed; reload and retry');
    await audit(tx,p,'RELEASE_RESTORED',undefined,{ id: current.id, productId, reason, sha256: current.sha256 });
  }
  return { versionId: id, restored: true };
}

function summary(v: ProductVersion) {
  return { compatibility:v.compatibility, versionId: v.id, version: v.version, channel: v.channel, sequence: v.sequence, minimumVersion: v.minimum_version,
    kind: v.kind, changelog: v.changelog, releaseAt: v.published_at, withdrawn: !!v.withdrawn_at };
}
function published(state: Awaited<ReturnType<typeof licenseState>>,channel: string) {
  return { tenant_id: state.base.tenant_id, digital_product_id: state.line.digital_product_id, seller_id: state.line.seller_id,
    channel, published_at: { lte: state.decision.asOf }, scan_state: { in: scanStates() } };
}
export async function purchasedNumber(tx:Tx,state:Awaited<ReturnType<typeof licenseState>>){
  const {purchased_version_id:id,tenant_id,digital_product_id,seller_id}=state.line;
  if(!id)return null;
  const row=await tx.productVersion.findFirstOrThrow({where:{tenant_id,digital_product_id,seller_id,id},select:{version:true}});
  return row.version;
}
export async function versions(tx: Tx,p: Principal,id: string,input: z.infer<typeof versionsQuery>) {
  const state = await licenseState(tx,p,{ publicId: id });
  const where = published(state,input.channel);
  const rows = await tx.productVersion.findMany({ where: { ...where, sequence: { lt: input.before } }, orderBy: { sequence: 'desc' }, take: 26 });
  const latest = await tx.productVersion.findFirst({ where: { ...where, withdrawn_at: null }, orderBy: { sequence: 'desc' } });
  const installed = await tx.licenseActivation.findMany({ where: state.open, select: { id: true, installed_version: true }, take: 25 });
  return { purchasedVersionId: state.line.purchased_version_id, latest: latest && summary(latest), updates: state.decision.updates,
    installations: installed.map(i => ({ activationId: i.id, installedVersion: i.installed_version })),
    items: rows.slice(0,25).map(v => ({ ...summary(v), purchased: v.id === state.line.purchased_version_id,
      updateEligible: !v.withdrawn_at && state.decision.updates.allowed })), nextBefore: rows.length > 25 ? rows[24].sequence : null };
}
export async function checkUpdate(tx: Tx,p: Principal,unit: number,input: z.infer<typeof updateCheck>) {
  const state = await licenseState(tx,p,{ unit, productId: input.productId });
  const active = await tx.licenseActivation.findFirst({ where: { ...state.open, id: input.activationId } });
  if (!active || p.scope !== 'INSTALLATION') throw createError(401,'INVALID_PROOF','Installation no longer active');
  const latest = await tx.productVersion.findFirst({ where: { ...published(state,input.channel), withdrawn_at: null }, orderBy: { sequence: 'desc' } });
  const available = !!latest && compareVersion(latest.version,input.installedVersion)>0;
  const compatible = !!latest && (!latest.minimum_version || compareVersion(input.installedVersion,latest.minimum_version)>=0);
  const eligible = state.decision.updates.allowed;
  await audit(tx,p,'UPDATE_CHECK',unit,{ activationId: input.activationId, available, eligible, compatible });
  return { available, compatible, eligible, latest: latest && summary(latest), updates: state.decision.updates,
    ...(latest && available && compatible && eligible ? { manifest: latest.manifest, signature: latest.signature } : {}) };
}

function releaseManifest(row:ProductVersion,productId:number){
  return JSON.stringify({keyId:'windels-v1',tenantId:row.tenant_id,productId,versionId:row.id,version:row.version,
    channel:row.channel,sequence:row.sequence,minimumVersion:row.minimum_version,sha256:row.sha256,size:row.size,publishedAt:row.published_at,
    ...(row.compatibility ? {compatibilitySha256:termsDigest(row.compatibility)} : {})});
}

// Check that the exact package and publication metadata were signed by Windels.
export function verifyRelease(row:ProductVersion,productId:number) {
  try {
    const key=createPublicKey(createPrivateKey({key:Buffer.from(process.env.LICENSE_MANIFEST_KEY_V1??'', 'base64'),format:'der',type:'pkcs8'}));
    const manifest=releaseManifest(row,productId);
    if(key.asymmetricKeyType==='ed25519' && row.manifest===manifest && row.signature && verify(null,Buffer.from(manifest),key,Buffer.from(row.signature,'base64'))) return;
  } catch { /* Never expose signer configuration. */ }
  throw createError(503,'MANIFEST_UNAVAILABLE','Unable to authenticate this release');
}
