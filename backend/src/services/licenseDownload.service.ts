import { createHash, createHmac, randomUUID } from 'node:crypto';
import { withTenantId } from '../config/database.js';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { licenseBudget } from '../middleware/installationProof.middleware.js';
import { audit, licenseState, receipt, type Principal } from './licenseActivation.service.js';
import { keyMaterial } from './licensing.service.js';
import { compareVersion, scanStates, verifyRelease, updateCheck } from './productVersion.service.js';

type Tx = Prisma.TransactionClient;
type State = Awaited<ReturnType<typeof licenseState>>;
const uuid = z.string().uuid().toLowerCase();
export const grantInput = z.object({ licenseId: uuid, versionId: uuid, activationId: uuid.optional() }).strict();
export const consumeInput = z
  .object({ grant: z.string().regex(/^[a-f0-9]{64}$/), activationId: uuid.optional() })
  .strict();
const missing = () => createError(404, 'DOWNLOAD_NOT_FOUND', 'Download not found');
const expired = () => createError(410, 'GRANT_EXPIRED', 'Request a new download');
const used = () => createError(409, 'GRANT_USED', 'This grant has already been used');
const digest = (grant: string) => createHash('sha256').update(grant).digest('hex');

export function versionEntitlementAllowed(versionId: string, purchasedVersionId: string | null, updatesAllowed: boolean) {
  return versionId === purchasedVersionId || updatesAllowed;
}
const secret = (tenant: number, id: string) =>
  createHmac('sha256', keyMaterial().lookup).update(`download:v1:${tenant}:${id}`).digest('hex');

// Always called after licenseState locks the unit. Pending grants never count.
async function quota(tx: Tx, state: State) {
  const limit = state.snapshot.delivery?.maxDownloads ?? null;
  const days = state.snapshot.delivery?.days;
  const endsAt = days ? new Date(+state.key.purchased_at! + days * 86400000) : null;
  const consumed = await tx.productDownloadRecord.count({ where: { ...state.base, consumed_at: { not: null } } });
  const remaining = limit === null ? null : Math.max(0, limit - consumed);
  const blocked = !state.standing;
  const reason = blocked
    ? 'LICENSE_BLOCKED'
    : endsAt && endsAt <= state.decision.asOf
      ? 'DELIVERY_EXPIRED'
      : remaining === 0
        ? 'DOWNLOAD_LIMIT'
        : null;
  return { consumed, remaining, limit, endsAt, reason };
}

async function authorize(tx: Tx, p: Principal, state: State, versionId: string, activationId?: string) {
  const { reason, endsAt } = await quota(tx, state);
  if (reason) throw createError(422, reason, 'The license is not eligible for further downloads');
  const { tenant_id, digital_product_id, seller_id, purchased_version_id } = state.line;
  // Block a withdrawal until this decision commits, never while fetching bytes.
  await tx.$queryRaw`SELECT id FROM product_versions WHERE tenant_id=${tenant_id} AND id=${versionId}::uuid AND digital_product_id=${digital_product_id} AND seller_id=${seller_id} FOR SHARE`;
  const release = await tx.productVersion.findFirst({
    where: {
      tenant_id,
      digital_product_id,
      seller_id,
      id: versionId,
      scan_state: { in: scanStates() },
      published_at: { lte: state.decision.asOf },
      withdrawn_at: null,
    },
  });
  if (!release) throw missing();
  if (!versionEntitlementAllowed(versionId, purchased_version_id, state.decision.updates.allowed))
    throw createError(422, 'UPDATE_INACTIVE', 'This version requires active update coverage');
  // A customer may select an older, still-published release while update
  // coverage is active. Once coverage ends, only the originally purchased
  // release remains available. The published release and its signature are
  // still checked below; withdrawn releases are never downloadable.
  if (p.scope === 'INSTALLATION') {
    if (!activationId || p.verifiedUnit !== state.key.id) throw missing();
    const binding = await tx.licenseActivation.findFirst({
      where: { ...state.open, id: activationId },
      select: { installed_version: true },
    });
    if (!binding) throw missing();
    const current = updateCheck.shape.installedVersion.safeParse(binding.installed_version);
    if (release.minimum_version && (!current.success || compareVersion(current.data, release.minimum_version) < 0))
      throw createError(422, 'INCOMPATIBLE_VERSION', 'Report a compatible installed version first');
  } else if (p.scope !== 'OWNER' || activationId) throw missing();
  verifyRelease(release, state.decision.productId);
  const updateEnd = versionId === purchased_version_id ? null : state.decision.updates.endsAt;
  return { release, deadline: endsAt && updateEnd ? new Date(Math.min(+endsAt, +updateEnd)) : (endsAt ?? updateEnd) };
}

