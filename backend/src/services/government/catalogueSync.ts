/**
 * Government Services & Payments — catalogue synchronisation (issue #225, Slice 2).
 *
 * Pulls a provider's discovered catalogue (contract: GovProvider) into the
 * Slice 1 catalogue tables with `source = 'SYNCED'` provenance. Rules:
 *   • Super-Admin only (fresh DB role check, mirroring the TripGic pattern).
 *   • Fail-closed: with no configured provider this throws 503 — it never
 *     fabricates, seeds, or partially applies a catalogue.
 *   • Upserts only (agencies by (provider, provider_code), services by
 *     (provider, provider_service_code)); rows the provider no longer
 *     returns are left untouched rather than deleted on a partial read.
 *   • UNKNOWN remote statuses persist as UNAVAILABLE (fail-closed enum).
 *   • Idempotent: re-syncing the same payload changes nothing.
 *
 * Customer availability remains governed by Slice 1's derived rule
 * (agency ∧ service AVAILABLE ∧ active provider configuration) — syncing
 * a catalogue never by itself makes a service purchasable.
 */
import { PrismaClient } from '@prisma/client';
import type { GovernmentLevel, GovernmentServiceStatus, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withFreshTenantContext, type RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { desiredGovEnvironment } from '../governmentCatalogue.service.js';
import {
  GovProviderError,
  isGovernmentLevel,
  type GovCataloguePayload,
  type GovProvider,
} from './providerContract.js';
import { isRemitaConfigured, resolveGovProvider } from './remitaAdapter.js';

const prisma = new PrismaClient(prismaClientOptions());

function governmentPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'government.platform',
    requestId: undefined,
  };
}

/** Fresh role check for provider administration (mirrors assertTripGicSuperAdmin). */
export async function assertGovernmentSuperAdmin(actorId: number): Promise<void> {
  if (!Number.isInteger(actorId) || actorId <= 0) {
    throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  const actor = await withFreshTenantContext(governmentPlatformContext(), (db) =>
    db.user.findUnique({
      where: { id: actorId },
      select: { account_status: true, role: { select: { name: true } } },
    }),
  );
  if (!actor || actor.account_status !== 'ACTIVE' || actor.role.name !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Only an active Super Admin may administer government payment providers');
  }
}

export interface GovProviderReadiness {
  provider: 'REMITA';
  environment: 'SANDBOX' | 'PRODUCTION';
  /** True when a usable (sandbox) adapter resolves from the environment. */
  configured: boolean;
  /** Slice 2 is sandbox-only: production always reports not-configured here. */
  productionEnabled: false;
}

export async function getGovProviderReadiness(actorId: number): Promise<GovProviderReadiness> {
  await assertGovernmentSuperAdmin(actorId);
  return {
    provider: 'REMITA',
    environment: desiredGovEnvironment(),
    configured: isRemitaConfigured(),
    productionEnabled: false,
  };
}

function toDbStatus(status: string): GovernmentServiceStatus {
  return status === 'AVAILABLE' || status === 'DISABLED' ? status : 'UNAVAILABLE';
}

export interface GovSyncResult {
  agenciesUpserted: number;
  servicesUpserted: number;
  fieldsUpserted: number;
  syncedAt: string;
}

/**
 * Synchronise one provider's catalogue into the platform catalogue.
 * The provider argument is injectable for tests; production routes use
 * the environment-resolved adapter (null → 503, fail-closed).
 */
export async function syncGovernmentCatalogue(
  actorId: number,
  provider: GovProvider | null = resolveGovProvider(),
): Promise<GovSyncResult> {
  await assertGovernmentSuperAdmin(actorId);
  if (!provider) {
    throw createError(
      503,
      'PROVIDER_NOT_CONFIGURED',
      'No government payment provider is configured. Supply the Remita sandbox profile via environment before syncing.',
    );
  }

  const payload: GovCataloguePayload = await provider.discoverCatalogue();
  const syncedAt = new Date();
  let servicesUpserted = 0;
  let fieldsUpserted = 0;

  await withFreshTenantContext(governmentPlatformContext(), async (tx) => {
    for (const agency of payload.agencies) {
      if (!isGovernmentLevel(agency.level)) {
        throw new GovProviderError('PROVIDER_RESPONSE_INVALID', 'Catalogue agency level is invalid');
      }
      const level: GovernmentLevel = agency.level;
      const agencyRow = await tx.governmentAgency.upsert({
        where: { provider_provider_code: { provider: provider.provider, provider_code: agency.providerCode } },
        create: {
          provider: provider.provider,
          provider_code: agency.providerCode,
          name: agency.name,
          level,
          state_code: agency.stateCode,
          lga_code: agency.lgaCode,
          status: toDbStatus(agency.status),
          source: 'SYNCED',
          provider_status: agency.providerStatus,
          last_synced_at: syncedAt,
        },
        update: {
          name: agency.name,
          level,
          state_code: agency.stateCode,
          lga_code: agency.lgaCode,
          status: toDbStatus(agency.status),
          source: 'SYNCED',
          provider_status: agency.providerStatus,
          last_synced_at: syncedAt,
          updated_at: syncedAt,
        },
      });

      for (const service of agency.services) {
        const serviceRow = await tx.governmentService.upsert({
          where: {
            provider_provider_service_code: {
              provider: provider.provider,
              provider_service_code: service.providerServiceCode,
            },
          },
          create: {
            agency_id: agencyRow.id,
            provider: provider.provider,
            provider_service_code: service.providerServiceCode,
            name: service.name,
            description: service.description,
            amount: service.amount,
            amount_label: service.amountLabel,
            currency: service.currency,
            instructions: service.instructions,
            processing_info: service.processingInfo,
            status: toDbStatus(service.status),
            source: 'SYNCED',
            provider_status: service.providerStatus,
            last_synced_at: syncedAt,
          },
          update: {
            agency_id: agencyRow.id,
            name: service.name,
            description: service.description,
            amount: service.amount,
            amount_label: service.amountLabel,
            currency: service.currency,
            instructions: service.instructions,
            processing_info: service.processingInfo,
            status: toDbStatus(service.status),
            source: 'SYNCED',
            provider_status: service.providerStatus,
            last_synced_at: syncedAt,
            updated_at: syncedAt,
          },
        });
        servicesUpserted += 1;

        await tx.governmentServiceField.deleteMany({ where: { service_id: serviceRow.id } });
        if (service.fields.length > 0) {
          await tx.governmentServiceField.createMany({
            data: service.fields.map((field) => ({
              service_id: serviceRow.id,
              field_key: field.key,
              label: field.label,
              field_type: field.type,
              required: field.required,
              help_text: field.helpText,
              // Provider JSON passthrough (already JSON-parsed upstream).
              options: (field.options ?? undefined) as Prisma.InputJsonValue | undefined,
              sort_order: field.sortOrder,
            })),
          });
          fieldsUpserted += service.fields.length;
        }
      }
    }
  });

  return {
    agenciesUpserted: payload.agencies.length,
    servicesUpserted,
    fieldsUpserted,
    syncedAt: syncedAt.toISOString(),
  };
}
