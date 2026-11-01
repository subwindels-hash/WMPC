// ============================================================
// WMPC Flight Platform — supplier registry, credentials, coverage
//
// Responsibilities:
//   · the supplier catalogue (DB row + adapter registry agreement);
//   · encrypted, write-only credential storage/rotation;
//   · enabling/disabling with hard guards (no credentials → no enable;
//     sandbox → test only; live → contract probe required);
//   · health probes and per-airline coverage verification with
//     evidence, so "Air Peace is supported by X" is a recorded fact
//     rather than a marketing claim;
//   · building the per-call SupplierContext (decrypted credentials
//     stay inside this service and the adapter call).
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import {
  credentialDescriptors,
  mergeCredentialUpdate,
  openFlightCredentials,
  sealFlightCredentials,
} from './credentials.js';
import { getAdapter, SUPPLIER_CATALOGUE, TARGET_AIRLINES, FLIGHT_ADAPTERS } from './providers/index.js';
import { BOOTSTRAP_AIRPORTS, AIRLINE_PROFILE_BOOTSTRAP, logoFor } from './catalogueData.js';
import type { FlightSearchQuery, SupplierContext } from './types.js';

const prisma = new PrismaClient(prismaClientOptions());

/** Platform-level context: suppliers/airports/coverage are global configuration. */
export function flightPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'flights.supplier.platform',
    requestId: undefined,
  };
}

export function sandboxSuppliersAllowed(): boolean {
  return process.env.NODE_ENV === 'test' || process.env.FLIGHT_ALLOW_SANDBOX === 'true';
}

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
}

export interface SupplierPublic {
  id: number;
  code: string;
  name: string;
  kind: string;
  status: string;
  environment: string;
  baseUrl: string | null;
  priority: number;
  timeoutMs: number;
  capabilities: Record<string, unknown>;
  supportedCurrencies: string[];
  commissionPercent: number;
  markupPercent: number;
  markupFixed: number;
  isEnabled: boolean;
  contractVerifiedAt: string | null;
  lastHealthAt: string | null;
  lastHealthStatus: string | null;
  lastHealthLatencyMs: number | null;
  lastError: string | null;
  notes: string | null;
  credentialsConfigured: boolean;
  credentialsUpdatedAt: string | null;
  credentialFields: Array<{ name: string; label: string; required: boolean; secret: boolean; placeholder?: string }>;
  credentialMask: Array<{ name: string; masked: string; updatedAt: string }>;
  coverage: Array<{ airlineCode: string; airlineName: string; status: string; domestic: boolean; international: boolean; verifiedAt: string | null }>;
  airlineBookingReady: string[];
}

