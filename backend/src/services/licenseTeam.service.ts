import { createHash, randomUUID } from 'node:crypto';
import { withTenantId } from '../config/database.js';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { termsSchema } from './licensing.service.js';
import { createError } from '../middleware/errorHandler.js';
import type { StepUpClaims } from './identitySecurity/stepUp.service.js';
import { rotationEnabled } from '../config/licenseRollout.js';
import { audit, licenseState, replaceLockedKey, receipt, type Principal } from './licenseActivation.service.js';

const id = z.number().int().positive().max(2147483647);
const poolSchema = z
  .object({
    tenant: id,
    org: id,
    ownerMember: id,
    license: z.string().uuid().toLowerCase(),
    orgLimit: id.max(100),
    unitLimit: id.max(100),
    until: z.string().datetime(),
  })
  .strict();
type Pool = z.infer<typeof poolSchema>;
// Preserve the original per-unit digest when other units join the inventory.
function digest(pool: Pool) {
  return createHash('sha256')
    .update(JSON.stringify(['STATUS_V1', 1, pool]))
    .digest('hex');
}
export async function teamPools(tx: Prisma.TransactionClient, tenant: number): Promise<Pool[]> {
  if (!['development', 'test'].includes(process.env.NODE_ENV ?? '')) return [];
  // Paid agreements derive seat limits from the immutable line, never a manual pool.
  const paid = await tx.$queryRaw<
    { org: number; member: number; license: string; seats: number; start: Date }[]
  >`SELECT h.holder_id org,h.owner_member_id member,k.public_id license,h.seats,h.effective_from AS start
 FROM license_ownership_history h JOIN license_keys k ON k.id=h.license_id AND k.tenant_id=h.tenant_id
 WHERE h.tenant_id=${tenant} AND h.holder_type='ORGANIZATION' ORDER BY h.license_id LIMIT 9`;
  if (paid.length) {
    if (paid.length > 8 || paid.some((r) => r.org !== paid[0].org || r.member !== paid[0].member)) return [];
    return paid
      .map((r) => ({
        tenant,
        org: r.org,
        ownerMember: r.member,
        license: r.license,
        unitLimit: r.seats,
        orgLimit: 800,
        until: new Date(+r.start + 365 * 86400000).toISOString(),
      }))
      .filter((r) => Date.parse(r.until) > Date.now());
  }
  return manualPools(tenant);
}
export function manualPools(tenant: number): Pool[] {
  if (!['development', 'test'].includes(process.env.NODE_ENV ?? '') || !process.env.LICENSE_TEAM_POOLS) return [];
  try {
    const pools = z
      .array(poolSchema)
      .max(100)
      .parse(JSON.parse(process.env.LICENSE_TEAM_POOLS))
      .filter((p) => p.tenant === tenant);
    const first = pools[0];
    if (
      !first ||
      pools.length > 8 ||
      new Set(pools.map((p) => p.license)).size !== pools.length ||
      pools.some((p) => p.org !== first.org || p.ownerMember !== first.ownerMember || p.orgLimit !== first.orgLimit)
    )
      return [];
    return pools.filter((p) => Date.parse(p.until) > Date.now());
  } catch {
    return [];
  }
}
function enabled(list: string | undefined, tenant: number) {
  const tenants = list?.split(',') ?? [];
  return tenants.every((t) => /^[1-9]\d{0,9}$/.test(t) && Number(t) <= 2147483647) && tenants.includes(String(tenant));
}
const seatScope = z.enum(['TEST_ADMIN', 'BILLING_REVIEW', 'SEAT_STEWARD', 'SUCCESSOR']).optional();
const common = { contract: z.string().regex(/^[a-f0-9]{64}$/), revision: id };
export const teamInput = z.discriminatedUnion('action', [
  z
    .object({
      ...common,
      action: z.literal('INVITE'),
      memberId: id,
      scope: seatScope,
      confirm: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      ...common,
      action: z.literal('ACCEPT'),
      inviteId: z.string().uuid(),
      scope: seatScope,
      confirm: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      ...common,
      action: z.literal('DISCONNECT'),
      inviteId: z.string().uuid(),
      activationId: z.string().uuid(),
      confirm: z.literal(true),
    })
    .strict(),
  z.object({ ...common, action: z.enum(['DECLINE', 'REVOKE']), inviteId: z.string().uuid() }).strict(),
]);
const missing = () => createError(404, 'NOT_FOUND', 'Team seat not available');
const stale = () => createError(409, 'SEAT_CHANGED', 'Seat availability changed. Refresh the team panel.');
type Member = { id: number; user_id: number; role: string; name: string; org: string };
type Seat = {
  seat_scope: string | null;
  kind: string;
  source_fact_id: string;
  seat_member_id: number;
  seat_user_id: number;
  seat_until: Date;
};

