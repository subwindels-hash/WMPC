import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TRIPGIC_SERVICES, OPTIONAL_TRIPGIC_SERVICES, EXECUTABLE_OPERATIONS,
  contractBlockers, documentedPaths, isTripGicServiceKey, serviceAvailability,
} from '../src/services/tripgic/registry.js';
import { redactedRequestSummary, redactedResponseSummary, tripgicRequest, requireTrackingId } from '../src/services/tripgic/transport.js';
import { validateBaseUrl, mergeCredentials, credentialsComplete, environmentBundle, readEnvironmentCredentials } from '../src/services/tripgic/store.js';
import { sealFlightCredentials } from '../src/services/flights/credentials.js';
import { tripgicAdapter, tripgicSearchBody } from '../src/services/flights/providers/tripgic.js';
import type { SupplierContext } from '../src/services/flights/types.js';

const store = vi.hoisted(() => ({
  enabled: true,
  logs: [] as Array<Record<string, unknown>>,
  updates: [] as Array<Record<string, unknown>>,
}));
const http = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock('../src/services/tripgic/store.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/tripgic/store.js')>();
  return {
    ...actual,
    isTripGicServiceEnabled: vi.fn(async () => store.enabled),
    withTenantContext: vi.fn(async (_ctx: unknown, fn: (db: unknown) => unknown) => fn({})),
    withTenantId: vi.fn((data: Record<string, unknown>) => ({ tenant_id: null, ...data })),
    tripgicPrisma: {
      tripGicApiLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: store.logs.length + 1, ...data };
          store.logs.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          store.updates.push({ id: where.id, ...data });
          return { id: where.id, ...data };
        }),
      },
    },
  };
});
vi.mock('../src/services/gateways/providerHttp.js', () => ({ providerFetch: http.fetch }));
vi.mock('../src/config/database.js', () => ({ withFreshTenantContext: vi.fn(async (_ctx: unknown, fn: (db: unknown) => unknown) => fn({})) }));

function ctx(): SupplierContext {
  return {
    supplier: { id: 1, code: 'TRIPGIC', name: 'TripGic', environment: 'sandbox', baseUrl: 'https://sandbox.api.tripgic.com/v1', timeoutMs: 5000, capabilities: {} },
    credentials: { baseUrl: 'https://sandbox.api.tripgic.com/v1', partnerId: 'partner', apikey: 'SECRET_KEY_VALUE', secretecode: 'SECRET_CODE_VALUE' },
  };
}
const body = { journey_type: 'OneWay', partner_id: 'partner', segment: [{ departure_airport: 'LOS' }], travelers_adult: 1 };
function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  store.enabled = true;
  store.logs.length = 0;
  store.updates.length = 0;
  http.fetch.mockReset();
});

describe('TripGic registry and independent service gates', () => {
  it('registers exactly the 12 advertised services; only flight aggregation is primary/default-on', () => {
    expect(TRIPGIC_SERVICES).toHaveLength(12);
    expect(OPTIONAL_TRIPGIC_SERVICES).toHaveLength(11);
    expect(TRIPGIC_SERVICES.filter((s) => s.defaultEnabled).map((s) => s.key)).toEqual(['FLIGHTS']);
    for (const service of OPTIONAL_TRIPGIC_SERVICES) {
      expect(service.defaultEnabled).toBe(false);
      expect(serviceAvailability(service.key, false, true).state).toBe('DISABLED');
      expect(serviceAvailability(service.key, true, false).state).toBe('NOT_CONFIGURED');
      expect(serviceAvailability(service.key, true, true).available).toBe(false);
      expect(contractBlockers(service.key).length).toBeGreaterThan(0);
    }
  });

  it.each(TRIPGIC_SERVICES.map((s) => [s.key] as const))('keeps %s fail-closed and exposes no executable booking operation', (key) => {
    expect(isTripGicServiceKey(key)).toBe(true);
    expect(serviceAvailability(key, true, true).available).toBe(false);
    const executable = Object.values(EXECUTABLE_OPERATIONS).filter((op) => op.service === key);
    if (key === 'FLIGHTS') {
      expect(executable.map((op) => op.path)).toEqual(['/flight/search', '/flight/search']);
    } else {
      expect(executable).toEqual([]);
    }
  });

  it('preserves supplier spelling/case and does not invent endpoints for undocumented products', () => {
    expect(documentedPaths('HOTELS')).toContain('/hotel/auto-suggetion');
    expect(documentedPaths('TRANSFERS')).toContain('/Transfer/Transfer Search');
    expect(documentedPaths('FLIGHTS')).toContain('/flight/Booking details');
    for (const key of ['CARS', 'LOUNGES', 'MEET_GREET', 'FAST_TRACK'] as const) expect(documentedPaths(key)).toEqual([]);
    expect(isTripGicServiceKey('cars')).toBe(false);
  });
});