async function toPublic(row: {
  id: number;
  code: string;
  name: string;
  kind: string;
  status: string;
  environment: string;
  base_url: string | null;
  priority: number;
  timeout_ms: number;
  capabilities: Prisma.JsonValue;
  supported_currencies: Prisma.JsonValue;
  commission_percent: Prisma.Decimal;
  markup_percent: Prisma.Decimal;
  markup_fixed: Prisma.Decimal;
  is_enabled: boolean;
  contract_verified_at: Date | null;
  last_health_at: Date | null;
  last_health_status: string | null;
  last_health_latency_ms: number | null;
  last_error: string | null;
  notes: string | null;
}, secret?: { encrypted_bundle: string; field_names: Prisma.JsonValue; updated_at: Date } | null, coverage: Array<{
  airline_code: string;
  airline_name: string;
  coverage_status: string;
  domestic: boolean;
  international: boolean;
  verified_at: Date | null;
}> = []): Promise<SupplierPublic> {
  const adapter = FLIGHT_ADAPTERS[row.code];
  let mask: Array<{ name: string; masked: string; updatedAt: string }> = [];
  let configured = false;
  if (secret?.encrypted_bundle) {
    try {
      const opened = openFlightCredentials(secret.encrypted_bundle);
      configured = Object.keys(opened).length > 0;
      const stored = Array.isArray(secret.field_names) ? (secret.field_names as Array<{ name: string; masked: string; updatedAt: string }>) : [];
      mask = stored.length ? stored : credentialDescriptors(opened, secret.updated_at.toISOString());
    } catch {
      configured = false;
      mask = [];
    }
  }
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind,
    status: row.status,
    environment: row.environment,
    baseUrl: row.base_url,
    priority: row.priority,
    timeoutMs: row.timeout_ms,
    capabilities: (row.capabilities ?? {}) as Record<string, unknown>,
    supportedCurrencies: Array.isArray(row.supported_currencies) ? (row.supported_currencies as string[]) : [],
    commissionPercent: Number(row.commission_percent),
    markupPercent: Number(row.markup_percent),
    markupFixed: Number(row.markup_fixed),
    isEnabled: row.is_enabled,
    contractVerifiedAt: row.contract_verified_at?.toISOString() ?? null,
    lastHealthAt: row.last_health_at?.toISOString() ?? null,
    lastHealthStatus: row.last_health_status,
    lastHealthLatencyMs: row.last_health_latency_ms,
    lastError: row.last_error,
    notes: row.notes,
    credentialsConfigured: configured,
    credentialsUpdatedAt: secret?.updated_at?.toISOString() ?? null,
    credentialFields: adapter?.credentialFields ?? [],
    credentialMask: mask,
    coverage: coverage.map((c) => ({
      airlineCode: c.airline_code,
      airlineName: c.airline_name,
      status: c.coverage_status,
      domestic: c.domestic,
      international: c.international,
      verifiedAt: c.verified_at?.toISOString() ?? null,
    })),
    airlineBookingReady: coverage
      .filter((c) => c.coverage_status === 'VERIFIED' || c.coverage_status === 'CONTRACT_ONLY')
      .map((c) => c.airline_code),
  };
}

/**
 * Idempotently ensure the supplier catalogue, airline profiles, airport list
 * and coverage beliefs exist. Safe to call on every search/admin read.
 */
export async function ensureFlightCatalogue(): Promise<void> {
  await withTenantContext(flightPlatformContext(), async (db) => {
    const existingSuppliers = new Set(
      (await db.flightSupplier.findMany({ select: { code: true } })).map((row) => row.code),
    );
    for (const supplier of SUPPLIER_CATALOGUE) {
      if (existingSuppliers.has(supplier.code)) continue;
      await db.flightSupplier.create({
        data: withTenantId({
          code: supplier.code,
          name: supplier.name,
          kind: supplier.kind,
          status: supplier.code === 'SANDBOX' ? 'DISABLED' : 'PENDING_CREDENTIALS',
          // Primary by default, but PENDING_CREDENTIALS is excluded from search.
          // Optional TripGic products have separate, default-off switches.
          is_enabled: supplier.code === 'TRIPGIC',
          environment: 'sandbox',
          base_url: supplier.baseUrl,
          priority: supplier.priority,
          timeout_ms: supplier.timeoutMs,
          capabilities: json(supplier.capabilities),
          supported_currencies: json(supplier.supportedCurrencies),
          notes: supplier.notes,
        }),
      }).catch(() => undefined);
    }

    const airportCount = await db.flightAirport.count();
    if (airportCount === 0) {
      for (const airport of BOOTSTRAP_AIRPORTS) {
        await db.flightAirport.create({
          data: withTenantId({
            code: airport.code,
            name: airport.name,
            city: airport.city,
            country_code: airport.countryCode,
            timezone: airport.timezone,
            is_domestic_ng: airport.domestic,
          }),
        }).catch(() => undefined);
      }
    }

    const existingAirlines = new Set(
      (await db.flightAirlineProfile.findMany({ select: { iata_code: true } })).map((row) => row.iata_code),
    );
    for (const airline of AIRLINE_PROFILE_BOOTSTRAP) {
      if (existingAirlines.has(airline.iata)) continue;
      await db.flightAirlineProfile.create({
        data: withTenantId({
          iata_code: airline.iata,
          icao_code: airline.icao,
          name: airline.name,
          country_code: airline.country,
          logo_url: logoFor(airline.iata),
          is_domestic_ng: airline.domestic,
        }),
      }).catch(() => undefined);
    }

    const suppliers = await db.flightSupplier.findMany({ select: { id: true, code: true } });
    for (const supplier of suppliers) {
      const existing = new Set(
        (await db.flightSupplierAirline.findMany({ where: { supplier_id: supplier.id }, select: { airline_code: true } }))
          .map((row) => row.airline_code),
      );
      for (const airline of TARGET_AIRLINES) {
        if (existing.has(airline.code)) continue;
        await db.flightSupplierAirline.create({
          data: withTenantId({
            supplier_id: supplier.id,
            airline_code: airline.code,
            airline_name: airline.name,
            domestic: airline.domestic,
            international: airline.international,
            coverage_status: 'UNVERIFIED',
          }),
        }).catch(() => undefined);
      }
    }
  });
}

