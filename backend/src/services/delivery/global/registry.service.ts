import { withTenantContext, getServiceContext } from '../../../config/database.js';
import { authIdentityContext } from '../../auth.service.js';
import { createError } from '../../../middleware/errorHandler.js';
import type { Prisma } from '@prisma/client';
import type { DeliveryLevel } from './dispatch.js';
import { isValidCountryCode, isValidCurrencyCode } from './isoReference.js';

function assertCountry(country: string) {
  if (!isValidCountryCode(country)) throw createError(400, 'INVALID_COUNTRY', 'Unknown ISO 3166-1 alpha-2 country code');
}
function assertCurrency(currency: string) {
  if (!isValidCurrencyCode(currency)) throw createError(400, 'INVALID_CURRENCY', 'Unknown ISO 4217 currency code');
}

export interface Actor { userId: number; role: string }
export interface AgentInput { userId: number; regionIds: string[]; supportedLevels: DeliveryLevel[]; vehicleType: string; capacityGrams: number; maxActiveDeliveries: number }
export interface RateInput { cityId: string | null; level: DeliveryLevel; currency: string; minDistanceMeters: number; maxDistanceMeters: number | null; amountMinor: number; priority: number; effectiveFrom: Date; effectiveTo: Date | null }

type Tx = Prisma.TransactionClient;

async function platformUser(userId: number) {
  return withTenantContext(authIdentityContext(), (tx) => tx.user.findUnique({
    where: { id: userId }, select: { id: true, tenant_id: true, account_status: true, role: { select: { name: true } } },
  }));
}

async function assertScope(tx: Tx, actor: Actor, country: string) {
  assertCountry(country);
  if (actor.role === 'SUPER_ADMIN') return;
  if (actor.role !== 'LOGISTICS_COUNTRY_ADMIN') throw createError(403, 'FORBIDDEN', 'Country access denied');
  const grant = await tx.globalLogisticsCountryGrant.findUnique({ where: { user_id_country: { user_id: actor.userId, country } } });
  if (!grant?.active) throw createError(403, 'FORBIDDEN', 'Country access denied');
}

async function ensurePlatformAdmin(actor: Actor) {
  const user = await platformUser(actor.userId);
  if (!user || user.account_status !== 'ACTIVE' || user.tenant_id !== null || user.role.name !== actor.role || !['LOGISTICS_COUNTRY_ADMIN', 'SUPER_ADMIN'].includes(actor.role)) {
    throw createError(403, 'FORBIDDEN', 'Platform logistics administrator required');
  }
}

async function scoped<T>(actor: Actor, country: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  await ensurePlatformAdmin(actor);
  return withTenantContext(getServiceContext('globalLogistics.registry'), async (tx) => {
    await assertScope(tx, actor, country);
    return fn(tx);
  });
}

async function audit(tx: Tx, country: string, actor: Actor, action: string, entityId: number) {
  await tx.globalLogisticsAudit.create({ data: { country, actor_id: actor.userId, action, entity_id: entityId } });
}

export async function setCountryGrant(actor: Actor, country: string, userId: number, active: boolean) {
  await ensurePlatformAdmin(actor);
  if (actor.role !== 'SUPER_ADMIN') throw createError(403, 'FORBIDDEN', 'Super administrator required');
  if (active) {
    throw createError(503, 'COUNTRY_ADMIN_PROVISIONING_DISABLED', 'Country administrator provisioning is disabled pending security review');
  }
  return withTenantContext(getServiceContext('globalLogistics.registry'), async (tx) => {
    // Revocation remains available even if the user was suspended or changed roles.
    const existing = await tx.globalLogisticsCountryGrant.findUnique({ where: { user_id_country: { user_id: userId, country } } });
    if (!existing) throw createError(404, 'NOT_FOUND', 'Country grant not found');
    const grant = await tx.globalLogisticsCountryGrant.update({ where: { id: existing.id }, data: { active: false } });
    await audit(tx, country, actor, 'country_grant.revoked', grant.id);
    return grant;
  });
}

