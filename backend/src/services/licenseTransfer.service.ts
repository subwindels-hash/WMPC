import { randomUUID } from 'node:crypto';
import { withTenantId } from '../config/database.js';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { rotationEnabled } from '../config/licenseRollout.js';
import { createError } from '../middleware/errorHandler.js';
import type { StepUpClaims } from './identitySecurity/stepUp.service.js';
import { audit, licenseState, receipt, replaceLockedKey, type Principal } from './licenseActivation.service.js';
import { manualPools } from './licenseTeam.service.js';

type Tx = Prisma.TransactionClient;
type State = Awaited<ReturnType<typeof licenseState>>;
const day = 86400000;
const unavailable = () => createError(404, 'TRANSFER_UNAVAILABLE', 'License or recipient unavailable');
const stale = () => createError(409, 'TRANSFER_CHANGED', 'Refresh the license and review the current offer');
const uuid = z.string().uuid().toLowerCase();
const common = { licenseId: uuid, revision: z.number().int().positive() };
export const transferInput = z.discriminatedUnion('action', [
  z
    .object({
      ...common,
      action: z.literal('OFFER'),
      customerId: z.string().regex(/^\d{6}$/),
      email: z.string().trim().email().max(254).toLowerCase(),
      confirm: z.literal(true),
    })
    .strict(),
  z
    .object({
      ...common,
      action: z.literal('ACCEPT'),
      offerId: uuid,
      consumed: z.number().int().nonnegative(),
      confirm: z.literal(true),
    })
    .strict(),
  z.object({ ...common, action: z.enum(['CANCEL', 'DECLINE']), offerId: uuid }).strict(),
]);
const local = () => ['development', 'test'].includes(process.env.NODE_ENV ?? '');
export function transferPilot(tenant: number, revision?: number) {
  const rules = process.env.LICENSE_TRANSFER_V1?.split(',') ?? [];
  return (
    local() &&
    rotationEnabled(tenant) &&
    rules.every((r) => /^[1-9]\d{0,9}:[1-9]\d{0,9}$/.test(r)) &&
    rules.some((r) => (revision ? r === `${tenant}:${revision}` : r.startsWith(`${tenant}:`)))
  );
}
// Policy V1 is explicitly pinned to the immutable purchased revision. No
// enterprise licenses, payment plans, prior amendments or delegated units.
async function eligible(tx: Tx, s: State) {
  const { tenant_id, license_id } = s.base;
  if (
    !transferPilot(tenant_id, s.line.revision_id) ||
    s.line.agreement_id !== null ||
    s.line.units !== 1 ||
    s.ownership.epoch !== 1 ||
    s.ownership.holderType !== 'USER' ||
    s.terms.type !== 'SINGLE_SITE' ||
    s.terms.legalPolicy?.transfer === 'PROHIBITED' ||
    !s.decision.use.allowed ||
    +s.decision.asOf - Number(s.key.purchased_at) < 30 * day ||
    manualPools(tenant_id).some((pool) => pool.license === s.key.public_id)
  )
    return false;
  const [row] = await tx.$queryRaw<
    { id: number }[]
  >`SELECT r.id FROM license_plan_revisions r JOIN orders o ON o.tenant_id=r.tenant_id AND o.id=${s.line.order_id}
 JOIN users u ON u.tenant_id=r.tenant_id AND u.id=o.customer_id
 WHERE r.id=${s.line.revision_id} AND r.tenant_id=${tenant_id} AND (r.retired_at IS NULL OR r.terms#>>'{legalPolicy,transfer}'='ONE_GIFT_AFTER_30_DAYS') AND o.payment_method='WALLET' AND o.managed_units=1 AND NOT o.is_demo
 AND u.account_status='ACTIVE' AND u.email_verified AND NOT u.is_demo AND u.role_id IN (SELECT id FROM roles WHERE name='CUSTOMER')
 AND NOT EXISTS(SELECT FROM license_changes c WHERE c.tenant_id=${tenant_id} AND c.license_id=${license_id} AND (c.change_order_id IS NOT NULL OR c.seat_contract IS NOT NULL OR c.recovery_proof_id IS NOT NULL))
 AND NOT EXISTS(SELECT FROM license_support_cycles c WHERE c.tenant_id=${tenant_id} AND c.license_id=${license_id} AND c.state IN ('SCHEDULED','RETRY'))
 AND NOT EXISTS(SELECT FROM support_tickets t WHERE t.tenant_id=${tenant_id} AND t.license_id=${license_id})
 AND NOT EXISTS(SELECT FROM disputes d WHERE d.tenant_id=${tenant_id} AND d.order_id=o.id)
 FOR SHARE OF r,u`;
  return !!row;
}
async function pending(tx: Tx, s: State) {
  const last = await tx.licenseChange.findFirst({
    where: { ...s.base, transfer_to: { not: null } },
    orderBy: { sequence: 'desc' },
  });
  return last?.kind === 'TRANSFER_OFFER' && last.transfer_until! > s.decision.asOf ? last : null;
}
export async function offerState(tx: Tx, s: State) {
  if (!local() || s.ownership.epoch !== 1 || s.ownership.holderType !== 'USER') return undefined;
  const offer = await pending(tx, s);
  if (offer) return { offerId: offer.source_fact_id, expiresAt: offer.transfer_until };
  return (await eligible(tx, s)) ? { canOffer: true } : undefined;
}
export async function showTransfers(tx: Tx, p: Principal) {
  if (!local()) return false;
  return (
    transferPilot(p.tenant) ||
    !!(await tx.licenseChange.findFirst({
      where: { tenant_id: p.tenant, kind: 'TRANSFER_OFFER', transfer_to: p.actor, transfer_until: { gt: new Date() } },
      select: { id: true },
    }))
  );
}
export async function transferInbox(tx: Tx, p: Principal) {
  if (!local() || p.scope !== 'TRANSFER') throw unavailable();
  // Only the intended recipient sees these terms. Never return the payer,
  // invoice, ticket history, installation targets, keys or payment details.
  const rows = await tx.$queryRaw<
    {
      offerId: string;
      licenseId: string;
      revision: number;
      revisionId: number;
      product: string;
      expiresAt: Date;
      consumed: number;
      terms: string;
      deliveryDays: number | null;
      purchasedAt: Date;
    }[]
  >`SELECT c.source_fact_id "offerId",k.public_id "licenseId",pr.name product,c.transfer_until "expiresAt",r.id "revisionId",
 r.terms->'legalPolicy' AS "legalPolicy",r.terms->>'terms' terms,r.terms->>'refundPolicy' "refundPolicy",r.terms->>'type' plan,k.purchased_at "purchasedAt",
 (r.terms#>>'{delivery,days}')::int "deliveryDays",(r.terms#>>'{delivery,maxDownloads}')::int "downloadLimit",
 (SELECT max(sequence) FROM license_changes WHERE tenant_id=c.tenant_id AND license_id=k.id) revision,
 (SELECT count(*)::int FROM product_download_records WHERE tenant_id=c.tenant_id AND license_id=k.id AND consumed_at IS NOT NULL) consumed,
 (SELECT jsonb_object_agg(kind,jsonb_build_object('mode',mode,'endsAt',ends_at)) FROM license_rights WHERE tenant_id=c.tenant_id AND license_id=k.id) rights
 FROM license_changes c JOIN license_keys k ON k.id=c.license_id AND k.tenant_id=c.tenant_id
 JOIN license_lines l ON l.id=k.base_line_id AND l.tenant_id=c.tenant_id
 JOIN license_plan_revisions r ON r.id=l.revision_id AND r.tenant_id=c.tenant_id
 JOIN digital_products d ON d.tenant_id=c.tenant_id AND d.id=l.digital_product_id
 JOIN products pr ON pr.id=d.product_id AND pr.tenant_id=c.tenant_id
 JOIN users u ON u.id=c.transfer_to AND u.tenant_id=c.tenant_id AND u.email_verified AND u.account_status='ACTIVE' AND NOT u.is_demo AND u.role_id IN (SELECT id FROM roles WHERE name='CUSTOMER')
 WHERE c.tenant_id=${p.tenant} AND c.transfer_to=${p.actor} AND c.kind='TRANSFER_OFFER' AND c.transfer_until>statement_timestamp()
 AND NOT EXISTS (SELECT FROM license_changes x WHERE x.tenant_id=c.tenant_id AND x.source_fact_id=c.source_fact_id AND x.kind IN ('TRANSFER_ACCEPT','TRANSFER_CANCEL','TRANSFER_DECLINE'))
 ORDER BY c.transfer_until,c.id LIMIT 20`;
  return {
    items: rows.map(({ revisionId, deliveryDays, purchasedAt, ...r }) => ({
      ...r,
      deliveryEndsAt: deliveryDays ? new Date(+purchasedAt + deliveryDays * day) : null,
      enabled: transferPilot(p.tenant, revisionId),
    })),
  };
}
async function notify(tx: Tx, tenant_id: number, user_id: number, title: string) {
  const n = await tx.notification.create({
    data: withTenantId({
      tenant_id,
      user_id,
      title,
      type: 'SYSTEM',
      channel: 'IN_APP',
      body: 'Review the transfer in My Licenses.',
      data: { workspace: 'myLicenses' },
    }),
  });
  await tx.notificationInbox.create({ data: withTenantId({ tenant_id, user_id, notification_id: n.id, priority: 'HIGH' }) });
}
export async function transfer(
  tx: Tx,
  p: Principal,
  input: z.infer<typeof transferInput>,
  token: string,
  proof?: StepUpClaims,
) {
  if (!local() || p.scope !== 'TRANSFER') throw unavailable();
  const tenant_id = p.tenant;
  const accept = input.action === 'ACCEPT',
    offer = input.action === 'OFFER';
  const ownerAction = offer || input.action === 'CANCEL';
  // Restrict the selector to the actor's exact request before taking any unit lock.
  const [ref] = await tx.$queryRaw<
    { id: number }[]
  >`SELECT k.id FROM license_keys k WHERE k.tenant_id=${tenant_id} AND k.public_id=${input.licenseId}::uuid AND k.base_line_id IS NOT NULL AND
 ((${ownerAction} AND k.assigned_to_user_id=${p.actor}) OR EXISTS(SELECT FROM license_changes c WHERE c.tenant_id=k.tenant_id AND c.license_id=k.id AND c.kind='TRANSFER_OFFER' AND c.source_fact_id=${offer ? null : input.offerId} AND c.transfer_to=${p.actor}))`;
  if (!ref) throw unavailable();
  const s = await licenseState(tx, p, { publicId: input.licenseId });
  const now = s.decision.asOf;
  if (s.ownership.holderType !== 'USER' || (ownerAction && s.ownership.payerId !== p.actor)) throw unavailable();
  if (offer || accept) {
    const age = +now - Date.parse(proof?.reauthenticatedAt ?? '');
    if (
      proof?.purpose !== 'LICENSE_TRANSFER' ||
      proof.userId !== p.actor ||
      proof.licenseId !== input.licenseId ||
      !Number.isFinite(age) ||
      age < -5000 ||
      age >= 300000
    )
      throw createError(401, 'STEP_UP_REQUIRED', 'Verify your identity for this license');
  }
  const offerId = offer ? randomUUID() : input.offerId;
  // The acceptance receipt belongs to the outgoing epoch. Replays are read
  // only: never mint a second transfer or re-rotate after a lost response.
  const replay = await receipt(
    tx,
    { ...p, ownershipEpoch: 1 },
    'PERSONAL_TRANSFER',
    token,
    JSON.stringify(input),
    offerId,
    s.ownership.epoch !== 1,
  );
  if (replay) return { offerId: replay, saved: true };
  if (s.ownership.epoch !== 1 || input.revision !== s.decision.revision) throw stale();
  const current = await pending(tx, s);
  if (offer ? !!current : current?.source_fact_id !== offerId) throw stale();
  if (!ownerAction && current?.transfer_to !== p.actor) throw unavailable();
  if ((offer || accept) && !(await eligible(tx, s))) throw stale();
  let recipient = current?.transfer_to;
  if (offer) {
    const [target] = await tx.$queryRaw<
      { id: number }[]
    >`SELECT id FROM users WHERE tenant_id=${tenant_id} AND customer_id=${input.customerId} AND lower(email)=${input.email} AND email_verified AND account_status='ACTIVE' AND NOT is_demo AND role_id IN (SELECT id FROM roles WHERE name='CUSTOMER') FOR SHARE`;
    if (!target || [s.line.seller_id, p.actor].includes(target.id)) throw unavailable();
    recipient = target.id;
  }
  if (!recipient) throw unavailable();
  if (accept) {
    const [active] = await tx.$queryRaw<
      { id: number }[]
    >`SELECT id FROM users WHERE tenant_id=${tenant_id} AND id=${recipient} AND email_verified AND account_status='ACTIVE' AND NOT is_demo AND role_id IN (SELECT id FROM roles WHERE name='CUSTOMER') FOR SHARE`;
    if (
      !active ||
      input.consumed !== (await tx.productDownloadRecord.count({ where: { ...s.base, consumed_at: { not: null } } }))
    )
      throw stale();
    await replaceLockedKey(tx, p, s);
  }
  const kind = `TRANSFER_${input.action}`;
  await tx.licenseChange.create({
    data: withTenantId({
      ...s.base,
      kind,
      sequence: s.decision.revision + (accept ? 2 : 1),
      created_at: now,
      source_fact_id: offerId,
      transfer_to: recipient,
      transfer_actor: p.actor,
      transfer_until: current?.transfer_until ?? new Date(+now + day),
    }),
  });
  if (accept) {
    const [changed] = await tx.$queryRaw<
      { license_id: number }[]
    >`SELECT license_id FROM license_ownership_history WHERE tenant_id=${tenant_id} AND license_id=${s.key.id} AND holder_id=${recipient} AND effective_until IS NULL AND cause='TRANSFER' AND operator_active`;
    if (!changed) throw stale();
  }
  await audit(tx, p, kind, s.key.id, { offerId });
  for (const user of [s.ownership.payerId, recipient])
    await notify(
      tx,
      tenant_id,
      user,
      accept
        ? 'License transfer completed'
        : offer
          ? 'License transfer pending'
          : input.action === 'CANCEL'
            ? 'License transfer cancelled'
            : 'License transfer declined',
    );
  return { offerId, saved: true };
}