export async function listSuppliers(): Promise<SupplierPublic[]> {
  await ensureFlightCatalogue();
  return withTenantContext(flightPlatformContext(), async (db) => {
    const rows = await db.flightSupplier.findMany({
      include: {
        secret: true,
        airlines: { orderBy: { airline_code: 'asc' } },
      },
      orderBy: [{ priority: 'asc' }, { name: 'asc' }],
    });
    return Promise.all(rows.map((row) => toPublic(row, row.secret, row.airlines)));
  });
}

export async function getSupplierByCode(code: string) {
  await ensureFlightCatalogue();
  const supplier = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplier.findUnique({
      where: { code: String(code).toUpperCase() },
      include: { secret: true, airlines: true },
    }),
  );
  if (!supplier) throw createError(404, 'SUPPLIER_NOT_FOUND', `Unknown flight supplier: ${code}`);
  return supplier;
}

export async function getSupplierPublic(code: string): Promise<SupplierPublic> {
  const supplier = await getSupplierByCode(code);
  return toPublic(supplier, supplier.secret, supplier.airlines);
}

/**
 * Build the adapter context for a supplier. Credentials are decrypted here and
 * only here; the returned object never leaves the supplier/booking service.
 */
export async function buildSupplierContext(
  code: string,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<SupplierContext> {
  const supplier = await getSupplierByCode(code);
  if (supplier.code !== 'SANDBOX' && !supplier.is_enabled) {
    throw createError(409, 'SUPPLIER_DISABLED', `${supplier.name} is disabled`);
  }
  if (supplier.code === 'SANDBOX' && !sandboxSuppliersAllowed()) {
    throw createError(403, 'SANDBOX_SUPPLIER_FORBIDDEN', 'The contract sandbox supplier is test-only');
  }
  const credentials = supplier.secret?.encrypted_bundle
    ? openFlightCredentials(supplier.secret.encrypted_bundle)
    : {};
  if (supplier.code !== 'SANDBOX') {
    const adapter = getAdapter(supplier.code);
    const missing = adapter.credentialFields
      .filter((field) => field.required && !credentials[field.name])
      .map((field) => field.name);
    if (missing.length) {
      throw createError(409, 'SUPPLIER_NOT_CONFIGURED', `${supplier.name} is missing credentials: ${missing.join(', ')}`);
    }
  }
  return {
    supplier: {
      id: supplier.id,
      code: supplier.code,
      name: supplier.name,
      environment: supplier.environment,
      baseUrl: supplier.base_url,
      timeoutMs: supplier.timeout_ms,
      capabilities: (supplier.capabilities ?? {}) as Record<string, unknown>,
    },
    credentials,
    fetchImpl: options.fetchImpl,
  };
}

export interface SupplierUpdateInput {
  name?: string;
  environment?: 'sandbox' | 'live';
  status?: string;
  isEnabled?: boolean;
  baseUrl?: string | null;
  priority?: number;
  timeoutMs?: number;
  commissionPercent?: number;
  markupPercent?: number;
  markupFixed?: number;
  notes?: string;
  capabilities?: Record<string, unknown>;
}

const ALLOWED_STATUS = new Set(['PENDING_CREDENTIALS', 'SANDBOX', 'LIVE', 'DISABLED', 'ERROR']);

export async function updateSupplier(adminId: number, code: string, input: SupplierUpdateInput): Promise<SupplierPublic> {
  const supplier = await getSupplierByCode(code);
  const adapter = getAdapter(supplier.code);
  if (supplier.code === 'TRIPGIC') {
    const { assertTripGicSuperAdmin, setTripGicServiceEnabled } = await import('../tripgic/store.js');
    await assertTripGicSuperAdmin(adminId);
    if (Object.keys(input).some((key) => key !== 'isEnabled')) {
      throw createError(409, 'USE_TRIPGIC_ADMIN', 'Manage TripGic environment, credentials and policy in Super Admin → TripGic API');
    }
    if (input.isEnabled !== undefined) await setTripGicServiceEnabled(adminId, 'FLIGHTS', input.isEnabled);
    return getSupplierPublic(code);
  }

  if (input.priority !== undefined && (!Number.isInteger(input.priority) || input.priority < 0 || input.priority > 1000)) {
    throw createError(400, 'INVALID_PRIORITY', 'priority must be an integer between 0 and 1000');
  }
  if (input.timeoutMs !== undefined && (!Number.isInteger(input.timeoutMs) || input.timeoutMs < 1000 || input.timeoutMs > 120000)) {
    throw createError(400, 'INVALID_TIMEOUT', 'timeoutMs must be between 1000 and 120000');
  }
  for (const [key, value] of Object.entries({
    commissionPercent: input.commissionPercent,
    markupPercent: input.markupPercent,
    markupFixed: input.markupFixed,
  })) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 100)) {
      throw createError(400, 'INVALID_MARKUP', `${key} must be a non-negative number (percent values ≤ 100)`);
    }
  }
  if (input.status && !ALLOWED_STATUS.has(input.status)) {
    throw createError(400, 'INVALID_STATUS', `Unsupported supplier status: ${input.status}`);
  }
  if (input.isEnabled === true) {
    if (supplier.code === 'SANDBOX' && !sandboxSuppliersAllowed()) {
      throw createError(403, 'SANDBOX_SUPPLIER_FORBIDDEN', 'The contract sandbox can only be enabled in test/local environments');
    }
    if (supplier.code !== 'SANDBOX') {
      if (!supplier.secret?.encrypted_bundle) {
        throw createError(409, 'SUPPLIER_NOT_CONFIGURED', 'Add credentials before enabling a supplier');
      }
      const credentials = openFlightCredentials(supplier.secret.encrypted_bundle);
      const missing = adapter.credentialFields
        .filter((field) => field.required && !credentials[field.name])
        .map((field) => field.name);
      if (missing.length) {
        throw createError(409, 'SUPPLIER_NOT_CONFIGURED', `Missing required credentials: ${missing.join(', ')}`);
      }
      const environment = input.environment ?? supplier.environment;
      if (environment === 'live' && !supplier.contract_verified_at) {
        throw createError(409, 'SUPPLIER_NOT_VERIFIED', 'Live enablement requires a successful coverage probe (verify the supplier first)');
      }
    }
  }

  const updated = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplier.update({
      where: { id: supplier.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.environment !== undefined ? { environment: input.environment } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.isEnabled !== undefined ? { is_enabled: input.isEnabled } : {}),
        ...(input.baseUrl !== undefined ? { base_url: input.baseUrl } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.timeoutMs !== undefined ? { timeout_ms: input.timeoutMs } : {}),
        ...(input.commissionPercent !== undefined ? { commission_percent: input.commissionPercent } : {}),
        ...(input.markupPercent !== undefined ? { markup_percent: input.markupPercent } : {}),
        ...(input.markupFixed !== undefined ? { markup_fixed: input.markupFixed } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.capabilities !== undefined ? { capabilities: json(input.capabilities) } : {}),
        ...(input.isEnabled === false ? { last_error: null } : {}),
      },
      include: { secret: true, airlines: true },
    }),
  );

  await recordAdminAudit(adminId, input.isEnabled === false ? 'FLIGHT_SUPPLIER_DISABLE' : 'FLIGHT_SUPPLIER_UPDATE', 'flight_supplier', supplier.id, {
    code: supplier.code,
    fields: Object.keys(input),
    isEnabled: updated.is_enabled,
    environment: updated.environment,
  });
  return toPublic(updated, updated.secret, updated.airlines);
}