export async function teamSeats(
  tx: Prisma.TransactionClient,
  p: Principal,
  input?: z.infer<typeof teamInput>,
  token = '',
  proof?: StepUpClaims,
) {
  const tenant_id = p.tenant;
  // Lock before selecting the pool: succession changes its contract and must
  // serialize with any purchase that would add another organization unit.
  const succession = input && 'scope' in input && input.scope === 'SUCCESSOR';
  if (succession) await tx.$executeRaw`SELECT pg_advisory_xact_lock(213478,${tenant_id}::int)`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(213479,${tenant_id}::int)`;
  const pools = await teamPools(tx, tenant_id);
  const first = pools[0];
  if (!first || p.scope !== 'TEAM') throw missing();

  const locked = await tx.$queryRaw<{ id: number }[]>`SELECT o.id FROM organizations o
    JOIN organization_members m ON m.tenant_id=o.tenant_id AND m.org_id=o.id
    WHERE o.tenant_id=${tenant_id} AND o.id=${first.org} AND o.status='ACTIVE' AND m.user_id=${p.actor}
    FOR SHARE OF o`;
  if (!locked.length) throw missing();
  const contracts = pools.map(digest);
  const sharedLimit = first.orgLimit === 800 ? pools.reduce((n, pool) => n + pool.unitLimit, 0) : first.orgLimit;
  const selected = input ? pools.find((pool) => digest(pool) === input.contract) : undefined;
  // A successful handover changes the contract. A lost reply can still be
  // acknowledged against its exact receipt, never against another invitation.
  if (
    !selected &&
    input?.action === 'ACCEPT' &&
    input.scope === 'SUCCESSOR' &&
    proof?.userId === p.actor &&
    proof.purpose === 'LICENSE_SUCCESSION'
  ) {
    const [prior] = await tx.$queryRaw<{ license_id: number }[]>`SELECT c.license_id FROM license_changes c
      JOIN license_ownership_history h ON h.tenant_id=c.tenant_id AND h.license_id=c.license_id
      JOIN license_keys k ON k.id=c.license_id AND k.tenant_id=c.tenant_id
      WHERE c.tenant_id=${tenant_id} AND c.source_fact_id=${input.inviteId} AND c.seat_contract=${input.contract}
      AND c.kind='SEAT_ACCEPT' AND c.seat_scope='SUCCESSOR' AND h.operator_active AND h.operator_id=${p.actor}
      AND k.public_id=${proof.licenseId}::uuid`;
    if (
      prior &&
      (await receipt(
        tx,
        { ...p, verifiedUnit: prior.license_id, ownershipEpoch: 1 },
        'TEAM_SEAT',
        token,
        JSON.stringify(input),
        input.inviteId,
      ))
    )
      return { saved: true };
  }
  if (input && !selected) throw stale();
  const members = await tx.$queryRaw<Member[]>`SELECT m.id,m.user_id,m.role,u.first_name AS name,o.name AS org
 FROM organization_members m JOIN organizations o ON o.id=m.org_id AND o.tenant_id=m.tenant_id
 JOIN users u ON u.id=m.user_id AND u.tenant_id=m.tenant_id
 WHERE m.tenant_id=${tenant_id} AND m.org_id=${first.org} AND o.status='ACTIVE'
 AND u.account_status='ACTIVE' AND u.email_verified AND m.role IN ('OWNER','ADMIN','MANAGER','DELEGATED_ADMIN','MEMBER')
 ORDER BY m.id LIMIT 101 FOR SHARE OF m,o,u`;
  const owner = members.find((m) => m.id === first.ownerMember && m.role === 'OWNER');
  const actor = members.find((m) => m.user_id === p.actor);
  if (!owner || !actor || members.length > 100) throw missing();
  // Pending and accepted seats each consume one reservation per license.

  const [count] = await tx.$queryRaw<{ used: number }[]>`SELECT count(*)::int used FROM (
      SELECT DISTINCT ON (seat_contract,source_fact_id) kind,seat_until FROM license_changes
      WHERE tenant_id=${tenant_id} AND seat_contract IN (${Prisma.join(contracts)})
      ORDER BY seat_contract,source_fact_id,sequence DESC
    ) latest WHERE kind IN ('SEAT_INVITE','SEAT_ACCEPT') AND seat_until>statement_timestamp()`;
  const orgUsed = count.used;

  const directory = { owner, actor, members, sharedLimit };
  if (input && selected) return teamUnit(tx, p, selected, orgUsed, directory, input, token, proof);
  const teams = [];
  for (const pool of pools) {
    const result = await teamUnit(tx, { ...p }, pool, orgUsed, directory);
    if (result.team) teams.push(result.team);
  }
  return { team: teams[0] ?? null, ...(teams.length > 1 ? { teams } : {}) };
}

async function teamUnit(
  tx: Prisma.TransactionClient,
  p: Principal,
  pool: Pool,
  orgUsed: number,
  { owner, actor, members, sharedLimit }: { owner: Member; actor: Member; members: Member[]; sharedLimit: number },
  input?: z.infer<typeof teamInput>,
  token = '',
  proof?: StepUpClaims,
) {
  const tenant_id = p.tenant;
  const contract = digest(pool);
  const s = await licenseState(tx, p, { publicId: pool.license });
  const now = s.decision.asOf;
  if (+now >= Date.parse(pool.until) || s.ownership.epoch !== 1 || owner.user_id !== s.ownership.operatorId)
    throw missing();
  if (
    s.ownership.holderType === 'ORGANIZATION' &&
    (s.ownership.holderId !== pool.org ||
      s.ownership.memberId !== pool.ownerMember ||
      s.ownership.seats !== pool.unitLimit)
  )
    throw missing();
  const manager = actor.id === owner.id;
  const technical = (m: Member) =>
    enabled(process.env.LICENSE_TEAM_ADMIN_TENANTS, tenant_id) && ['ADMIN', 'DELEGATED_ADMIN'].includes(m.role);
  const billing = (m: Member) => enabled(process.env.LICENSE_TEAM_BILLING_TENANTS, tenant_id) && m.role === 'ADMIN';
  const stewardAllowed = (m: Member) =>
    s.ownership.holderType === 'ORGANIZATION' &&
    m.role === 'ADMIN' &&
    enabled(process.env.LICENSE_TEAM_STEWARD_TENANTS, tenant_id);
  // No previous operator activity is exposed. Require one paid unit, no
  // activations (including pending pairings), deliveries or private cases.
  const successionEnabled =
    s.ownership.holderType === 'ORGANIZATION' &&
    !s.ownership.operatorChangedAt &&
    enabled(process.env.LICENSE_SUCCESSION_TENANTS, tenant_id) &&
    rotationEnabled(tenant_id);
  const ready =
    successionEnabled &&
    (
      await tx.$queryRaw<{ ok: boolean }[]>`SELECT
    (SELECT count(*) FROM license_ownership_history WHERE tenant_id=${tenant_id} AND holder_type='ORGANIZATION')=1
    AND NOT EXISTS(SELECT FROM license_activations WHERE tenant_id=${tenant_id} AND license_id=${s.key.id})
    AND NOT EXISTS(SELECT FROM product_download_records WHERE tenant_id=${tenant_id} AND license_id=${s.key.id})
    AND NOT EXISTS(SELECT FROM support_tickets WHERE tenant_id=${tenant_id} AND license_id=${s.key.id})
    AND NOT EXISTS(SELECT FROM license_changes WHERE tenant_id=${tenant_id} AND license_id=${s.key.id} AND recovery_proof_id IS NOT NULL) AS ok`
    )[0].ok;
  const successor = (m: Member) => ready && m.role === 'OWNER' && m.id !== owner.id && m.user_id !== s.line.seller_id;
  const permitted = (scope: string | null, m: Member) =>
    scope === null ||
    (scope === 'SUCCESSOR' && successor(m)) ||
    (scope === 'SEAT_STEWARD' && stewardAllowed(m)) ||
    (scope === 'TEST_ADMIN' && technical(m)) ||
    (scope === 'BILLING_REVIEW' && billing(m));
  const testBindings = { ...s.open, environment: { in: ['LOCALHOST', 'STAGING'] } };
  const seats = await tx.$queryRaw<Seat[]>`SELECT * FROM (SELECT DISTINCT ON (source_fact_id)
 kind,seat_scope,source_fact_id,seat_member_id,seat_user_id,seat_until FROM license_changes
 WHERE tenant_id=${tenant_id} AND license_id=${s.key.id} AND seat_contract=${contract}
 ORDER BY source_fact_id,sequence DESC) latest WHERE kind IN ('SEAT_INVITE','SEAT_ACCEPT') AND seat_until>${now}`;
  const capacity = Math.min(pool.orgLimit, pool.unitLimit);
  // Restoring an earlier set of agreements may reintroduce reservations.
  // Allow owners to release those seats, but not delegates to use an excess.
  const eligible = s.decision.use.allowed && orgUsed <= sharedLimit && seats.length <= capacity;
  const mine = seats.find((row) => row.seat_member_id === actor.id && row.seat_user_id === actor.user_id);
  const nominated = seats.some((row) => row.seat_scope === 'SEAT_STEWARD');
  const steward =
    eligible && mine?.kind === 'SEAT_ACCEPT' && mine.seat_scope === 'SEAT_STEWARD' && stewardAllowed(actor);
  // Only ordinary members' status seats are visible or releasable by the steward.
  const readerSeat = (row: Seat) =>
    row.seat_scope === null &&
    members.some((m) => m.role === 'MEMBER' && m.id === row.seat_member_id && m.user_id === row.seat_user_id);
  if (input) {
    if (
      input.action === 'DISCONNECT' &&
      (!eligible ||
        !technical(actor) ||
        mine?.seat_scope !== 'TEST_ADMIN' ||
        mine.kind !== 'SEAT_ACCEPT' ||
        mine.source_fact_id !== input.inviteId)
    )
      throw missing();
    if (input.contract !== contract) throw stale();
    const inviteId = input.action === 'INVITE' ? randomUUID() : input.inviteId;
    if (await receipt(tx, p, 'TEAM_SEAT', token, JSON.stringify(input), inviteId)) return { saved: true };
    if (input.revision !== s.decision.revision) throw stale();
    const succession = 'scope' in input && input.scope === 'SUCCESSOR';
    if (succession) {
      const age = +now - Date.parse(proof?.reauthenticatedAt ?? '');
      if (
        !input.confirm ||
        proof?.purpose !== 'LICENSE_SUCCESSION' ||
        proof.userId !== p.actor ||
        proof.licenseId !== pool.license ||
        !Number.isFinite(age) ||
        age < -5000 ||
        age >= 300000
      )
        throw createError(401, 'STEP_UP_REQUIRED', 'Confirm the handover for this license');
      if (!ready || !eligible || seats.length !== (input.action === 'ACCEPT' ? 1 : 0)) throw stale();
    }
    if (input.action === 'INVITE' && seats.some((row) => row.seat_scope === 'SUCCESSOR')) throw stale();
    if (input.action === 'DISCONNECT') {
      // The unit lock also serializes revocation, rotation, and activation.
      // Do not use the owner release path: it cancels unrelated pairings.
      const binding = await tx.licenseActivation.findFirst({
        where: { ...testBindings, id: input.activationId },
        select: { id: true, environment: true, target_digest: true, installation_id: true },
      });
      if (!binding) throw missing();
      await tx.licenseActivation.update({
        where: { id: binding.id },
        data: { closed_at: now, close_reason: 'Disconnected by team technical administrator' },
      });
      await tx.licenseActivation.deleteMany({
        where: {
          ...testBindings,
          opened_at: null,
          OR: [{ installation_id: binding.installation_id }, { target_digest: binding.target_digest }],
        },
      });
      const revision = s.decision.revision + 1;
      await tx.licenseChange.create({
        data: withTenantId({ ...s.base, kind: 'DEACTIVATE', source_fact_id: binding.id, sequence: revision, created_at: now }),
      });
      await audit(tx, p, 'DEACTIVATE', s.key.id, {
        revision,
        resource: binding.id,
        inviteId,
        member: actor.id,
        scope: 'TEST_ADMIN',
        environment: binding.environment,
      });
      return { saved: true };
    }
    let scope: string | null;
    let member: number,
      user: number,
      until = new Date(pool.until);
    if (input.action === 'INVITE') {
      const target = members.find((m) => m.id === input.memberId);
      if (!target || target.id === owner.id || (!manager && (!steward || input.scope || target.role !== 'MEMBER')))
        throw missing();
      if (input.scope === 'SEAT_STEWARD' && nominated) throw stale();
      if (
        !eligible ||
        seats.length >= capacity ||
        orgUsed >= sharedLimit ||
        seats.some((row) => row.seat_user_id === target.user_id)
      )
        throw stale();
      scope = input.scope ?? null;
      if (!permitted(scope, target)) throw missing();
      member = target.id;
      user = target.user_id;
      until = new Date(Math.min(+until, +now + (succession ? 86400000 : 7 * 86400000)));
    } else {
      const row = seats.find((r) => r.source_fact_id === inviteId);
      if (!row) throw missing();
      if (input.action === 'REVOKE') {
        if (!manager && !(steward && readerSeat(row))) throw missing();
      } else if (row !== mine || row.kind !== 'SEAT_INVITE' || (input.action === 'ACCEPT' && !eligible))
        throw missing();
      scope = row.seat_scope;
      if (input.action === 'ACCEPT' && (scope !== (input.scope ?? null) || !permitted(scope, actor))) throw missing();
      member = row.seat_member_id;
      user = row.seat_user_id;
    }
    const handover = succession && input.action === 'ACCEPT';
    if (handover) await replaceLockedKey(tx, p, s);
    const kind = `SEAT_${input.action}`;
    await tx.licenseChange.create({
      data: withTenantId({
        ...s.base,
        sequence: s.decision.revision + (handover ? 2 : 1),
        kind,
        created_at: now,
        source_fact_id: inviteId,
        seat_scope: scope,
        seat_contract: contract,
        seat_member_id: member,
        seat_actor_id: actor.user_id,
        seat_user_id: user,
        seat_until: until,
      }),
    });
    if (handover) {
      const [changed] = await tx.$queryRaw<
        { license_id: number }[]
      >`SELECT license_id FROM license_ownership_history WHERE tenant_id=${tenant_id} AND license_id=${s.key.id} AND operator_id=${p.actor} AND operator_active AND operator_changed_at IS NOT NULL`;
      if (!changed) throw stale();
      await audit(tx, p, 'OPERATOR_CHANGED', s.key.id, { inviteId, previousMember: owner.id, member });
    }
    await audit(tx, p, kind, s.key.id, { inviteId, member, scope: scope ?? 'STATUS_V1' });
    return { saved: true };
  }
  if (!manager && (!mine || !eligible)) return { team: null };
  const product = await tx.product.findFirstOrThrow({
    where: { tenant_id, id: s.decision.productId },
    select: { name: true },
  });
  const summary = { contract, revision: s.decision.revision, organization: owner.org, product: product.name };
  if (steward) {
    await audit(tx, p, 'TEAM_STEWARD_VIEW', s.key.id, { member: actor.id, inviteId: mine.source_fact_id });
    return {
      team: {
        ...summary,
        role: 'SEAT_STEWARD',
        until: mine.seat_until,
        capacity,
        reserved: seats.length,
        candidates: members
          .filter((m) => m.role === 'MEMBER' && !seats.some((row) => row.seat_user_id === m.user_id))
          .map(({ id, name }) => ({ id, name })),
        seats: seats.filter(readerSeat).map((row) => ({
          inviteId: row.source_fact_id,
          memberId: row.seat_member_id,
          name: members.find((m) => m.id === row.seat_member_id)?.name,
          accepted: row.kind === 'SEAT_ACCEPT',
          until: row.seat_until,
        })),
      },
    };
  }
  if (!manager && mine) {
    const accepted = mine.kind === 'SEAT_ACCEPT';
    const admin = mine.seat_scope === 'TEST_ADMIN';
    if (!permitted(mine.seat_scope, actor)) return { team: null };
    if (mine.seat_scope === 'SUCCESSOR')
      return {
        team: {
          ...summary,
          role: 'INVITED',
          scope: mine.seat_scope,
          licenseId: pool.license,
          inviteId: mine.source_fact_id,
          until: mine.seat_until,
        },
      };
    if (mine.seat_scope === 'BILLING_REVIEW' || mine.seat_scope === 'SEAT_STEWARD') {
      if (!accepted)
        return {
          team: {
            ...summary,
            role: 'INVITED',
            scope: mine.seat_scope,
            inviteId: mine.source_fact_id,
            until: mine.seat_until,
          },
        };
      if (mine.seat_scope !== 'BILLING_REVIEW') throw missing();
      // Original unit price, not the order total or a later upgrade price.
      const original = await tx.licensePlanRevision.findUniqueOrThrow({
        where: { tenant_id, id: s.line.revision_id },
        select: { terms: true },
      });
      const price = termsSchema.parse(original.terms).price;
      if (s.ownership.price) price.amount = s.ownership.price;
      const changes = await tx.$queryRaw<{ kind: string; currency: string; count: number; total: string }[]>`
        SELECT kind,purchase->>'currency' currency,count(*)::int count,sum((purchase->>'total')::numeric)::numeric(24,2)::text total
        FROM license_changes WHERE tenant_id=${tenant_id} AND license_id=${s.key.id} AND change_order_id IS NOT NULL
        GROUP BY kind,purchase->>'currency' ORDER BY kind,currency`;
      await audit(tx, p, 'TEAM_BILLING_VIEW', s.key.id, { inviteId: mine.source_fact_id, member: actor.id });
      return {
        team: {
          ...summary,
          role: 'BILLING_REVIEW',
          until: mine.seat_until,
          price,
          changes,
          purchasedAt: s.ownership.effectiveFrom,
        },
      };
    }
    const bindings =
      admin && accepted
        ? await tx.licenseActivation.findMany({
            where: testBindings,
            orderBy: [{ opened_at: 'desc' }, { id: 'asc' }],
            select: { id: true, environment: true, opened_at: true },
          })
        : undefined;
    return {
      team: {
        ...summary,
        role: accepted ? (admin ? 'TEST_ADMIN' : 'READER') : 'INVITED',
        ...(admin
          ? {
              scope: 'TEST_ADMIN',
              bindings: bindings?.map((b) => ({
                activationId: b.id,
                environment: b.environment,
                openedAt: b.opened_at,
              })),
            }
          : {}),
        inviteId: mine.source_fact_id,
        until: mine.seat_until,
        ...(accepted
          ? {
              status: s.decision.status,
              installations: s.decision.activation.used,
              limit: s.decision.activation.limit,
              support: s.decision.support.allowed,
              updates: s.decision.updates.allowed,
            }
          : {}),
      },
    };
  }
  return {
    team: {
      ...summary,
      role: 'OWNER',
      ...(ready && eligible && !seats.length ? { licenseId: pool.license } : {}),
      capacity,
      orgLimit: sharedLimit,
      orgUsed,
      installations: s.decision.activation.used,
      installationLimit: s.decision.activation.limit,
      unitOrdinal: s.ownership.unitOrdinal,
      eligible,
      until: pool.until,
      candidates: members
        .filter(
          (m) =>
            !seats.some((row) => row.seat_scope === 'SUCCESSOR') &&
            m.id !== owner.id &&
            !seats.some((row) => row.seat_user_id === m.user_id),
        )
        .map((m) => ({
          id: m.id,
          name: m.name,
          canManageTests: technical(m),
          canReviewBilling: billing(m),
          ...(eligible && !seats.length && successor(m) ? { canSucceed: true } : {}),
          ...(!nominated && stewardAllowed(m) ? { canManageSeats: true } : {}),
        })),
      seats: seats.map((row) => ({
        inviteId: row.source_fact_id,
        memberId: row.seat_member_id,
        scope: row.seat_scope,
        paused:
          row.seat_scope !== null &&
          !members.some(
            (m) => m.id === row.seat_member_id && m.user_id === row.seat_user_id && permitted(row.seat_scope, m),
          ),
        name: members.find((m) => m.id === row.seat_member_id && m.user_id === row.seat_user_id)?.name ?? null,
        accepted: row.kind === 'SEAT_ACCEPT',
        until: row.seat_until,
      })),
    },
  };
}
