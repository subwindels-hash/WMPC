/**
 * Government Services & Payments — catalogue read model (issue #225, Slice 1).
 *
 * Platform-global reference data (government_agencies / government_services
 * / government_service_fields / government_provider_configurations — see
 * prisma/domains/19_government_services_payments.prisma). This module is
 * READ-ONLY in Slice 1: public discovery (categories, agencies, services,
 * service details incl. provider-defined fields). No payment actions exist
 * yet — payments arrive in Slice 3 behind server-side verification.
 *
 * Availability is fail-closed and DERIVED, never stored: a service is
 * purchasable only when the agency AND the service are AVAILABLE and the
 * provider configuration for the active environment is active. Surfacing
 * a stored status without that derivation would let an admin (or a stale
 * sync) present an unverified service as available — exactly what
 * directive §2/§5.3 forbids.
 */
import { PrismaClient } from '@prisma/client';
import type { GovernmentLevel, GovernmentServiceStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';

const prisma = new PrismaClient(prismaClientOptions());

export const GOVERNMENT_LEVELS: readonly GovernmentLevel[] = ['FEDERAL', 'STATE', 'FCT', 'LOCAL'];

export type GovAvailability = 'AVAILABLE' | 'UNAVAILABLE';

export interface GovCatalogueFilters {
  level?: GovernmentLevel | null;
  state?: string | null;
  lga?: string | null;
  agencyId?: number | null;
  query?: string | null;
}

export interface GovProviderState {
  configured: boolean;
  /** True only when the active-environment configuration row is_active. */
  active: boolean;
  environment: string;
  status: string;
}

/** Whitelist-parse a level query value (case-insensitive). Pure. */
export function parseGovernmentLevel(value: unknown): GovernmentLevel | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  return (GOVERNMENT_LEVELS as readonly string[]).includes(upper) ? (upper as GovernmentLevel) : null;
}

/** Trim/cap a free-text search term; empty becomes null (no filter). Pure. */
export function normalizeGovQuery(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ').slice(0, 100);
  return trimmed ? trimmed : null;
}

/**
 * The single availability rule for the whole module (Slice 1+):
 * purchasable iff agency AVAILABLE ∧ service AVAILABLE ∧ provider active
 * for the environment. Pure — unit-tested without a database.
 */
export function deriveAvailability(input: {
  serviceStatus: GovernmentServiceStatus;
  agencyStatus: GovernmentServiceStatus;
  providerActive: boolean;
}): GovAvailability {
  return input.serviceStatus === 'AVAILABLE' && input.agencyStatus === 'AVAILABLE' && input.providerActive
    ? 'AVAILABLE'
    : 'UNAVAILABLE';
}

/** Desired provider environment; anything unrecognised fails closed to SANDBOX. Pure. */
export function desiredGovEnvironment(env: NodeJS.ProcessEnv = process.env): 'SANDBOX' | 'PRODUCTION' {
  const raw = String(env.WMPC_GOV_PAYMENTS_ENVIRONMENT ?? '').trim().toUpperCase();
  return raw === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX';
}

/**
 * Provider configuration state for the active environment. The row holds
 * no secrets; `active` requires an explicit is_active flag — a configured
 * but inactive provider still fails closed to UNAVAILABLE everywhere.
 */
export async function getGovProviderState(): Promise<GovProviderState> {
  const wanted = desiredGovEnvironment();
  const rows = await prisma.governmentProviderConfiguration.findMany({
    where: { provider: 'REMITA' },
    orderBy: { id: 'asc' },
  });
  const match = rows.find((row) => row.environment === wanted) ?? null;
  if (!match) {
    return { configured: rows.length > 0, active: false, environment: wanted, status: 'NOT_CONFIGURED' };
  }
  return {
    configured: true,
    active: match.is_active === true,
    environment: match.environment,
    status: match.status,
  };
}

export interface GovLevelSummary {
  level: GovernmentLevel;
  agencies: number;
  services: number;
  availableServices: number;
}

export interface GovStateSummary {
  code: string;
  agencies: number;
}

export async function listGovernmentCategories() {
  const provider = await getGovProviderState();
  const [agencies, services] = await Promise.all([
    prisma.governmentAgency.findMany({
      select: { level: true, state_code: true, status: true },
    }),
    prisma.governmentService.findMany({
      select: { status: true, agency: { select: { level: true, status: true } } },
    }),
  ]);

  const levels: GovLevelSummary[] = GOVERNMENT_LEVELS.map((level) => ({
    level,
    agencies: 0,
    services: 0,
    availableServices: 0,
  }));
  const byLevel = new Map(levels.map((entry) => [entry.level, entry]));
  for (const agency of agencies) {
    byLevel.get(agency.level)!.agencies += 1;
  }
  for (const service of services) {
    const summary = byLevel.get(service.agency.level)!;
    summary.services += 1;
    if (
      deriveAvailability({
        serviceStatus: service.status,
        agencyStatus: service.agency.status,
        providerActive: provider.active,
      }) === 'AVAILABLE'
    ) {
      summary.availableServices += 1;
    }
  }

  const stateCounts = new Map<string, number>();
  for (const agency of agencies) {
    if (agency.level === 'STATE' || agency.level === 'LOCAL') {
      if (agency.state_code) stateCounts.set(agency.state_code, (stateCounts.get(agency.state_code) ?? 0) + 1);
    }
  }
  const states: GovStateSummary[] = [...stateCounts.entries()]
    .map(([code, count]) => ({ code, agencies: count }))
    .sort((a, b) => a.code.localeCompare(b.code));

  return {
    levels,
    states,
    provider: {
      configured: provider.configured,
      active: provider.active,
      environment: provider.environment,
      status: provider.status,
    },
  };
}