export async function listCountryGrants(actor: Actor, country: string) {
  return scoped(actor, country, (tx) => tx.globalLogisticsCountryGrant.findMany({ where: { country, ...(actor.role === 'SUPER_ADMIN' ? {} : { user_id: actor.userId }) }, orderBy: { id: 'asc' }, take: 100 }));
}

export async function registerAgent(actor: Actor, country: string, input: AgentInput) {
  // Deny ungranted callers before revealing whether a user is eligible.
  await scoped(actor, country, async () => undefined);
  const target = await platformUser(input.userId);
  if (!target || target.tenant_id !== null || target.role.name !== 'DELIVERY' || target.account_status !== 'ACTIVE') {
    throw createError(400, 'INVALID_AGENT', 'An active platform delivery user is required');
  }
  return scoped(actor, country, async (tx) => {
    const agent = await tx.globalLogisticsAgent.create({ data: { user_id: input.userId, country, region_ids: input.regionIds, supported_levels: input.supportedLevels, vehicle_type: input.vehicleType, capacity_grams: input.capacityGrams, max_active_deliveries: input.maxActiveDeliveries } });
    await audit(tx, country, actor, 'agent.registered', agent.id);
    return agent;
  });
}

export async function listAgents(actor: Actor, country: string, afterId: number) {
  return scoped(actor, country, (tx) => tx.globalLogisticsAgent.findMany({ where: { country, id: { gt: afterId } }, orderBy: { id: 'asc' }, take: 100 }));
}

export async function createRate(actor: Actor, country: string, input: RateInput) {
  assertCurrency(input.currency);
  return scoped(actor, country, async (tx) => {
    // Serialize rate administration for the country to prevent simultaneous
    // overlapping inserts passing the check under READ COMMITTED.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('global-logistics-rate'), hashtext(${country}))`;
    const overlap = await tx.globalLogisticsAgentRate.findFirst({ where: {
      country, city_id: input.cityId, level: input.level, currency: input.currency, priority: input.priority, active: true,
      AND: [
        ...(input.maxDistanceMeters === null ? [] : [{ min_distance_meters: { lt: input.maxDistanceMeters } }]),
        { OR: [{ max_distance_meters: null }, { max_distance_meters: { gt: input.minDistanceMeters } }] },
        ...(input.effectiveTo === null ? [] : [{ effective_from: { lt: input.effectiveTo } }]),
        { OR: [{ effective_to: null }, { effective_to: { gt: input.effectiveFrom } }] },
      ],
    } });
    if (overlap) throw createError(409, 'RATE_OVERLAP', 'An active rate at this priority overlaps this distance and time');
    const rate = await tx.globalLogisticsAgentRate.create({ data: { country, city_id: input.cityId, level: input.level, currency: input.currency, min_distance_meters: input.minDistanceMeters, max_distance_meters: input.maxDistanceMeters, amount_minor: input.amountMinor, priority: input.priority, effective_from: input.effectiveFrom, effective_to: input.effectiveTo, created_by: actor.userId } });
    await audit(tx, country, actor, 'rate.created', rate.id);
    return rate;
  });
}

export async function deactivateRate(actor: Actor, country: string, id: number) {
  return scoped(actor, country, async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('global-logistics-rate'), hashtext(${country}))`;
    const result = await tx.globalLogisticsAgentRate.updateMany({ where: { id, country, active: true }, data: { active: false } });
    if (!result.count) throw createError(404, 'NOT_FOUND', 'Active rate not found');
    await audit(tx, country, actor, 'rate.deactivated', id);
    return { id, active: false };
  });
}

export async function listRates(actor: Actor, country: string, afterId: number) {
  return scoped(actor, country, (tx) => tx.globalLogisticsAgentRate.findMany({ where: { country, id: { gt: afterId } }, orderBy: { id: 'asc' }, take: 100 }));
}
