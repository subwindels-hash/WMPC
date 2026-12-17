import { licensePattern } from '../config/licenseProfile.js';
import { withTenantId } from '../config/database.js';
import { replacementEnabled, rotationEnabled } from '../config/licenseRollout.js';
import type { StepUpClaims } from './identitySecurity/stepUp.service.js';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { domainToASCII } from 'node:url';
import { isIP } from 'node:net';
import { z } from 'zod';
import { type LicenseActivation, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
import { installationKey } from '../middleware/installationProof.middleware.js';
import { archivedAgreement, acceptanceStatement, checkoutDigest, packageDigest, planInput, personalReceipt, sealKey, keyMaterial, paid, scanStates, termsSchema } from './licensing.service.js';

type Tx = Prisma.TransactionClient;
export type Principal = {
  tenant: number;
  actor: number;
  scope: 'OWNER' | 'VENDOR' | 'ADMIN' | 'INSTALLATION' | 'TEAM' | 'TRANSFER';
  verifiedUnit?: number;
  reviewUsage?: boolean;
  reviewActivity?: boolean;
  exportReports?: boolean;
  ownershipEpoch?: number;
};
const missing = () => createError(404, 'NOT_FOUND', 'License or installation not found');
const blocked = () => createError(422, 'LICENSE_BLOCKED', 'License is not eligible for activation');
const conflict = () => createError(409, 'BINDING_CONFLICT', 'Release the registered installation before replacing it');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const hmac = (s: string) => createHmac('sha256', keyMaterial().lookup).update(s).digest('hex');
export const licenseLookupDigest = (key: string) => hmac(key.trim().toUpperCase());
export const verification = z
  .object({
    key: z
      .string()
      .trim()
      .toUpperCase()
      .regex(licensePattern),
    productId: z.number().int().positive(),
  })
  .strict();
const environment = z.enum(['PRODUCTION', 'STAGING', 'DEVELOPMENT', 'LOCALHOST']);
const replacement = z.object({ activationId: z.string().uuid().toLowerCase(), environment }).strict();
export const pairing = verification
  .extend({
    installationId: z.string().uuid().toLowerCase(),
    publicKey: z.string().length(43),
    environment,
    replacesActivationId: z.string().uuid().toLowerCase().optional(),
    host: z.string().min(1).max(254).optional(),
    installedVersion: z.string().min(1).max(80).optional(),
  })
  .strict();
export const redemption = z
  .object({
    pairingId: z.string().uuid(),
    challenge: z.string().length(64),
    replacement: replacement.optional(),
    installationId: z.string().uuid().toLowerCase(),
    productId: z.number().int().positive(),
  })
  .strict();

export function canonicalTarget(
  input: Pick<z.infer<typeof pairing>, 'host' | 'installationId' | 'environment'>,
  site: boolean,
) {
  const bad = () => createError(400, 'INVALID_TARGET', 'Provide a valid site host or installation identifier');
  if (!input.host) {
    if (site) throw bad();
    return `device:${input.installationId}`;
  }
  if (/[\s\p{Cc}%#/?@:\\]/u.test(input.host)) throw bad();
  const host = domainToASCII(input.host).toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host.length > 253 ||
    isIP(host) ||
    host.split('.').some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  )
    throw bad();
  const local = host === 'localhost' || host.endsWith('.localhost');
  if (local !== (input.environment === 'LOCALHOST') || (!local && !host.includes('.'))) throw bad();
  return host;
}

function sealTarget(target: string, binding: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyMaterial().encryption, iv);
  cipher.setAAD(Buffer.from(`target:1:${binding}`));
  const data = Buffer.concat([cipher.update(target), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}
function readTarget(row: LicenseActivation) {
  const data = Buffer.from(row.target_envelope, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', keyMaterial().encryption, data.subarray(0, 12));
  decipher.setAAD(Buffer.from(`target:1:${row.id}`));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString();
}

// Payment always follows ISSUE, independently of the current holder interval.
async function resolveOwnership(tx: Tx, p: Principal, unit: number, line: { id: number; customer_id: number }) {
  const rows = await tx.$queryRaw<
    {
      cause: 'ISSUE' | 'TRANSFER';
      holderId: number;
      holderType: 'USER' | 'ORGANIZATION';
      operatorId: number;
      operatorChangedAt: Date | null;
      operatorActive: boolean;
      memberId: number | null;
      seats: number | null;
      price: string | null;
      payerId: number;
      epoch: number;
      effectiveFrom: Date;
      recordedAt: Date;
      unitOrdinal: number;
      wallet_ledger_id: number | null;
      payment_transaction_id: number | null;
    }[]
  >`SELECT h.cause,h.holder_id "holderId",h.holder_type "holderType",h.operator_id "operatorId",h.operator_changed_at "operatorChangedAt",h.operator_active "operatorActive",
    h.owner_member_id "memberId",h.seats,h.agreed_price::text price,h.payer_id "payerId",h.epoch,h.effective_from "effectiveFrom",
    h.recorded_at "recordedAt",h.unit_ordinal "unitOrdinal",i.wallet_ledger_id,i.payment_transaction_id
    FROM license_ownership_history h JOIN license_changes i ON i.tenant_id=h.tenant_id AND i.license_id=h.license_id AND i.sequence=1 AND i.kind='ISSUE'
    WHERE h.tenant_id=${p.tenant} AND h.license_id=${unit} AND h.line_id=${line.id}
      AND h.effective_until IS NULL AND h.holder_type IN ('USER','ORGANIZATION') LIMIT 2`;
  const owner = rows[0];
  if (
    rows.length !== 1 ||
    (owner.cause === 'TRANSFER'
      ? owner.epoch <= 1 || owner.holderType !== 'USER' || owner.operatorId === owner.payerId
      : owner.epoch !== 1) ||
    owner.payerId !== line.customer_id ||
    (owner.cause !== 'TRANSFER' &&
      owner.operatorId !== owner.payerId &&
      (owner.holderType !== 'ORGANIZATION' || !owner.operatorChangedAt)) ||
    (owner.holderType === 'USER' && owner.holderId !== owner.operatorId) ||
    (p.scope === 'OWNER' && owner.operatorId !== p.actor)
  )
    throw missing();
  if (owner.cause === 'TRANSFER' && ['OWNER', 'INSTALLATION'].includes(p.scope)) {
    const [active] = await tx.$queryRaw<
      { id: number }[]
    >`SELECT id FROM users WHERE tenant_id=${p.tenant} AND id=${owner.operatorId} AND email_verified AND account_status='ACTIVE' FOR SHARE`;
    if (!active || !owner.operatorActive) throw missing();
  }
  if (owner.holderType === 'ORGANIZATION' && ['OWNER', 'TEAM', 'INSTALLATION'].includes(p.scope)) {
    const authority =
      await tx.$queryRaw`SELECT m.id FROM organizations o JOIN organization_members m ON m.org_id=o.id AND m.tenant_id=o.tenant_id
     JOIN users u ON u.tenant_id=m.tenant_id AND u.id=m.user_id
     WHERE o.tenant_id=${p.tenant} AND o.id=${owner.holderId} AND o.status='ACTIVE' AND m.id=${owner.memberId}
       AND m.user_id=${owner.operatorId} AND m.role='OWNER' AND u.email_verified AND u.account_status='ACTIVE' FOR SHARE OF o,m,u`;
    if (!owner.operatorActive || !Array.isArray(authority) || !authority.length) throw missing();
  }
  return owner;
}

// Resolve by a single scoped selector. Lock the order before the unit, then
// re-read mutable facts AFTER waiting for any competing seat/reversal writer.
export async function licenseState(
  tx: Tx,
  p: Principal,
  selector: { publicId?: string; key?: string; unit?: number; productId?: number },
) {
  const tenant_id = p.tenant;
  if (!tenant_id || !(selector.publicId || selector.key || selector.unit)) throw missing();
  const where = {
    tenant_id,
    base_line_id: { not: null },
    public_id: selector.publicId,
    key_digest: selector.key ? hmac(selector.key) : undefined,
    id: selector.unit,
    // The immutable assignment identifies the payer. Resolve current authority under lock below.
    seller_id: p.scope === 'VENDOR' ? p.actor : undefined,
  };
  const ref = await tx.licenseKey.findFirst({ where, select: { id: true, base_line_id: true } });
  if (!ref?.base_line_id) throw missing();
  if (
    p.scope === 'OWNER' &&
    !(
      await tx.$queryRaw<
        { license_id: number }[]
      >`SELECT license_id FROM license_ownership_history WHERE tenant_id=${tenant_id} AND license_id=${ref.id} AND effective_until IS NULL AND operator_active AND operator_id=${p.actor}`
    ).length
  )
    throw missing();
  // Installation and entitlement checks do not need the archived document.
  const line = await tx.licenseLine.findUniqueOrThrow({ where: { id: ref.base_line_id, tenant_id },
    omit: { agreement_en_v1: true } });
  await tx.$queryRaw`SELECT id FROM orders WHERE tenant_id=${tenant_id} AND id=${line.order_id} FOR SHARE`;
  await tx.$queryRaw`SELECT id FROM license_keys WHERE tenant_id=${tenant_id} AND id=${ref.id} FOR UPDATE`;
  const key = await tx.licenseKey.findFirst({
    where: { ...where, id: ref.id },
    select: {
      id: true,
      public_id: true,
      key_suffix: true,
      purchased_at: true,
      activation_cap: true,
      status: true,
      suspended_by: true,
    },
  });
  if (!key) throw missing();
  const dp = await tx.digitalProduct.findUniqueOrThrow({
    where: { id: line.digital_product_id, tenant_id },
    select: { product_id: true, product: { select: { vendor_id: true, tenant_id: true } } },
  });
  if (
    (selector.productId && selector.productId !== dp.product_id) ||
    dp.product.tenant_id !== tenant_id ||
    (p.scope === 'VENDOR' && dp.product.vendor_id !== p.actor)
  )
    throw missing();
  const ownership = await resolveOwnership(tx, p, key.id, line);
  p.verifiedUnit = key.id;
  p.ownershipEpoch = ownership.epoch;
  const order = await tx.order.findUniqueOrThrow({ where: { id: line.order_id, tenant_id } });
  const base = { tenant_id, license_id: ref.id };
  const evidence = ownership;
  const proof = evidence.wallet_ledger_id
    ? { kind: 'wallet' as const, id: evidence.wallet_ledger_id }
    : { kind: 'gateway' as const, id: evidence.payment_transaction_id! };
  // A reversed amendment must not leave paid capacity or coverage usable.
  // Hold the unit for reconciliation rather than guessing which seats to revoke.
  const [{ clear, refund, disputeHold, grantCutoff, lastRotation, currentRevisionId }] = await tx.$queryRaw<
    {
      currentRevisionId: number;
      clear: boolean;
      refund: string | null;
      disputeHold: boolean;
      grantCutoff: Date | null;
      lastRotation: Date | null;
    }[]
  >`SELECT
    license_current_plan(${tenant_id}::int,${ref.id}::int,${line.revision_id}::int) AS "currentRevisionId",
    license_dispute_held(${tenant_id}::int,${ref.id}::int) AS "disputeHold",
    (SELECT max(created_at) FROM license_changes WHERE tenant_id=${tenant_id} AND license_id=${ref.id} AND kind IN ('DISPUTE_HOLD','KEY_ROTATED')) AS "grantCutoff",
    (SELECT max(created_at) FROM license_changes WHERE tenant_id=${tenant_id} AND license_id=${ref.id} AND kind='KEY_ROTATED') AS "lastRotation",
    license_refund_state(${tenant_id}::int,${line.order_id}::int,${ref.id}::int) refund, NOT EXISTS (
    SELECT FROM license_changes c WHERE c.tenant_id=${tenant_id} AND c.license_id=${ref.id}
    AND c.change_order_id IS NOT NULL AND NOT license_amendment_clear(c.tenant_id,c.license_id,c.change_order_id,c.wallet_ledger_id)
  ) AS clear`;
  const basePayment =
    order.customer_id === ownership.payerId &&
    order.vendor_id === line.seller_id &&
    !!order.paid_at &&
    !order.cancelled_at &&
    !['PENDING', 'CANCELLED', 'REFUNDED'].includes(order.status) &&
    !!(await paid(tx, order, proof));
  const validPayment = !refund && clear && basePayment;
  const plan = await tx.licensePlanRevision.findUniqueOrThrow({ where: { id: currentRevisionId, tenant_id } });
  const terms = termsSchema.parse(plan.terms);
  const disclosure = z
    .object({
      name: z.string().optional(),
      documentationUrl: z.string().startsWith('https://').optional(),
      delivery: z
        .object({
          days: z.number().int().positive().max(36500).nullable(),
          maxDownloads: z.number().int().positive().max(1000000).nullable(),
        })
        .optional(),
    })
    .parse(plan.terms);
  const rights = await tx.licenseRight.findMany({ where: base });
  const epochScope = { ...base, ownership_epoch: ownership.epoch };
  const open = { ...epochScope, opened_at: { not: null }, closed_at: null };
  const used = await tx.licenseActivation.count({ where: open });
  const latest = await tx.licenseChange.findFirstOrThrow({ where: base, orderBy: { sequence: 'desc' } });
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  if (ownership.price) terms.price.amount = ownership.price;
  const standing =
    ownership.operatorActive && key.status === 'ASSIGNED' && !key.suspended_by && validPayment && !disputeHold;
  const right = (kind: string) => {
    const r = rights.find((row) => row.kind === kind);
    if (!r) throw blocked();
    const allowed = standing && !!r.starts_at && r.starts_at <= now && (!r.ends_at || now < r.ends_at);
    return {
      allowed,
      mode: r.mode,
      endsAt: r.ends_at,
      daysRemaining: r.ends_at ? Math.max(0, Math.ceil((+r.ends_at - +now) / 86400000)) : null,
    };
  };
  const use = right('USE');
  const limit = key.activation_cap;
  const status =
    key.status === 'REVOKED'
      ? 'REVOKED'
      : !standing
        ? 'SUSPENDED'
        : !use.allowed
          ? 'EXPIRED'
          : used
            ? 'ACTIVE'
            : (await tx.licenseActivation.findFirst({
                  where: { ...epochScope, closed_at: { not: null } },
                  select: { id: true },
                }))
              ? 'INACTIVE'
              : 'PENDING_ACTIVATION';
  const decision = {
    licenseId: key.public_id!,
    productId: dp.product_id,
    asOf: now,
    status,
    revision: latest.sequence,
    activation: {
      used,
      limit,
      canAdd: use.allowed && (limit === null || used < limit),
      bindingValid: p.scope === 'INSTALLATION' ? use.allowed : null,
    },
    use,
    support: right('SUPPORT'),
    updates: right('UPDATE'),
  };
  return {
    base,
    ownership,
    epochScope,
    open,
    key,
    decision,
    terms,
    standing,
    disputeHold,
    grantCutoff,
    lastRotation,
    validPayment,
    basePayment,
    refund,
    line,
    rights,
    currentRevisionId,
    planId: plan.plan_id,
    snapshot: { ...terms, ...disclosure },
    planRevision: plan.revision,
  };
}
type State = Awaited<ReturnType<typeof licenseState>>;

export async function audit(
  tx: Tx,
  p: Principal,
  action: string,
  unit?: number,
  metadata: Prisma.InputJsonObject = {},
) {
  await tx.auditLog.create({
    data: {
      tenant_id: p.tenant,
      user_id: p.actor || null,
      role: p.scope,
      entity_type: 'license',
      entity_id: unit,
      action_type: `licensing.${action}`,
      metadata,
    },
  });
  if (unit && action === 'TICKET_OPENED')
    await tx.licenseNotice.create({
      data: {
        tenant_id: p.tenant,
        license_id: unit,
        audience: 'SELLER',
        kind: action,
        event_key: `ticket:${metadata.ticketId}`,
      },
    });
  if (unit && action === 'ACTIVATE_DENIED') {
    const start = new Date(Math.floor(Date.now() / 600000) * 600000);
    await tx.$queryRaw`SELECT id FROM license_keys WHERE tenant_id=${p.tenant} AND id=${unit} FOR UPDATE`;
    const count = await tx.auditLog.count({
      where: {
        tenant_id: p.tenant,
        entity_type: 'license',
        entity_id: unit,
        action_type: 'licensing.ACTIVATE_DENIED',
        created_at: { gte: start },
      },
    });
    if (count >= 5)
      await tx.licenseNotice.createMany({
        data: [
          {
            tenant_id: p.tenant,
            license_id: unit,
            audience: 'SELLER',
            kind: 'BURST',
            event_key: `burst:${unit}:${+start}`,
          },
        ],
        skipDuplicates: true,
      });
  }
}
export async function change(tx: Tx, p: Principal, state: State, kind: string, resource: string, reason: string) {
  await tx.licenseChange.create({
    data: { ...state.base, kind, sequence: state.decision.revision + 1, source_fact_id: resource },
  });
  await audit(tx, p, kind, state.key.id, { reason, resource, revision: state.decision.revision + 1 });
}

// Returns a safe resource reference on retries. Never stores keys or challenges.
export async function receipt(
  tx: Tx,
  p: Principal,
  operation: string,
  token: string,
  input: string,
  resource: string,
  replayOnly = false,
) {
  const identity = { tenant_id: p.tenant, principal: `${p.scope}:${p.actor}`, operation, token };
  const request_digest = hmac(`request:${input}`);
  const inserted = replayOnly
    ? { count: 0 }
    : await tx.licenseRequest.createMany({
        data: [
          {
            ...identity,
            request_digest,
            resource_id: resource,
            ...(p.ownershipEpoch ? { license_id: p.verifiedUnit, ownership_epoch: p.ownershipEpoch } : {}),
          },
        ],
        skipDuplicates: true,
      });
  if (inserted.count) return null;
  const prior = await tx.licenseRequest.findFirst({ where: identity });
  if (!prior) throw createError(409, 'TRANSFER_CHANGED', 'Transfer already completed');
  // Legacy receipts can only represent first-epoch activity. A stale receipt
  // must never be reinterpreted as authority for another unit or epoch.
  if (
    prior.request_digest !== request_digest ||
    (prior.ownership_epoch === null
      ? (p.ownershipEpoch ?? 1) !== 1
      : prior.license_id !== p.verifiedUnit || prior.ownership_epoch !== p.ownershipEpoch)
  )
    throw createError(409, 'IDEMPOTENCY_CONFLICT', 'Request key already used');
  return prior.resource_id;
}

// Keep existing challenges compatible. A linked pairing cannot be redeemed
// as an ordinary one or relabelled for a different environment.
function challengeDigest(challenge: string, link?: z.infer<typeof replacement>) {
  return sha(link ? JSON.stringify(['replace:v1', challenge, link.activationId, link.environment]) : challenge);
}
const replacementReceipt = { principal: 'INSTALLATION:0', operation: 'REPLACEMENT_V1' };

export async function pair(tx: Tx, p: Principal, id: string, input: z.infer<typeof pairing>, token: string) {
  const state = await licenseState(tx, p, { publicId: id, key: input.key, productId: input.productId });
  if (!state.decision.use.allowed) throw blocked();
  if (!state.terms.activation.environments.includes(input.environment))
    throw createError(403, 'ENVIRONMENT_DENIED', 'Environment not permitted');
  installationKey(input.publicKey);
  const target = canonicalTarget(input, ['SINGLE_SITE', 'MULTI_SITE'].includes(state.terms.type));
  const link = input.replacesActivationId
    ? { activationId: input.replacesActivationId, environment: input.environment }
    : undefined;
  if (link) {
    if (!replacementEnabled(p.tenant, input.productId)) throw missing();
    const source = await tx.licenseActivation.findFirst({
      where: { ...state.epochScope, id: link.activationId, opened_at: { not: null } },
      select: { closed_at: true, installation_id: true, public_key: true },
    });
    if (!source) throw missing();
    if (!source.closed_at || source.installation_id === input.installationId || source.public_key === input.publicKey)
      throw conflict();
    if (await tx.licenseRequest.findFirst({ where: { ...state.epochScope, ...replacementReceipt, token: link.activationId } }))
      throw createError(409, 'ALREADY_REPLACED', 'Refresh the installation history');
  }
  const candidate = randomUUID();
  const previous = await receipt(tx, p, 'PAIR', token, JSON.stringify([id, input]), candidate);
  const pairingId = previous ?? candidate;
  const challenge = hmac(`pair:${p.tenant}:${pairingId}`);
  const now = state.decision.asOf;
  // Expired pairings are not activation history. Clear abandoned challenges
  // for this unit without interfering with other licenses or live requests.
  await tx.licenseActivation.deleteMany({ where: { ...state.epochScope, opened_at: null, expires_at: { lte: now } } });
  const row = previous
    ? await tx.licenseActivation.findFirst({ where: { ...state.epochScope, id: previous } })
    : await tx.licenseActivation.create({
        data: withTenantId({
          ...state.epochScope,
          id: pairingId,
          installation_id: input.installationId,
          public_key: input.publicKey,
          environment: input.environment,
          installed_version: input.installedVersion,
          target_digest: hmac(`target:${id}:${target}`),
          target_envelope: sealTarget(target, pairingId),
          challenge_digest: challengeDigest(challenge, link),
          expires_at: new Date(+now + 300000),
        }),
      });
  if (!row || row.opened_at || row.expires_at <= now) throw createError(410, 'GRANT_EXPIRED', 'Request a new pairing');
  if (!previous) await audit(tx, p, 'PAIR', state.key.id, { pairingId, ...(link ? { replacesActivationId: link.activationId } : {}) });
  return {
    tenantId: p.tenant,
    productId: input.productId,
    installationId: input.installationId,
    pairingId,
    challenge,
    canonicalTarget: target,
    ...(link ? { replacement: link } : {}),
    expiresAt: row.expires_at,
  };
}

export async function redeem(tx: Tx, p: Principal, unit: number, input: z.infer<typeof redemption>, token: string) {
  const state = await licenseState(tx, p, { unit, productId: input.productId });
  const row = await tx.licenseActivation.findFirst({
    where: { ...state.epochScope, id: input.pairingId, installation_id: input.installationId },
  });
  if (!row || row.closed_at) throw missing();
  if (!state.decision.use.allowed) throw blocked();
  if (input.replacement && !replacementEnabled(p.tenant, input.productId)) throw missing();
  const previous = await receipt(tx, p, `ACTIVATE:${row.id}`, token, JSON.stringify(input), row.id);
  if (row.opened_at) {
    if (!previous) throw createError(409, 'REPLAY', 'Pairing already consumed');
    return { activationId: row.id, decision: state.decision };
  }
  if (row.expires_at <= state.decision.asOf || row.challenge_digest !== challengeDigest(input.challenge, input.replacement))
    throw createError(410, 'GRANT_EXPIRED', 'Invalid or expired challenge');
  const existing = await tx.licenseActivation.findFirst({
    where: { ...state.open, OR: [{ installation_id: row.installation_id }, { target_digest: row.target_digest }] },
  });
  if (existing) {
    if (input.replacement) throw conflict();
    if (
      existing.installation_id !== row.installation_id ||
      existing.target_digest !== row.target_digest ||
      existing.public_key !== row.public_key ||
      existing.environment !== row.environment
    )
      throw conflict();
    return { activationId: existing.id, decision: state.decision };
  }
  if (!state.decision.activation.canAdd)
    throw createError(409, 'ACTIVATION_LIMIT', 'Deactivate an installation before adding another');
  if (input.replacement) {
    // One successor across all competing proof holders. A rolled-back
    // redemption must not consume the link. Normal activation retries exit above.
    await receipt(tx, { ...p, actor: 0 }, replacementReceipt.operation, input.replacement.activationId, row.id, row.id);
    await audit(tx, p, 'INSTALLATION_REPLACED', unit, {
      priorActivationId: input.replacement.activationId, activationId: row.id, environment: row.environment,
    });
  }
  await tx.licenseActivation.update({
    where: { id: row.id },
    data: { opened_at: state.decision.asOf, challenge_digest: null },
  });
  await change(tx, p, state, 'ACTIVATE', row.id, 'Approved installation');
  return { activationId: row.id, decision: (await licenseState(tx, p, { unit })).decision };
}

export async function release(tx: Tx, p: Principal, id: string, reason: string, token: string) {
  const binding = await tx.licenseActivation.findFirst({
    where: { tenant_id: p.tenant, id, opened_at: { not: null } },
  });
  if (!binding) throw missing();
  const state = await licenseState(tx, p, { unit: binding.license_id });
  if (binding.ownership_epoch !== state.ownership.epoch) throw missing();
  await receipt(
    tx,
    p,
    p.scope === 'INSTALLATION' ? `RELEASE:${id}` : 'RELEASE',
    token,
    JSON.stringify([id, reason]),
    id,
  );
  const row = await tx.licenseActivation.findUniqueOrThrow({ where: { id } });
  if (!row.closed_at) {
    await tx.licenseActivation.update({
      where: { id },
      data: { closed_at: state.decision.asOf, close_reason: reason },
    });
    await tx.licenseActivation.deleteMany({ where: { ...state.epochScope, opened_at: null } });
    await change(tx, p, state, 'DEACTIVATE', id, reason);
  }
  return {
    closedAt: row.closed_at ?? state.decision.asOf,
    used: state.decision.activation.used - (row.closed_at ? 0 : 1),
    limit: state.key.activation_cap,
  };
}

// Only the original personal purchaser sees the receipt. Effective terms can
// differ after a paid upgrade, so resolve the base revision independently.
export async function purchaseRecord(tx: Tx, state: State) {
  const { line } = state;
  const tenant_id = line.tenant_id;
  const plan = await tx.licensePlanRevision.findUniqueOrThrow({ where: { tenant_id, id: line.revision_id } });
  const parsed = planInput.safeParse(plan.terms);
  const terms = parsed.success ? parsed.data : termsSchema.parse(plan.terms);
  const base = { revision: plan.revision, units: line.units, terms };
  if (!line.acceptance_v1 && !line.accepted_at) return { ...base, status: 'HISTORICAL' as const };
  if (!line.acceptance_v1 || !line.accepted_at) return { ...base, status: 'REVIEW' as const };
  const item = await tx.orderItem.findUniqueOrThrow({
    where: { tenant_id, id: line.order_item_id }, select: { license_quote_digest: true },
  });
  const release = line.purchased_version_id ? await tx.productVersion.findUniqueOrThrow({
    where: { tenant_id, id: line.purchased_version_id }, select: { id: true, compatibility: true },
  }) : null;
  const quote = item.license_quote_digest
    ? packageDigest(state.decision.productId, line.revision_id, plan.terms, release)
    : checkoutDigest(plan.terms, release);
  if (item.license_quote_digest && item.license_quote_digest !== quote) return { ...base, status: 'REVIEW' as const };
  const { agreement_en_v1 } = await tx.licenseLine.findUniqueOrThrow({
    where: { tenant_id, id: line.id }, select: { agreement_en_v1: true },
  });
  const digest = personalReceipt({ ...line, agreement_en_v1, accepted_at: line.accepted_at }, quote);
  if (digest !== line.acceptance_v1) return { ...base, status: 'REVIEW' as const };
  return { ...base, status: 'PERSONAL_V1' as const, acceptedAt: line.accepted_at, statement: acceptanceStatement, digest,
    ...(agreement_en_v1 ? { agreement: archivedAgreement(agreement_en_v1) } : {}) };
}

export async function history(tx: Tx, p: Principal, id: string, cursor?: string) {
  const state = await licenseState(tx, p, { publicId: id });
  if (
    cursor &&
    !(await tx.licenseActivation.findFirst({ where: { ...state.epochScope, id: cursor, opened_at: { not: null } } }))
  )
    throw missing();
  const rows = await tx.licenseActivation.findMany({
    where: { ...state.epochScope, opened_at: { not: null } },
    orderBy: [{ opened_at: 'desc' }, { id: 'desc' }],
    take: 26,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const links = p.scope === 'OWNER' && replacementEnabled(p.tenant, state.decision.productId)
    ? await tx.licenseRequest.findMany({
        where: { ...state.epochScope, ...replacementReceipt, token: { in: rows.map((r) => r.id) } },
        select: { token: true, resource_id: true },
      })
    : undefined;
  const admin =
    p.scope === 'ADMIN'
      ? {
          suspendedBy: state.key.suspended_by,
          disputeHold: state.disputeHold,
          validPayment: state.validPayment,
          tickets: await tx.supportTicket.findMany({
            where: state.base,
            orderBy: { id: 'desc' },
            take: 5,
            select: { id: true, status: true, priority: true },
          }),
          downloads: await tx.productDownloadRecord.count({ where: { ...state.base, consumed_at: { not: null } } }),
          failures: await tx.auditLog.count({
            where: {
              tenant_id: p.tenant,
              entity_type: 'license',
              entity_id: state.key.id,
              action_type: 'licensing.ACTIVATE_DENIED',
              created_at: { gte: new Date(+state.decision.asOf - 86400000) },
            },
          }),
        }
      : {};
  return {
    decision: state.decision,
    ...admin,
    ...(p.scope==='OWNER'||(p.scope==='ADMIN' && p.reviewActivity)
      ? await (await import('./licenseActivity.service.js')).summary(tx,p,state) : {}),
    ...(p.scope==='OWNER'||(p.scope==='ADMIN' && p.reviewUsage)
      ? await (await import('./licenseCompliance.service.js')).summary(tx,p,state) : {}),
    ...(['ADMIN', 'OWNER'].includes(p.scope)
      ? {
          ownership: {
            epoch: state.ownership.epoch,
            ...(state.ownership.operatorChangedAt
              ? {
                  operatorChangedAt: state.ownership.operatorChangedAt,
                  ...(p.scope === 'ADMIN' ? { operatorId: state.ownership.operatorId } : {}),
                }
              : {}),
            holderType: state.ownership.holderType,
            ...(state.ownership.holderType === 'ORGANIZATION' ? { teamSeats: state.ownership.seats } : {}),
            effectiveFrom: state.ownership.effectiveFrom,
            recordedAt: state.ownership.recordedAt,
            unitOrdinal: state.ownership.unitOrdinal,
            cause: state.ownership.cause,
            ...(p.scope === 'ADMIN'
              ? { holderId: state.ownership.holderId, payerId: state.ownership.payerId }
              : {
                  isHolder: state.ownership.holderType === 'USER' && state.ownership.holderId === p.actor,
                  isPurchaser: state.ownership.payerId === p.actor,
                }),
          },
        }
      : {}),
    ...(p.scope === 'OWNER'
      ? {
          transfer: await (await import('./licenseTransfer.service.js')).offerState(tx, state),
          keySuffix: state.key.key_suffix,
          rotation:
            rotationEnabled(p.tenant) && state.standing
              ? { availableAt: availableAt(state), verified: !!(await verifiedOwner(tx, p)) }
              : null,
          ...(state.line.customer_id === p.actor && !state.line.agreement_id
            ? { purchaseRecord: await purchaseRecord(tx, state) } : {}),
          terms: state.snapshot,
          revision: state.planRevision,
          paymentHold: !state.validPayment,
          disputeHold: state.disputeHold,
        }
      : {}),
    nextCursor: rows.length > 25 ? rows[24].id : null,
    items: rows.slice(0, 25).map((row) => ({
      activationId: row.id,
      ...(links && row.closed_at ? { replacedBy: links.find((link) => link.token === row.id)?.resource_id ?? null } : {}),
      installationId: p.scope === 'ADMIN' ? undefined : row.installation_id,
      target: readTarget(row),
      environment: row.environment,
      installedVersion: row.installed_version,
      openedAt: row.opened_at,
      closedAt: row.closed_at,
      reason: p.scope === 'ADMIN' ? undefined : row.close_reason,
    })),
  };
}

export type Action = 'SUSPEND' | 'REINSTATE' | 'REVOKE';
export async function moderate(
  tx: Tx,
  p: Principal,
  id: string,
  action: Action,
  reason: string,
  revision: number,
  token: string,
) {
  if (p.scope !== 'VENDOR' && p.scope !== 'ADMIN') throw missing();
  const state = await licenseState(tx, p, { publicId: id });
  const previous = await receipt(tx, p, 'MODERATE', token, JSON.stringify([id, action, reason, revision]), id);
  if (previous) return state.decision;
  if (revision !== state.decision.revision)
    throw createError(412, 'STALE_REVISION', 'Refresh the license before making changes');
  if (
    state.key.status === 'REVOKED' ||
    (p.scope === 'VENDOR' && state.key.suspended_by === 'ADMIN') ||
    (action === 'REINSTATE' && (!state.key.suspended_by || !state.validPayment || state.disputeHold)) ||
    (action === 'SUSPEND' && state.key.suspended_by === p.scope)
  )
    throw blocked();
  await tx.licenseKey.update({
    where: { id: state.key.id },
    data: {
      suspended_by: action === 'SUSPEND' ? p.scope : null,
      status: action === 'REVOKE' ? 'REVOKED' : 'ASSIGNED',
    },
  });
  if (action !== 'REINSTATE') await tx.licenseActivation.deleteMany({ where: { ...state.base, opened_at: null } });
  if (action === 'REVOKE')
    await tx.licenseActivation.updateMany({
      where: state.open,
      data: { closed_at: state.decision.asOf, close_reason: 'REVOKED' },
    });
  await change(tx, p, state, action, token, reason);
  return (await licenseState(tx, p, { publicId: id })).decision;
}

/** Library index is not proof of eligibility. The decision endpoint rechecks
 * payment and all three clocks before granting any right. */
export const libraryQuery = z
  .object({
    cursor: z.string().uuid().optional(),
    q: z.string().trim().max(100).optional(),
    orderId: z.coerce.number().int().positive().max(2147483647).optional(),
    view: z.enum(['updates', 'newer', 'security']).optional(),
  })
  .strict();
export async function listOwned(tx: Tx, p: Principal, input: z.infer<typeof libraryQuery>) {
  if (p.scope !== 'OWNER') throw missing();
  const { cursor, q, orderId, view } = input;
  // The stable channel publishes monotonically increasing versions. Compare
  // to the contract pin, never assume that a download means installation.
  const newer = Prisma.sql`(latest.id IS NOT NULL AND CASE WHEN pinned.id IS NULL
    THEN latest.published_at>k.purchased_at ELSE latest.sequence>pinned.sequence END)`;
  const updateColumns = view
    ? Prisma.sql`, json_build_object(
    'purchasedVersion',pinned.version,'version',latest.version,'kind',latest.kind,
    'publishedAt',latest.published_at,'minimumVersion',latest.minimum_version,
    'summary',left(latest.changelog,300),'compatibility',latest.compatibility,'newer',${newer},
    'coverage',CASE WHEN u.starts_at IS NULL THEN 'NOT_INCLUDED' WHEN u.starts_at>now() THEN 'SCHEDULED'
      WHEN u.ends_at<=now() THEN 'EXPIRED' WHEN u.ends_at IS NULL THEN 'LIFETIME' ELSE 'FINITE' END,
    'endsAt',u.ends_at) AS release`
    : Prisma.empty;
  const updateJoins = view
    ? Prisma.sql`
    JOIN license_rights u ON u.tenant_id=k.tenant_id AND u.license_id=k.id AND u.kind='UPDATE'
    LEFT JOIN product_versions pinned ON pinned.id=l.purchased_version_id AND pinned.tenant_id=l.tenant_id
      AND pinned.digital_product_id=l.digital_product_id AND pinned.seller_id=l.seller_id AND pinned.channel='stable'
    LEFT JOIN LATERAL (
      SELECT v.id,v.version,v.kind,v.published_at,v.minimum_version,v.changelog,v.compatibility,v.sequence
      FROM product_versions v WHERE v.tenant_id=l.tenant_id AND v.digital_product_id=l.digital_product_id
        AND v.seller_id=l.seller_id AND v.channel='stable' AND v.withdrawn_at IS NULL AND v.published_at<=now()
        AND v.scan_state IN (${Prisma.join(scanStates())})
      ORDER BY v.sequence DESC LIMIT 1
    ) latest ON true`
    : Prisma.empty;
  const anchor = cursor
    ? await tx.licenseKey.findFirst({
        where: { tenant_id: p.tenant, public_id: cursor, base_line_id: { not: null } },
        select: { created_at: true, id: true },
      })
    : null;
  if (
    cursor &&
    (!anchor ||
      !(
        await tx.$queryRaw<
          { license_id: number }[]
        >`SELECT license_id FROM license_ownership_history WHERE tenant_id=${p.tenant} AND license_id=${anchor.id} AND effective_until IS NULL AND operator_active AND operator_id=${p.actor}`
      ).length)
  )
    throw missing();
  const search = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;
  const rows = await tx.$queryRaw<Array<{ licenseId: string; productName: string; orderNumber: string | null }>>`
    SELECT k.public_id "licenseId", k.purchased_at "purchasedAt", k.created_at "issuedAt", k.seller_id "sellerId",
      k.key_suffix "keySuffix", k.activation_cap "activationLimit", pr.id "productId", pr.name "productName",
      CASE WHEN h.payer_id=${p.actor} THEN o.id END "orderId", CASE WHEN h.payer_id=${p.actor} THEN o.order_number END "orderNumber", vp.business_name "sellerName", coalesce(pl.terms->>'name',pl.terms->>'type') plan,
      CASE WHEN k.status='REVOKED' THEN 'REVOKED' WHEN k.suspended_by IS NOT NULL OR license_dispute_held(k.tenant_id,k.id) OR license_refund_state(k.tenant_id,o.id,k.id) IS NOT NULL OR o.cancelled_at IS NOT NULL
        OR o.status IN ('PENDING','CANCELLED','REFUNDED') OR EXISTS (
          SELECT FROM license_changes c WHERE c.tenant_id=k.tenant_id AND c.license_id=k.id AND c.change_order_id IS NOT NULL
            AND NOT license_amendment_clear(c.tenant_id,c.license_id,c.change_order_id,c.wallet_ledger_id)
        ) THEN 'SUSPENDED' WHEN r.ends_at<=now() THEN 'EXPIRED'
        WHEN EXISTS (SELECT 1 FROM license_activations a WHERE a.tenant_id=k.tenant_id AND a.license_id=k.id AND a.ownership_epoch=h.epoch AND a.opened_at IS NOT NULL AND a.closed_at IS NULL) THEN 'ACTIVE'
        WHEN EXISTS (SELECT 1 FROM license_activations a WHERE a.tenant_id=k.tenant_id AND a.license_id=k.id AND a.ownership_epoch=h.epoch AND a.closed_at IS NOT NULL) THEN 'INACTIVE'
        ELSE 'PENDING_ACTIVATION' END status ${updateColumns}
    FROM license_keys k JOIN license_lines l ON l.id=k.base_line_id AND l.tenant_id=k.tenant_id
    JOIN license_ownership_history h ON h.tenant_id=k.tenant_id AND h.license_id=k.id AND h.effective_until IS NULL
    JOIN orders o ON o.id=l.order_id AND o.tenant_id=k.tenant_id AND o.customer_id=l.customer_id
    JOIN digital_products d ON d.id=k.digital_product_id AND d.tenant_id=k.tenant_id
    JOIN products pr ON pr.id=d.product_id AND pr.tenant_id=k.tenant_id
    JOIN license_plan_revisions pl ON pl.id=license_current_plan(k.tenant_id,k.id,l.revision_id) AND pl.tenant_id=k.tenant_id
    JOIN license_rights r ON r.license_id=k.id AND r.tenant_id=k.tenant_id AND r.kind='USE'
    LEFT JOIN vendor_profiles vp ON vp.user_id=k.seller_id AND vp.tenant_id=k.tenant_id
    ${updateJoins}
    WHERE k.tenant_id=${p.tenant} AND h.operator_active AND h.operator_id=${p.actor}
    ${view === 'newer' || view === 'security' ? Prisma.sql`AND ${newer}` : Prisma.empty}
    ${view === 'security' ? Prisma.sql`AND latest.kind='SECURITY'` : Prisma.empty}
    ${
      orderId
        ? Prisma.sql`AND h.payer_id=${p.actor} AND (o.id=${orderId} OR EXISTS (SELECT FROM license_changes c WHERE c.tenant_id=k.tenant_id
      AND c.license_id=k.id AND c.change_order_id=${orderId}))`
        : Prisma.empty
    }
    ${anchor ? Prisma.sql`AND (k.created_at,k.id)<(${anchor.created_at}::timestamp,${anchor.id})` : Prisma.empty}
    ${search ? Prisma.sql`AND (pr.name ILIKE ${search} OR (h.payer_id=${p.actor} AND o.order_number ILIKE ${search}) OR vp.business_name ILIKE ${search})` : Prisma.empty}
    ORDER BY k.created_at DESC,k.id DESC LIMIT 26`;
  return { items: rows.slice(0, 25), nextCursor: rows.length > 25 ? rows[24].licenseId : null };
}
export async function revealOwned(tx: Tx, p: Principal, publicId: string, checkedAt: string) {
  if (p.scope !== 'OWNER') throw missing();
  const state = await licenseState(tx, p, { publicId });
  if (!state.standing) throw blocked();
  if (state.lastRotation && !(Date.parse(checkedAt) > +state.lastRotation))
    throw createError(401, 'STEP_UP_REQUIRED', 'Verify your identity again');
  const key = await readOwnedKey(tx, p, state);
  await audit(tx, p, 'REVEAL', state.key.id);
  return { key };
}
async function readOwnedKey(tx: Tx, p: Principal, state: State) {
  const publicId = state.key.public_id!;
  const row = await tx.licenseKey.findUniqueOrThrow({
    where: { id: state.key.id, tenant_id: p.tenant, assigned_to_user_id: state.ownership.payerId },
    select: { key_version: true, key_digest: true, key_envelope: true },
  });
  if (row.key_version !== 1 || !row.key_envelope) throw blocked();
  const data = Buffer.from(row.key_envelope, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', keyMaterial().encryption, data.subarray(0, 12));
  decipher.setAAD(Buffer.from(`license:1:${p.tenant}:${publicId}`));
  decipher.setAuthTag(data.subarray(12, 28));
  const key = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString();
  if (hmac(key) !== row.key_digest) throw blocked();
  return key;
}

const rotationDelay = 24 * 60 * 60 * 1000;
const availableAt = (state: State) => state.lastRotation && new Date(+state.lastRotation + rotationDelay);
const verifiedOwner = (tx: Tx, p: Principal) =>
  tx.user.findFirst({
    where: { id: p.actor, tenant_id: p.tenant, email_verified: true, account_status: 'ACTIVE' },
    select: { id: true },
  });

// A rotation is not a reveal. The caller receives a receipt, never the new
// secret. Preserve the public ID, purchase, right windows and consumed quota.
export async function rotateOwned(
  tx: Tx,
  p: Principal,
  publicId: string,
  revision: number,
  token: string,
  proof: StepUpClaims,
) {
  if (
    p.scope !== 'OWNER' ||
    proof.userId !== p.actor ||
    proof.purpose !== 'ROTATE_LICENSE_KEY' ||
    proof.licenseId !== publicId
  )
    throw createError(401, 'STEP_UP_REQUIRED', 'Verify your identity for this license');
  const state = await licenseState(tx, p, { publicId });
  const now = state.decision.asOf;
  const age = +now - Date.parse(proof.reauthenticatedAt);
  if (!Number.isFinite(age) || age < -5000 || age >= 300000)
    throw createError(401, 'STEP_UP_REQUIRED', 'Verify your identity again');
  if (!(await verifiedOwner(tx, p))) throw missing();
  const result = { rotated: true, revision: revision + 1 };
  if (await receipt(tx, p, 'ROTATE_KEY', token, JSON.stringify([publicId, revision]), publicId)) return result;
  if (!rotationEnabled(p.tenant)) throw createError(409, 'ROTATION_PAUSED', 'Key rotation is paused');
  if (!state.standing) throw blocked();
  if (revision !== state.decision.revision)
    throw createError(412, 'STALE_REVISION', 'Refresh the license and review the changes');
  const next = availableAt(state);
  if (next && next > now) throw createError(409, 'ROTATION_COOLDOWN', 'A key can be replaced once per 24 hours');
  await replaceLockedKey(tx, p, state);
  return result;
}

// Called only after owner confirmation or confirmed two-party handover.
export async function replaceLockedKey(tx: Tx, p: Principal, state: State) {
  const publicId = state.key.public_id!;
  const revision = state.decision.revision + 1;
  const now = state.decision.asOf;
  // Fail closed on missing or mismatched key material before retiring access.
  await readOwnedKey(tx, p, state);
  const replacement = sealKey(p.tenant, keyMaterial(), publicId);
  await tx.licenseActivation.updateMany({
    where: state.open,
    data: { closed_at: now, close_reason: 'Owner replaced license key' },
  });
  await tx.licenseActivation.deleteMany({ where: { ...state.base, opened_at: null } });
  await tx.licenseKey.update({
    where: { tenant_id: p.tenant, id: state.key.id, assigned_to_user_id: state.ownership.payerId },
    data: {
      key_digest: replacement.key_digest,
      key_suffix: replacement.key_suffix,
      key_envelope: replacement.key_envelope,
      key_version: replacement.key_version,
    },
    select: { id: true },
  });
  // Use the time sampled *after* acquiring the unit lock, not transaction start.
  await tx.licenseChange.create({
    data: withTenantId({
      ...state.base,
      kind: 'KEY_ROTATED',
      sequence: revision,
      source_fact_id: randomUUID(),
      created_at: now,
    }),
  });
  await audit(tx, p, 'KEY_ROTATED', state.key.id, {
    revision,
    closed: state.decision.activation.used,
  });
}