describe('TripGic credential and URL safety', () => {
  it('rejects non-TripGic, insecure, credentialed or query-bearing base URLs', () => {
    for (const url of ['http://sandbox.api.tripgic.com/v1', 'https://evil.example/v1', 'https://user:pass@sandbox.api.tripgic.com/v1', 'https://sandbox.api.tripgic.com/v1?key=x', 'https://sandbox.api.tripgic.com:8443/v1']) {
      expect(() => validateBaseUrl(url)).toThrow();
    }
    expect(validateBaseUrl('https://sandbox.api.tripgic.com/v1/')).toBe('https://sandbox.api.tripgic.com/v1');
  });

  it('keeps sandbox and production bundles isolated and never treats an empty bundle as configured', () => {
    const sandbox = sealFlightCredentials({ baseUrl: 'https://sandbox.api.tripgic.com/v1', partnerId: 's', apikey: 's-key', secretecode: 's-secret' });
    const live = sealFlightCredentials({ baseUrl: 'https://api.tripgic.com/v1', partnerId: 'l', apikey: 'l-key', secretecode: 'l-secret' });
    const secret = { encrypted_bundle: sandbox, sandbox_encrypted_bundle: sandbox, live_encrypted_bundle: live };
    expect(readEnvironmentCredentials(secret, 'sandbox').apikey).toBe('s-key');
    expect(readEnvironmentCredentials(secret, 'live').apikey).toBe('l-key');
    expect(environmentBundle(secret, 'live')).toBe(live);
    expect(credentialsComplete(readEnvironmentCredentials({ encrypted_bundle: sealFlightCredentials({}), sandbox_encrypted_bundle: null, live_encrypted_bundle: null }, 'sandbox'))).toBe(false);
    expect(() => mergeCredentials({}, { unknown: 'x' })).toThrow();
    expect(() => mergeCredentials({}, { apikey: 'bad\nvalue' })).toThrow();
  });
});