/**
 * Write-only credential storage. `null` clears a field; omitted keeps it.
 * Returns masked descriptors only — never the secret.
 */
export async function saveSupplierCredentials(
  adminId: number,
  code: string,
  update: Record<string, unknown>,
): Promise<SupplierPublic> {
  const supplier = await getSupplierByCode(code);
  if (supplier.code === 'TRIPGIC') {
    const { saveTripGicCredentials } = await import('../tripgic/admin.service.js');
    await saveTripGicCredentials(adminId, supplier.environment as 'sandbox' | 'live', update);
    return getSupplierPublic(code);
  }
  const adapter = getAdapter(supplier.code);
  const existing = supplier.secret?.encrypted_bundle
    ? openFlightCredentials(supplier.secret.encrypted_bundle)
    : {};
  const merged = mergeCredentialUpdate(existing, update ?? {});

  const unknown = Object.keys(update ?? {}).filter((key) => !adapter.credentialFields.some((field) => field.name === key));
  if (unknown.length) {
    throw createError(400, 'UNKNOWN_CREDENTIAL_FIELD', `Unknown credential field(s): ${unknown.join(', ')}`);
  }
  const missing = adapter.credentialFields.filter((field) => field.required && !merged[field.name]).map((field) => field.name);
  if (missing.length) {
    throw createError(400, 'MISSING_CREDENTIALS', `Missing required field(s): ${missing.join(', ')}`);
  }

  const envelope = sealFlightCredentials(merged);
  const descriptors = credentialDescriptors(merged, new Date().toISOString());
  const nextStatus = supplier.status === 'PENDING_CREDENTIALS' || supplier.status === 'ERROR'
    ? (supplier.environment === 'live' ? 'LIVE' : 'SANDBOX')
    : supplier.status;

  const updated = await withTenantContext(flightPlatformContext(), async (db) => {
    await db.flightSupplierSecret.upsert({
      where: { supplier_id: supplier.id },
      create: withTenantId({
        supplier_id: supplier.id,
        encrypted_bundle: envelope,
        key_version: 'v1',
        field_names: json(descriptors),
        rotated_at: new Date(),
        rotated_by: adminId,
      }),
      update: {
        encrypted_bundle: envelope,
        field_names: json(descriptors),
        rotated_at: new Date(),
        rotated_by: adminId,
        key_version: 'v1',
      },
    });
    return db.flightSupplier.update({
      where: { id: supplier.id },
      data: {
        status: nextStatus,
        last_error: null,
        // A credential change invalidates the previous contract verification.
        contract_verified_at: null,
        contract_verified_by: null,
      },
      include: { secret: true, airlines: true },
    });
  });

  await recordAdminAudit(adminId, 'FLIGHT_SUPPLIER_CREDENTIALS_SAVED', 'flight_supplier', supplier.id, {
    code: supplier.code,
    fields: descriptors.map((descriptor) => descriptor.name),
  });
  return toPublic(updated, updated.secret, updated.airlines);
}

