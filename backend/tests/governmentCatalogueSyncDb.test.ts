import { afterAll, beforeAll, expect } from 'vitest';
import { describeDb, itDb, tenantPrisma, ensureParentFixtures, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  assertGovernmentSuperAdmin,
  getGovProviderReadiness,
  syncGovernmentCatalogue,
} from '../src/services/government/catalogueSync.js';
import { FixtureGovProvider, fixtureSyncCatalogue } from './support/govFixtureProvider.js';
import type { GovCataloguePayload } from '../src/services/government/providerContract.js';

/**
 * Catalogue synchronisation against real PostgreSQL (issue #225, Slice 2).
 * The fixture provider stands in for a configured sandbox provider; sync
 * must upsert with SYNCED provenance, replace fields idempotently, persist
 * UNKNOWN statuses fail-closed as UNAVAILABLE, and refuse non-super-admins
 * and absent providers.
 */
const prisma = tenantPrisma();

const SUPER_ID = 920001;
const ADMIN_ID = 920002;
const INACTIVE_SUPER_ID = 920003;

const ENV_KEYS = [
  'WMPC_GOV_PAYMENTS_ENVIRONMENT',
  'WMPC_REMITA_BASE_URL',
  'WMPC_REMITA_MERCHANT_ID',
  'WMPC_REMITA_API_SECRET',
  'WMPC_REMITA_PROFILE_JSON',
] as const;
const savedEnv: Record<string, string | undefined> = {};

async function cleanupSyncRows() {
  await prisma.governmentService.deleteMany({ where: { provider_service_code: { startsWith: 'TEST-SYNC-' } } });
  await prisma.governmentAgency.deleteMany({ where: { provider_code: { startsWith: 'TEST-SYNC-' } } });
}

function errOf(error: unknown) {
  return (error ?? {}) as { code?: string; statusCode?: number };
}

describeDb('government catalogue sync — real PostgreSQL/RLS', () => {
  beforeAll(async () => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    await ensureParentFixtures();
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
      await q(
        `INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, updated_at)
         VALUES (${SUPER_ID}, NULL, 'gov-sync-super@example.com', 'x', 'Gov', 'Super', (SELECT id FROM roles WHERE name='SUPER_ADMIN'), 'ACTIVE', NOW()),
                (${ADMIN_ID}, 1, 'gov-sync-admin@example.com', 'x', 'Gov', 'Admin', (SELECT id FROM roles WHERE name='ADMIN'), 'ACTIVE', NOW()),
                (${INACTIVE_SUPER_ID}, NULL, 'gov-sync-inactive@example.com', 'x', 'Gov', 'Inactive', (SELECT id FROM roles WHERE name='SUPER_ADMIN'), 'SUSPENDED', NOW())
         ON CONFLICT (id) DO NOTHING`,
      );
    });
    await cleanupSyncRows();
  });

  afterAll(async () => {
    await cleanupSyncRows();
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  itDb('asserts only active super admins', async () => {
    await expect(assertGovernmentSuperAdmin(SUPER_ID)).resolves.toBeUndefined();
    await expect(assertGovernmentSuperAdmin(ADMIN_ID)).rejects.toMatchObject({ statusCode: 403 });
    await expect(assertGovernmentSuperAdmin(INACTIVE_SUPER_ID)).rejects.toMatchObject({ statusCode: 403 });
    await expect(assertGovernmentSuperAdmin(0)).rejects.toMatchObject({ statusCode: 401 });
  });

  itDb('reports sandbox readiness without leaking configuration', async () => {
    const readiness = await getGovProviderReadiness(SUPER_ID);
    expect(readiness).toEqual({
      provider: 'REMITA',
      environment: 'SANDBOX',
      configured: false,
      productionEnabled: false,
    });
    await expect(getGovProviderReadiness(ADMIN_ID)).rejects.toMatchObject({ statusCode: 403 });
  });

  itDb('refuses to sync when no provider is configured', async () => {
    const error = await syncGovernmentCatalogue(SUPER_ID, null).catch((caught) => caught);
    expect(errOf(error)).toMatchObject({ statusCode: 503, code: 'PROVIDER_NOT_CONFIGURED' });
  });

  itDb('syncs the fixture catalogue with SYNCED provenance and fail-closed statuses', async () => {
    const provider = new FixtureGovProvider(fixtureSyncCatalogue());
    const result = await syncGovernmentCatalogue(SUPER_ID, provider);
    expect(result.agenciesUpserted).toBe(2);
    expect(result.servicesUpserted).toBe(1);
    expect(result.fieldsUpserted).toBe(2);

    const agency = await prisma.governmentAgency.findUnique({
      where: { provider_provider_code: { provider: 'REMITA', provider_code: 'TEST-SYNC-FED' } },
      include: { services: { include: { fields: { orderBy: { sort_order: 'asc' } } } } },
    });
    expect(agency?.source).toBe('SYNCED');
    expect(agency?.status).toBe('AVAILABLE');
    expect(agency?.provider_status).toBe('ACTIVE');
    expect(agency?.last_synced_at).not.toBeNull();
    expect(agency?.services[0]?.provider_service_code).toBe('TEST-SYNC-FED-SVC');
    expect(agency?.services[0]?.fields.map((field) => field.field_key)).toEqual(['payer_name', 'tax_id']);

    const stateAgency = await prisma.governmentAgency.findUnique({
      where: { provider_provider_code: { provider: 'REMITA', provider_code: 'TEST-SYNC-STATE' } },
    });
    // UNKNOWN remote status persisted fail-closed.
    expect(stateAgency?.status).toBe('UNAVAILABLE');
    expect(stateAgency?.provider_status).toBe('SOMETHING_NEW');
  });

  itDb('re-sync is idempotent and replaces fields in place', async () => {
    const mutated: GovCataloguePayload = fixtureSyncCatalogue();
    const service = mutated.agencies[0]!.services[0]!;
    service.fields = [
      { key: 'payer_name', label: 'Legal payer name', type: 'TEXT', required: true, helpText: null, options: null, sortOrder: 1 },
    ];
    const provider = new FixtureGovProvider(mutated);

    const first = await syncGovernmentCatalogue(SUPER_ID, provider);
    const second = await syncGovernmentCatalogue(SUPER_ID, provider);
    expect(first.servicesUpserted).toBe(1);
    expect(second.servicesUpserted).toBe(1);

    expect(await prisma.governmentAgency.count({ where: { provider_code: { startsWith: 'TEST-SYNC-' } } })).toBe(2);
    expect(await prisma.governmentService.count({ where: { provider_service_code: { startsWith: 'TEST-SYNC-' } } })).toBe(1);

    const synced = await prisma.governmentService.findFirst({
      where: { provider_service_code: 'TEST-SYNC-FED-SVC' },
      include: { fields: true },
    });
    expect(synced?.fields).toHaveLength(1);
    expect(synced?.fields[0]?.label).toBe('Legal payer name');
  });
});
