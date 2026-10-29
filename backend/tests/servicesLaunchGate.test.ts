import { afterEach, describe, expect, it, vi } from 'vitest';
import { legacyServiceTestMode, requireLegacyServiceTestMode } from '../src/services/nigeria-providers/launchGate.js';
import { listCatalog, getPurchaseQuote, purchaseService, createGatewayServiceCheckout, renewVirtualNumber, searchCommunicationNumbers, listEsimPackages } from '../src/services/nigerianService.service.js';
import { searchFlights, listAirlines, createFlightBooking, payFlightBooking, confirmFlightBooking } from '../src/services/flightBooking.service.js';
import { createReloadlyProvider } from '../src/services/nigeria-providers/reloadly.provider.js';

afterEach(() => vi.unstubAllEnvs());

describe('unverified legacy service launch brake', () => {
  it.each(['production', 'development', ''])('fails closed outside isolated test mode (%s)', async env => {
    vi.stubEnv('NODE_ENV', env);
    expect(legacyServiceTestMode()).toBe(false);
    expect(() => requireLegacyServiceTestMode()).toThrowError(/unavailable/i);
    expect(await listCatalog({ enabledOnly: true })).toEqual([]);
    const purchase = { serviceType: 'AIRTIME', destination: '08012345678', amount: 100, idempotencyKey: 'test-key-123' };
    const blocked = [
      () => getPurchaseQuote(purchase), () => purchaseService(1, purchase),
      () => createGatewayServiceCheckout(1, { ...purchase, gateway: 'PAYSTACK' }),
      () => renewVirtualNumber(1, 1, 1), () => searchCommunicationNumbers({ provider: 'SANDBOX', country: 'NG' }),
      () => listEsimPackages({ provider: 'SANDBOX' }),
      () => searchFlights({ origin: 'LOS', destination: 'ABV', date: '2027-01-01' }),
      () => listAirlines(), () => createFlightBooking(1, { offerRef: 'dummy', passengers: [] }),
      () => payFlightBooking(1, 1), () => confirmFlightBooking(1, 1),
    ];
    for (const operation of blocked) await expect(operation()).rejects.toMatchObject({ code: 'SERVICE_NOT_LAUNCHED', statusCode: 503 });
  });
  it('permits isolated tests but does not treat non-test mode as approved', () => {
    vi.stubEnv('NODE_ENV', 'test');
    expect(legacyServiceTestMode()).toBe(true);
    expect(() => requireLegacyServiceTestMode()).not.toThrow();
  });
  it('keeps unverified Reloadly status pending rather than assuming delivery', async () => {
    const provider = createReloadlyProvider();
    expect(await provider.checkStatus('provider-reference')).toMatchObject({ status: 'PROCESSING', raw: { transportUncertain: true } });
    vi.stubEnv('NODE_ENV', 'production');
    expect(await provider.checkStatus('RLX-SBX-example')).toMatchObject({ status: 'PROCESSING', raw: { simulated: true } });
  });
});