export async function listGovernmentAgencies(filters: GovCatalogueFilters) {
  const provider = await getGovProviderState();
  const query = normalizeGovQuery(filters.query);
  const rows = await prisma.governmentAgency.findMany({
    where: {
      ...(filters.level ? { level: filters.level } : {}),
      ...(filters.state ? { state_code: filters.state } : {}),
      ...(filters.lga ? { lga_code: filters.lga } : {}),
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: 'insensitive' as const } },
              { provider_code: { contains: query, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    include: { services: { select: { status: true } } },
    orderBy: { name: 'asc' },
  });

  return rows.map((agency) => ({
    id: agency.id,
    name: agency.name,
    provider: agency.provider,
    providerCode: agency.provider_code,
    level: agency.level,
    stateCode: agency.state_code,
    lgaCode: agency.lga_code,
    status: agency.status,
    source: agency.source,
    isDevFixture: agency.source === 'DEV_FIXTURE',
    serviceCount: agency.services.length,
    availableServiceCount: agency.services.filter(
      (service) =>
        deriveAvailability({
          serviceStatus: service.status,
          agencyStatus: agency.status,
          providerActive: provider.active,
        }) === 'AVAILABLE',
    ).length,
  }));
}

export interface GovServiceListItem {
  id: number;
  name: string;
  description: string | null;
  amount: string | null;
  amountLabel: string | null;
  currency: string;
  status: GovernmentServiceStatus;
  availability: GovAvailability;
  source: string;
  isDevFixture: boolean;
  agency: {
    id: number;
    name: string;
    level: GovernmentLevel;
    stateCode: string | null;
    lgaCode: string | null;
    status: GovernmentServiceStatus;
  };
}

function toServiceListItem(
  service: {
    id: number;
    name: string;
    description: string | null;
    amount: { toString(): string } | null;
    amount_label: string | null;
    currency: string;
    status: GovernmentServiceStatus;
    source: string;
    agency: {
      id: number;
      name: string;
      level: GovernmentLevel;
      state_code: string | null;
      lga_code: string | null;
      status: GovernmentServiceStatus;
    };
  },
  providerActive: boolean,
): GovServiceListItem {
  return {
    id: service.id,
    name: service.name,
    description: service.description,
    amount: service.amount?.toString() ?? null,
    amountLabel: service.amount_label,
    currency: service.currency,
    status: service.status,
    availability: deriveAvailability({
      serviceStatus: service.status,
      agencyStatus: service.agency.status,
      providerActive,
    }),
    source: service.source,
    isDevFixture: service.source === 'DEV_FIXTURE',
    agency: {
      id: service.agency.id,
      name: service.agency.name,
      level: service.agency.level,
      stateCode: service.agency.state_code,
      lgaCode: service.agency.lga_code,
      status: service.agency.status,
    },
  };
}

export async function listGovernmentServices(
  filters: GovCatalogueFilters & { page?: number; limit?: number },
) {
  const provider = await getGovProviderState();
  const query = normalizeGovQuery(filters.query);
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(filters.limit ?? 24)));

  const where = {
    ...(filters.agencyId ? { agency_id: filters.agencyId } : {}),
    agency: {
      ...(filters.level ? { level: filters.level } : {}),
      ...(filters.state ? { state_code: filters.state } : {}),
      ...(filters.lga ? { lga_code: filters.lga } : {}),
    },
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: 'insensitive' as const } },
            { description: { contains: query, mode: 'insensitive' as const } },
            { provider_service_code: { contains: query, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.governmentService.count({ where }),
    prisma.governmentService.findMany({
      where,
      include: {
        agency: {
          select: { id: true, name: true, level: true, state_code: true, lga_code: true, status: true },
        },
      },
      orderBy: { name: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return {
    items: rows.map((service) => toServiceListItem(service, provider.active)),
    total,
    page,
    limit,
    providerActive: provider.active,
  };
}

export async function getGovernmentService(id: number) {
  const provider = await getGovProviderState();
  const service = await prisma.governmentService.findUnique({
    where: { id },
    include: {
      agency: {
        select: { id: true, name: true, level: true, state_code: true, lga_code: true, status: true, source: true },
      },
      fields: { orderBy: [{ sort_order: 'asc' }, { id: 'asc' }] },
    },
  });
  if (!service) return null;

  return {
    ...toServiceListItem(service, provider.active),
    instructions: service.instructions,
    processingInfo: service.processing_info,
    providerStatus: service.provider_status,
    lastSyncedAt: service.last_synced_at,
    agency: {
      id: service.agency.id,
      name: service.agency.name,
      level: service.agency.level,
      stateCode: service.agency.state_code,
      lgaCode: service.agency.lga_code,
      status: service.agency.status,
      source: service.agency.source,
      isDevFixture: service.agency.source === 'DEV_FIXTURE',
    },
    fields: service.fields.map((field) => ({
      id: field.id,
      key: field.field_key,
      label: field.label,
      type: field.field_type,
      required: field.required,
      helpText: field.help_text,
      options: field.options ?? null,
      sortOrder: field.sort_order,
    })),
  };
}