export interface HealthResult {
  ok: boolean;
  latencyMs: number;
  detail?: string;
  checkedAt: string;
}

export async function testSupplierConnection(adminId: number | null, code: string): Promise<HealthResult> {
  if (code.toUpperCase() === 'TRIPGIC') {
    if (!adminId) throw createError(401, 'UNAUTHORIZED', 'A Super Admin actor is required for TripGic connection tests');
    const { testTripGicConnection } = await import('../tripgic/admin.service.js');
    return testTripGicConnection(adminId, 'FLIGHTS');
  }
  const ctx = await buildSupplierContext(code, { fetchImpl: undefined });
  const adapter = getAdapter(ctx.supplier.code);
  const result = await adapter.health(ctx);
  const checkedAt = new Date().toISOString();
  await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplier.update({
      where: { id: ctx.supplier.id },
      data: {
        last_health_at: new Date(checkedAt),
        last_health_status: result.ok ? 'OK' : 'FAILED',
        last_health_latency_ms: result.latencyMs,
        last_error: result.ok ? null : (result.detail ?? 'health check failed').slice(0, 500),
        status: result.ok ? (supplierStatusForHealth(ctx.supplier.environment)) : 'ERROR',
      },
    }),
  );
  if (adminId) {
    await recordAdminAudit(adminId, 'FLIGHT_SUPPLIER_HEALTH_CHECK', 'flight_supplier', ctx.supplier.id, {
      code: ctx.supplier.code, ok: result.ok, latencyMs: result.latencyMs,
    });
  }
  return { ...result, checkedAt };
}