describe('TripGic outbound transport', () => {
  it('makes no request and writes no supplier log when the service is disabled', async () => {
    store.enabled = false;
    await expect(tripgicRequest(ctx(), { operation: 'FLIGHT_SEARCH', body })).rejects.toMatchObject({ code: 'TRIPGIC_SERVICE_DISABLED' });
    expect(http.fetch).not.toHaveBeenCalled();
    expect(store.logs).toHaveLength(0);
  });

  it('makes no request when credentials are incomplete', async () => {
    const incomplete = ctx();
    incomplete.credentials = { partnerId: 'partner' };
    await expect(tripgicRequest(incomplete, { operation: 'FLIGHT_SEARCH', body })).rejects.toMatchObject({ code: 'SUPPLIER_NOT_CONFIGURED' });
    expect(http.fetch).not.toHaveBeenCalled();
  });

  it('refuses operations outside the certified allowlist before any network or log', async () => {
    await expect(tripgicRequest(ctx(), { operation: 'FLIGHT_BOOK' as never, body })).rejects.toMatchObject({ code: 'TRIPGIC_CONTRACT_BLOCKED' });
    expect(http.fetch).not.toHaveBeenCalled();
    expect(store.logs).toHaveLength(0);
  });

  it('sends one bounded POST, logs redacted metadata, and checks the business envelope', async () => {
    http.fetch.mockResolvedValue(jsonResponse({ status: 'success', data: { tracking_id: 'track-1', secret: 'DO_NOT_LOG' } }));
    const result = await tripgicRequest(ctx(), { operation: 'FLIGHT_SEARCH', body, actorId: 7 });
    expect(result.status).toBe('success');
    expect(http.fetch).toHaveBeenCalledTimes(1);
    const [url, init, options] = http.fetch.mock.calls[0];
    expect(url).toBe('https://sandbox.api.tripgic.com/v1/flight/search');
    expect(init.method).toBe('POST');
    expect(init.redirect).toBe('error');
    expect(init.headers.apikey).toBe('SECRET_KEY_VALUE');
    expect(options.maxAttempts).toBe(1);
    expect(options.retryable).toBe(false);
    const evidence = JSON.stringify({ logs: store.logs, updates: store.updates });
    expect(evidence).not.toContain('SECRET_KEY_VALUE');
    expect(evidence).not.toContain('SECRET_CODE_VALUE');
    expect(evidence).not.toContain('DO_NOT_LOG');
    expect(evidence).not.toContain('track-1');
    expect(store.updates.at(-1)).toMatchObject({ status: 'SUCCESS', retryable: false });
  });

  it('treats HTTP 200 with a failed envelope as failure and never retries the POST', async () => {
    http.fetch.mockResolvedValue(jsonResponse({ status: 'failed', message: 'SECRET_CODE_VALUE leaked in supplier reason' }));
    await expect(tripgicRequest(ctx(), { operation: 'CONNECTION_TEST', body })).rejects.toMatchObject({ code: 'SUPPLIER_REJECTED' });
    expect(http.fetch).toHaveBeenCalledTimes(1);
    expect(store.updates.at(-1)).toMatchObject({ status: 'FAILED', retryable: true });
    expect(JSON.stringify(store.updates)).not.toContain('SECRET_CODE_VALUE');
  });

  it('does not retry a 500 and sanitizes transport errors', async () => {
    http.fetch.mockResolvedValue(jsonResponse({ status: 'failed' }, 500));
    await expect(tripgicRequest(ctx(), { operation: 'FLIGHT_SEARCH', body })).rejects.toMatchObject({ code: 'SUPPLIER_HTTP_ERROR' });
    expect(http.fetch).toHaveBeenCalledTimes(1);
    http.fetch.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED SECRET_KEY_VALUE'), { code: 'PROVIDER_TIMEOUT', statusCode: 504 }));
    await expect(tripgicRequest(ctx(), { operation: 'FLIGHT_SEARCH', body })).rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT' });
    expect(http.fetch).toHaveBeenCalledTimes(2);
  });

  it('redacts request values and response bodies to structural metadata only', () => {
    expect(redactedRequestSummary(body)).toEqual({ fields: ['journey_type', 'partner_id', 'segment', 'travelers_adult'], segmentCount: 1 });
    expect(redactedResponseSummary({ status: 'success', data: { tracking_id: 't', passenger: 'Ada' } })).toEqual({ envelopeStatus: 'success', dataFields: ['passenger', 'tracking_id'], valuePresent: false, trackingIdPresent: true });
    expect(() => requireTrackingId({ status: 'success', data: {} })).toThrow();
  });
});

describe('TripGic flight adapter contract boundary', () => {
  it('builds only the documented one-way search body and refuses return/multi-city guessing', () => {
    const query = { tripType: 'ONE_WAY' as const, slices: [{ origin: 'LOS', destination: 'ABV', date: '2026-12-01' }], cabin: 'ECONOMY' as const, adults: 1, children: 0, infants: 0 };
    expect(tripgicSearchBody(query, 'partner')).toMatchObject({ journey_type: 'OneWay', partner_id: 'partner', travelers_adult: 1 });
    expect(() => tripgicSearchBody({ ...query, tripType: 'RETURN' }, 'partner')).toThrow();
  });

  it('never converts an unreviewed search response into bookable inventory, price or booking', async () => {
    http.fetch.mockResolvedValue(jsonResponse({ status: 'success', data: { tracking_id: 'track-1', results: [] } }));
    const query = { tripType: 'ONE_WAY' as const, slices: [{ origin: 'LOS', destination: 'ABV', date: '2026-12-01' }], cabin: 'ECONOMY' as const, adults: 1, children: 0, infants: 0 };
    await expect(tripgicAdapter.search(ctx(), query)).rejects.toMatchObject({ code: 'TRIPGIC_CONTRACT_BLOCKED' });
    await expect(tripgicAdapter.price(ctx(), {} as never)).rejects.toMatchObject({ code: 'TRIPGIC_CONTRACT_BLOCKED' });
    await expect(tripgicAdapter.book!(ctx(), {} as never)).rejects.toMatchObject({ code: 'TRIPGIC_CONTRACT_BLOCKED' });
    expect(tripgicAdapter.issueTicket).toBeUndefined();
    expect(tripgicAdapter.cancel).toBeUndefined();
  });
});
