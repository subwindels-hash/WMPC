import { afterAll, beforeAll, expect } from 'vitest';
import { describeDb, itDb, tenantPrisma } from './dbGate.js';
import {
  getGovernmentService,
  getGovProviderState,
  listGovernmentAgencies,
  listGovernmentCategories,
  listGovernmentServices,
} from '../src/services/governmentCatalogue.service.js';

/**
 * Government Services & Payments — Slice 1 catalogue read model against
 * real PostgreSQL (issue #225). The catalogue tables are platform-global
 * (no tenant_id, no RLS), so plain Prisma writes are safe here; the suite
 * seeds its own rows under TEST-GOV codes and removes them afterwards.
 *
 * Core assertions: availability stays UNAVAILABLE until agency + service +
 * active provider configuration all line up (fail-closed), then flips;
 * filters and field ordering behave; unknown ids return null.
 */
const prisma = tenantPrisma();

const AGENCY_CODE = 'TEST-GOV-AGENCY-1';
const SERVICE_CODE = 'TEST-GOV-SERVICE-1';
const HUGE_ID = 2_147_483_647;

let agencyId = 0;
let serviceId = 0;
let priorConfig: { id: number; is_active: boolean; status: string } | null = null;
let priorEnv: string | undefined;

async function cleanupFixtures() {
  await prisma.governmentService.deleteMany({ where: { provider_service_code: SERVICE_CODE } });
  await prisma.governmentAgency.deleteMany({ where: { provider_code: AGENCY_CODE } });
}

describeDb('government catalogue — real PostgreSQL', () => {
  beforeAll(async () => {
    priorEnv = process.env.WMPC_GOV_PAYMENTS_ENVIRONMENT;
    delete process.env.WMPC_GOV_PAYMENTS_ENVIRONMENT;

    await cleanupFixtures();
    priorConfig = await prisma.governmentProviderConfiguration.findFirst({
      where: { provider: 'REMITA', environment: 'SANDBOX' },
      select: { id: true, is_active: true, status: true },
    });
    await prisma.governmentProviderConfiguration.deleteMany({
      where: { provider: 'REMITA', environment: 'SANDBOX' },
    });

    const agency = await prisma.governmentAgency.create({
      data: {
        provider: 'REMITA',
        provider_code: AGENCY_CODE,
        name: 'Test State Revenue Service',
        level: 'STATE',
        state_code: 'LAGOS',
        status: 'AVAILABLE',
        source: 'ADMIN_MANAGED',
      },
    });
    agencyId = agency.id;

    const service = await prisma.governmentService.create({
      data: {
        agency_id: agency.id,
        provider: 'REMITA',
        provider_service_code: SERVICE_CODE,
        name: 'Test premises levy',
        description: 'Fixture service for catalogue tests',
        amount: '1250.50',
        currency: 'NGN',
        status: 'AVAILABLE',
        source: 'ADMIN_MANAGED',
      },
    });
    serviceId = service.id;

    await prisma.governmentServiceField.createMany({
      data: [
        { service_id: service.id, field_key: 'taxpayer_name', label: 'Taxpayer name', field_type: 'TEXT', required: true, sort_order: 2 },
        { service_id: service.id, field_key: 'premises_address', label: 'Premises address', field_type: 'TEXT', required: true, sort_order: 1 },
      ],
    });

    await prisma.governmentProviderConfiguration.create({
      data: { provider: 'REMITA', environment: 'SANDBOX', is_active: false, status: 'SANDBOX_READY' },
    });
  });

  afterAll(async () => {
    await cleanupFixtures();
    await prisma.governmentProviderConfiguration.deleteMany({
      where: { provider: 'REMITA', environment: 'SANDBOX' },
    });
    if (priorConfig) {
      await prisma.governmentProviderConfiguration.create({
        data: {
          provider: 'REMITA',
          environment: 'SANDBOX',
          is_active: priorConfig.is_active,
          status: priorConfig.status,
        },
      });
    }
    if (priorEnv === undefined) delete process.env.WMPC_GOV_PAYMENTS_ENVIRONMENT;
    else process.env.WMPC_GOV_PAYMENTS_ENVIRONMENT = priorEnv;
  });

  itDb('fails closed while the provider configuration is inactive', async () => {
    const state = await getGovProviderState();
    expect(state).toMatchObject({ configured: true, active: false, environment: 'SANDBOX' });

    const page = await listGovernmentServices({ agencyId });
    expect(page.total).toBe(1);
    expect(page.providerActive).toBe(false);
    expect(page.items[0]?.availability).toBe('UNAVAILABLE');
    expect(page.items[0]?.agency.stateCode).toBe('LAGOS');
    expect(Number(page.items[0]?.amount)).toBeCloseTo(1250.5);

    const agencies = await listGovernmentAgencies({ level: 'STATE', state: 'LAGOS' });
    const mine = agencies.find((agency) => agency.id === agencyId);
    expect(mine?.serviceCount).toBe(1);
    expect(mine?.availableServiceCount).toBe(0);
  });

  itDb('returns service detail with fields in provider order', async () => {
    const detail = await getGovernmentService(serviceId);
    expect(detail?.id).toBe(serviceId);
    expect(detail?.availability).toBe('UNAVAILABLE');
    expect(detail?.fields.map((field) => field.key)).toEqual(['premises_address', 'taxpayer_name']);
    expect(detail?.fields[0]?.required).toBe(true);
  });

  itDb('returns null for an unknown service id', async () => {
    expect(await getGovernmentService(HUGE_ID)).toBeNull();
  });

  itDb('searches services by name fragment', async () => {
    const page = await listGovernmentServices({ agencyId, query: 'premises' });
    expect(page.total).toBe(1);
    const none = await listGovernmentServices({ agencyId, query: 'zzz-no-match' });
    expect(none.total).toBe(0);
  });

  itDb('flips availability only after the provider configuration is activated', async () => {
    const before = await listGovernmentCategories();
    const stateBefore = before.levels.find((entry) => entry.level === 'STATE')?.availableServices ?? 0;

    await prisma.governmentProviderConfiguration.updateMany({
      where: { provider: 'REMITA', environment: 'SANDBOX' },
      data: { is_active: true },
    });

    const state = await getGovProviderState();
    expect(state.active).toBe(true);

    const page = await listGovernmentServices({ agencyId });
    expect(page.items[0]?.availability).toBe('AVAILABLE');
    expect(page.providerActive).toBe(true);

    const detail = await getGovernmentService(serviceId);
    expect(detail?.availability).toBe('AVAILABLE');

    const after = await listGovernmentCategories();
    const stateAfter = after.levels.find((entry) => entry.level === 'STATE')?.availableServices ?? 0;
    expect(stateAfter).toBe(stateBefore + 1);
  });
});