function supplierStatusForHealth(environment: string): string {
  return environment === 'live' ? 'LIVE' : 'SANDBOX';
}

export interface CoverageProbeResult {
  airlineCode: string;
  airlineName: string;
  status: 'VERIFIED' | 'UNVERIFIED' | 'UNSUPPORTED' | 'CONTRACT_ONLY';
  offerCount: number;
  cheapest?: { total: number; currency: string; airlineCode: string; flightNumber: string } | null;
  error?: string;
  checkedAt: string;
}

const PROBE_ROUTES: Record<string, { origin: string; destination: string; international: boolean }> = {
  P4: { origin: 'LOS', destination: 'ABV', international: false },
  QI: { origin: 'LOS', destination: 'ABV', international: false },
  U5: { origin: 'LOS', destination: 'ABV', international: false },
  AJ: { origin: 'LOS', destination: 'ABV', international: false },
  EK: { origin: 'LOS', destination: 'DXB', international: true },
  QR: { origin: 'LOS', destination: 'DOH', international: true },
  TK: { origin: 'LOS', destination: 'IST', international: true },
  ET: { origin: 'LOS', destination: 'ADD', international: true },
};

/**
 * Prove (or disprove) coverage for the target airlines by running a real
 * search per airline through the supplier adapter and recording the evidence.
 *
 * Distinguishes:
 *   VERIFIED       — the supplier returned that airline's bookable inventory
 *   UNSUPPORTED    — the search succeeded but returned nothing for the airline
 *   UNVERIFIED     — the probe could not complete (auth, timeout, contract gap)
 *   CONTRACT_ONLY  — the deterministic test sandbox (never real inventory)
 */
export async function probeSupplierCoverage(
  adminId: number | null,
  code: string,
  options: {
    fetchImpl?: typeof fetch;
    airlineCodes?: string[];
    departureDate?: string;
  } = {},
): Promise<{ supplierCode: string; environment: string; results: CoverageProbeResult[] }> {
  const supplier = await getSupplierByCode(code);
  if (supplier.code === 'TRIPGIC') {
    throw createError(503, 'TRIPGIC_CONTRACT_BLOCKED', 'Airline coverage cannot be certified until the complete TripGic inventory and booking schemas are reviewed');
  }
  const adapter = getAdapter(supplier.code);
  const ctx = await buildSupplierContext(code, { fetchImpl: options.fetchImpl });
  const airlines = TARGET_AIRLINES.filter((airline) =>
    !options.airlineCodes || options.airlineCodes.map((c) => c.toUpperCase()).includes(airline.code),
  );
  const date = options.departureDate ?? new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const results: CoverageProbeResult[] = [];

  for (const airline of airlines) {
    const route = PROBE_ROUTES[airline.code];
    if (!route) continue;
    const query: FlightSearchQuery = {
      tripType: 'ONE_WAY',
      slices: [{ origin: route.origin, destination: route.destination, date }],
      cabin: 'ECONOMY',
      adults: 1,
      children: 0,
      infants: 0,
      currency: 'NGN',
      airlineCode: airline.code,
      directOnly: false,
    };
    let result: CoverageProbeResult;
    try {
      const offers = await adapter.search(ctx, query);
      const matching = offers.filter((offer) =>
        offer.validatingAirlines.includes(airline.code)
        || offer.slices.some((slice) => slice.segments.some((segment) => segment.airlineCode === airline.code)),
      );
      const cheapest = matching
        .slice()
        .sort((a, b) => a.supplierTotal - b.supplierTotal)[0];
      const sandbox = supplier.code === 'SANDBOX';
      result = {
        airlineCode: airline.code,
        airlineName: airline.name,
        status: sandbox
          ? (matching.length ? 'CONTRACT_ONLY' : 'UNSUPPORTED')
          : matching.length ? 'VERIFIED' : 'UNSUPPORTED',
        offerCount: matching.length,
        cheapest: cheapest
          ? {
              total: cheapest.supplierTotal,
              currency: cheapest.currency,
              airlineCode: cheapest.validatingAirlines[0] ?? airline.code,
              flightNumber: cheapest.slices[0]?.segments[0]?.flightNumber ?? '',
            }
          : null,
        checkedAt: new Date().toISOString(),
      };
    } catch (error) {
      result = {
        airlineCode: airline.code,
        airlineName: airline.name,
        status: 'UNVERIFIED',
        offerCount: 0,
        cheapest: null,
        error: error instanceof Error ? error.message.slice(0, 500) : 'probe failed',
        checkedAt: new Date().toISOString(),
      };
    }
    results.push(result);

    await withTenantContext(flightPlatformContext(), async (db) => {
      const existing = await db.flightSupplierAirline.findUnique({
        where: { supplier_id_airline_code: { supplier_id: supplier.id, airline_code: airline.code } },
      });
      const evidence = {
        probe: 'flights:verify',
        route,
        departureDate: date,
        offerCount: result.offerCount,
        cheapest: result.cheapest,
        error: result.error,
        checkedAt: result.checkedAt,
      };
      if (existing) {
        await db.flightSupplierAirline.update({
          where: { id: existing.id },
          data: {
            coverage_status: result.status,
            evidence: json(evidence),
            verified_at: result.status === 'VERIFIED' || result.status === 'CONTRACT_ONLY' ? new Date() : null,
          },
        });
      } else {
        await db.flightSupplierAirline.create({
          data: withTenantId({
            supplier_id: supplier.id,
            airline_code: airline.code,
            airline_name: airline.name,
            domestic: airline.domestic,
            international: airline.international,
            coverage_status: result.status,
            evidence: json(evidence),
            verified_at: result.status === 'VERIFIED' || result.status === 'CONTRACT_ONLY' ? new Date() : null,
          }),
        });
      }
    });
  }

  const verifiedAny = results.some((result) => result.status === 'VERIFIED' || result.status === 'CONTRACT_ONLY');
  await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplier.update({
      where: { id: supplier.id },
      data: {
        contract_verified_at: verifiedAny ? new Date() : null,
        contract_verified_by: verifiedAny ? adminId : null,
      },
    }),
  );

  if (adminId) {
    await recordAdminAudit(adminId, 'FLIGHT_SUPPLIER_COVERAGE_PROBE', 'flight_supplier', supplier.id, {
      code: supplier.code,
      results: results.map((result) => ({ airline: result.airlineCode, status: result.status, offers: result.offerCount })),
    });
  }

  return { supplierCode: supplier.code, environment: supplier.environment, results };
}