export async function issue(tx: Tx, p: Principal, input: z.infer<typeof grantInput>, token: string) {
  const { licenseId, versionId, activationId } = input;
  const state = await licenseState(tx, p, p.scope === 'OWNER' ? { publicId: licenseId } : { unit: p.verifiedUnit });
  if (state.key.public_id !== licenseId) throw missing();
  await licenseBudget(`${p.tenant}:download:${state.key.id}`, 10);
  const { release, deadline } = await authorize(tx, p, state, versionId, activationId);
  const candidate = randomUUID();
  const prior = await receipt(tx, p, `DOWNLOAD:${activationId ?? 'owner'}`, token, JSON.stringify(input), candidate);
  const id = prior ?? candidate;
  const grant = secret(p.tenant, id);
  const now = state.decision.asOf;
  let expiresAt = new Date(Math.min(+now + 60000, deadline?.getTime() ?? Infinity));
  if (prior) {
    const row = await tx.productDownloadRecord.findFirstOrThrow({
      where: { ...state.epochScope, id, grant_digest: digest(grant) },
    });
    if (row.consumed_at) throw used();
    if ((state.grantCutoff && row.created_at <= state.grantCutoff) || row.expires_at <= now) throw expired();
    expiresAt = row.expires_at;
  } else {
    await tx.productDownloadRecord.create({
      data: withTenantId({
        ...state.epochScope,
        id,
        version_id: versionId,
        activation_id: activationId,
        customer_id: state.ownership.operatorId,
        digital_product_id: state.line.digital_product_id,
        seller_id: state.line.seller_id,
        grant_digest: digest(grant),
        created_at: now,
        expires_at: expiresAt,
      }),
    });
    await audit(tx, p, 'DOWNLOAD_GRANTED', state.key.id, { versionId, recordId: id });
  }
  return {
    grant,
    expiresAt,
    sha256: release.sha256,
    size: release.size,
    version: release.version,
    exchangePath: '/api/v1/licensing/downloads/consume',
  };
}

// Only admit a grant after the first authorization transaction commits.
// The record UUID is not a bearer secret. This is local I/O backpressure,
// not a substitute for the final database claim shared across all processes.
export function deliverySlots() {
  const active = new Set<string>();
  return (tenant: number, recordId: string) => {
    const key = `${tenant}:${recordId}`;
    if (active.has(key))
      throw createError(409, 'GRANT_IN_PROGRESS', 'Check download history before requesting another grant');
    if (active.size >= 4) throw createError(503, 'DELIVERY_BUSY', 'Delivery capacity is full');
    active.add(key);
    let released = false;
    return () => {
      // A late close after finish must not release a newer reservation.
      if (released) return;
      released = true;
      active.delete(key);
    };
  };
}

// Two short transactions, separated by bounded private storage I/O. Recheck
// everything after staging the bytes, including expiry, revocation and quota.
export async function exchange(tx: Tx, p: Principal, input: z.infer<typeof consumeInput>, token?: string) {
  const { activationId } = input;
  if ((p.scope === 'INSTALLATION') !== !!activationId) throw missing();
  const row = await tx.productDownloadRecord.findFirst({
    where: {
      tenant_id: p.tenant,
      grant_digest: digest(input.grant),
      activation_id: activationId ?? null,
      ...(activationId ? { license_id: p.verifiedUnit } : { customer_id: p.actor }),
    },
  });
  if (!row) throw missing();
  const state = await licenseState(tx, p, { unit: row.license_id });
  if (row.ownership_epoch !== state.ownership.epoch || row.customer_id !== state.ownership.operatorId) throw missing();
  // The grant lookup can precede a competing transfer. Re-read the one
  // mutable field under the unit lock to distinguish replay from expiry.
  const current = await tx.productDownloadRecord.findUniqueOrThrow({
    where: { id: row.id, tenant_id: p.tenant },
    select: { consumed_at: true },
  });
  if (current.consumed_at) throw used();
  if ((state.grantCutoff && row.created_at <= state.grantCutoff) || row.expires_at <= state.decision.asOf)
    throw expired();
  const { release, deadline } = await authorize(tx, p, state, row.version_id, activationId);
  if (token) {
    if (await receipt(tx, p, `CONSUME:${activationId ?? 'owner'}`, token, row.id, row.id)) throw used();
    const changed =
      await tx.$executeRaw`UPDATE product_download_records SET consumed_at=date_trunc('milliseconds',clock_timestamp())
      WHERE id=${row.id}::uuid AND tenant_id=${p.tenant} AND consumed_at IS NULL AND expires_at>clock_timestamp()
        AND clock_timestamp()<${deadline ?? row.expires_at}::timestamptz`;
    if (!changed) throw expired();
    await audit(tx, p, 'DOWNLOAD_STARTED', row.license_id, { recordId: row.id, versionId: row.version_id });
  }
  return { recordId: row.id, id: release.id, version: release.version, sha256: release.sha256, size: release.size };
}

export async function history(tx: Tx, p: Principal, licenseId: string, cursor?: string) {
  const state = await licenseState(tx, p, { publicId: licenseId });
  if (
    cursor &&
    !(await tx.productDownloadRecord.findFirst({ where: { ...state.epochScope, id: cursor }, select: { id: true } }))
  )
    throw missing();
  const rows = await tx.productDownloadRecord.findMany({
    where: state.epochScope,
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    take: 26,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, activation_id: true, version_id: true, created_at: true, expires_at: true, consumed_at: true },
  });
  const versions = await tx.productVersion.findMany({
    where: { tenant_id: p.tenant, id: { in: rows.map((r) => r.version_id) } },
    select: { id: true, version: true, channel: true },
  });
  return {
    quota: await quota(tx, state),
    nextCursor: rows.length > 25 ? rows[24].id : null,
    items: rows.slice(0, 25).map((r) => {
      const release = versions.find((v) => v.id === r.version_id)!;
      return {
        id: r.id,
        version: release.version,
        channel: release.channel,
        source: r.activation_id ? 'INSTALLATION' : 'OWNER',
        grantedAt: r.created_at,
        consumedAt: r.consumed_at,
        status: r.consumed_at
          ? 'STARTED'
          : (state.grantCutoff && r.created_at <= state.grantCutoff) || r.expires_at <= state.decision.asOf
            ? 'EXPIRED'
            : 'PENDING',
      };
    }),
  };
}
