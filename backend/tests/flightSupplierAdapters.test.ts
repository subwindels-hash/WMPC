import { describe, expect, it, vi } from 'vitest';
import { amadeusAdapter } from '../src/services/flights/providers/amadeus.js';
import { normalizeTravuOffer, travuAdapter } from '../src/services/flights/providers/travu.js';
import type { SupplierContext } from '../src/services/flights/types.js';

describe('Amadeus supplier adapter', () => {
  it('uses a scalar bracket query parameter for the location health probe', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const fetchImpl: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      requests.push({ url, init });
      if (url.endsWith('/v1/security/oauth2/token')) {
        return new Response(JSON.stringify({ access_token: 'test-token', expires_in: 1800 }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    });
    const context: SupplierContext = {
      supplier: {
        id: 1,
        code: 'AMADEUS',
        name: 'Amadeus test',
        environment: 'sandbox',
        baseUrl: 'https://test.api.amadeus.com',
        timeoutMs: 5000,
        capabilities: {},
      },
      credentials: { clientId: 'test-client', clientSecret: 'test-secret' },
      fetchImpl,
    };

    const result = await amadeusAdapter.health(context);

    expect(result.ok).toBe(true);
    expect(requests[1]?.url).toContain('page%5Blimit%5D=1');
    expect(requests[1]?.url).not.toContain('%5Bobject%20Object%5D');
  });
});

describe('Travu offer normalization', () => {
  it('maps the correctly spelled departure_airport field to the itinerary origin', () => {
    const offer = normalizeTravuOffer({
      id: 'travu-offer-1',
      price: { amount: 25000, currency: 'NGN' },
      segments: [{
        departure_airport: 'LOS',
        arrival_airport: 'ABV',
        departure_time: '2027-01-10T09:00:00Z',
        arrival_time: '2027-01-10T10:15:00Z',
      }],
    }, 'ECONOMY', 'ONE_WAY', 'NGN');

    expect(offer?.slices[0]).toMatchObject({ origin: 'LOS', destination: 'ABV' });
  });

  it('keeps the WMPC idempotency reference when a booking response omits provider IDs', async () => {
    const fetchImpl: typeof fetch = vi.fn(async () => new Response(JSON.stringify({ status: 'processing' }), { status: 200 }));
    const context: SupplierContext = {
      supplier: { id: 2, code: 'TRAVU', name: 'Travu test', environment: 'sandbox', baseUrl: 'https://travu.test', timeoutMs: 5000, capabilities: {} },
      credentials: { apiKey: 'test-key' },
      fetchImpl,
    };
    const booking = await travuAdapter.book(context, {
      offer: { supplierOfferId: 'offer-1' } as never,
      passengers: [],
      contact: { name: 'Test', email: 'test@example.com', phone: '+2348000000000' },
      idempotencyKey: 'WMPC-BOOKING-123',
    });

    expect(booking.supplierOrderId).toBe('WMPC-BOOKING-123');
    expect(booking.status).toBe('PROCESSING');
  });
});