export interface EligibleSupplier {
  id: number;
  code: string;
  name: string;
  timeoutMs: number;
  priority: number;
  environment: string;
}

/**
 * Suppliers that may serve a search. `airlineCode` narrows to suppliers whose
 * coverage row for that airline is not UNSUPPORTED.
 */
export async function eligibleSuppliers(filter: {
  category: 'DOMESTIC' | 'INTERNATIONAL';
  airlineCode?: string;
}): Promise<EligibleSupplier[]> {
  await ensureFlightCatalogue();
  const rows = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplier.findMany({
      where: { is_enabled: true, status: { in: ['SANDBOX', 'LIVE'] } },
      include: { airlines: true },
      orderBy: [{ priority: 'asc' }, { id: 'asc' }],
    }),
  );
  return rows.filter((row) => {
    if (row.code === 'SANDBOX' && !sandboxSuppliersAllowed()) return false;
    const caps = (row.capabilities ?? {}) as Record<string, unknown>;
    const capabilityKey = filter.category === 'DOMESTIC' ? 'domestic' : 'international';
    if (caps[capabilityKey] === false) return false;
    if (filter.airlineCode) {
      const coverage = row.airlines.find((airline) => airline.airline_code === filter.airlineCode);
      if (coverage && coverage.coverage_status === 'UNSUPPORTED') return false;
    }
    return true;
  }).map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    timeoutMs: row.timeout_ms,
    priority: row.priority,
    environment: row.environment,
  }));
}

/** Resolve the supplier row for a booking without exposing credentials. */
export async function getSupplierById(id: number) {
  const supplier = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplier.findUnique({ where: { id }, include: { secret: true } }),
  );
  if (!supplier) throw createError(404, 'SUPPLIER_NOT_FOUND', 'Flight supplier not found');
  return supplier;
}

export { getServiceContext };
