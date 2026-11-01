// ============================================================
// Flight platform — supplier adapter contract, exercised through the
// TEST-ONLY contract sandbox.
//
// This suite proves the adapter contract (search → price → book →
// ticket → cancel) for all eight target airlines. It does NOT prove
// live inventory: the sandbox is deterministic by design and every
// artefact it returns is prefixed SBX-.
// ============================================================

import { describe, expect, it } from 'vitest';
import { sandboxAdapter } from '../src/services/flights/providers/sandbox.js';
import { getAdapter, FLIGHT_ADAPTERS, SUPPLIER_CATALOGUE } from '../src/services/flights/providers/index.js';
import { isDomesticNigerianRoute } from '../src/services/flights/types.js';
import type { FlightSearchQuery, NormalizedOffer, PassengerInput, SupplierContext } from '../src/services/flights/types.js';

function ctx(failureMode = 'none'): SupplierContext {
  return {
    supplier: {
      id: 1,
      code: 'SANDBOX',
      name: 'Contract Sandbox (test only)',
      environment: 'test',
      timeoutMs: 5_000,
      capabilities: {},
    },
    credentials: failureMode === 'none' ? {} : { failureMode },
  };
}

function query(origin: string, destination: string, airlineCode?: string): FlightSearchQuery {
  return {
    tripType: 'ONE_WAY',
    slices: [{ origin, destination, date: '2026-11-20' }],
    cabin: 'ECONOMY',
    adults: 1,
    children: 0,
    infants: 0,
    airlineCode,
  };
}

const passenger: PassengerInput = {
  type: 'ADULT',
  title: 'Ms',
  firstName: 'Ada',
  lastName: 'Okafor',
  dateOfBirth: '1990-04-12',
  gender: 'F',
  nationality: 'NG',
  passportNumber: 'A1234567',
  passportExpiry: '2030-01-01',
};

const contact = {
  name: 'Ada Okafor',
  email: 'ada.okafor@example.com',
  phone: '+2348012345678',
  countryCode: 'NG',
};

const TARGETS: Array<{ airline: string; name: string; origin: string; destination: string; category: 'DOMESTIC' | 'INTERNATIONAL' }> = [
  { airline: 'P4', name: 'Air Peace', origin: 'LOS', destination: 'ABV', category: 'DOMESTIC' },
  { airline: 'QI', name: 'Ibom Air', origin: 'LOS', destination: 'ABV', category: 'DOMESTIC' },
  { airline: 'U5', name: 'United Nigeria Airlines', origin: 'LOS', destination: 'ABV', category: 'DOMESTIC' },
  { airline: 'AJ', name: 'Aero Contractors', origin: 'LOS', destination: 'ABV', category: 'DOMESTIC' },
  { airline: 'EK', name: 'Emirates', origin: 'LOS', destination: 'DXB', category: 'INTERNATIONAL' },
  { airline: 'QR', name: 'Qatar Airways', origin: 'LOS', destination: 'DOH', category: 'INTERNATIONAL' },
  { airline: 'TK', name: 'Turkish Airlines', origin: 'LOS', destination: 'IST', category: 'INTERNATIONAL' },
  { airline: 'ET', name: 'Ethiopian Airlines', origin: 'LOS', destination: 'ADD', category: 'INTERNATIONAL' },
];

describe('flight supplier adapter contract (contract sandbox)', () => {
  it('registers every supplier adapter in the catalogue', () => {
    expect(Object.keys(FLIGHT_ADAPTERS).sort()).toEqual([
      'AMADEUS', 'DUFFEL', 'SABRE', 'SANDBOX', 'TRAVELPORT', 'TRAVU', 'TRIPGIC', 'TRIPS',
    ]);
    for (const supplier of SUPPLIER_CATALOGUE) {
      expect(getAdapter(supplier.code).code).toBe(supplier.code);
    }
  });

  it('classifies routes used by the target airlines', () => {
    expect(isDomesticNigerianRoute('LOS', 'ABV')).toBe(true);
    expect(isDomesticNigerianRoute('ABV', 'PHC')).toBe(true);
    expect(isDomesticNigerianRoute('LOS', 'DXB')).toBe(false);
    expect(isDomesticNigerianRoute('LOS', 'LHR')).toBe(false);
  });

  it.each(TARGETS)('searches, prices, books and tickets $name ($airline)', async ({ airline, origin, destination, category }) => {
    const searchQuery = query(origin, destination, airline);
    const offers = await sandboxAdapter.search(ctx(), searchQuery);
    expect(offers.length).toBeGreaterThan(0);
    expect(isDomesticNigerianRoute(origin, destination) ? 'DOMESTIC' : 'INTERNATIONAL').toBe(category);

    const offer = offers[0];
    expect(offer.validatingAirlines).toEqual([airline]);
    expect(offer.currency).toBe(category === 'DOMESTIC' ? 'NGN' : 'USD');
    expect(offer.supplierTotal).toBeGreaterThan(0);
    expect(offer.slices[0].segments[0].airlineCode).toBe(airline);

    const priced = await sandboxAdapter.price(ctx(), offer);
    expect(priced.supplierOfferId).toBe(offer.supplierOfferId);
    expect(priced.supplierTotal).toBe(offer.supplierTotal);

    const order = await sandboxAdapter.book!(ctx(), {
      offer: priced,
      passengers: [passenger],
      contact,
      idempotencyKey: `TEST-${airline}-${offer.supplierOfferId}`,
    });
    expect(order.status).toBe('RESERVED');
    expect(order.ticketed).toBe(false);
    expect(order.pnr).toMatch(/^SBX\d{6}$/);

    const ticketed = await sandboxAdapter.issueTicket!(ctx(), {
      ...order,
      offer: priced,
      passengers: [passenger],
    });
    expect(ticketed.ticketed).toBe(true);
    expect(ticketed.status).toBe('TICKETED');
    expect(ticketed.tickets).toHaveLength(1);
    expect(ticketed.tickets[0]).toMatchObject({ airlineCode: airline, pnr: order.pnr });
    expect(ticketed.tickets[0].ticketNumber).toMatch(/^SBX-TKT-/);

    const replayed = await sandboxAdapter.book!(ctx(), {
      offer: priced,
      passengers: [passenger],
      contact,
      idempotencyKey: `TEST-${airline}-${offer.supplierOfferId}`,
    });
    expect(replayed.pnr).toBe(order.pnr);

    const cancelled = await sandboxAdapter.cancel!(ctx(), { order: { ...order, offer: priced } });
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.refundAmount).toBeGreaterThan(0);
    expect(cancelled.refundAmount).toBeLessThan(offer.supplierTotal);
  });

  it('honours cabin class multipliers', async () => {
    const economy = (await sandboxAdapter.search(ctx(), query('LOS', 'ABV', 'P4')))[0];
    const business = (await sandboxAdapter.search(
      { ...ctx(), credentials: {} },
      { ...query('LOS', 'ABV', 'P4'), cabin: 'BUSINESS' },
    ))[0];
    expect(business.supplierTotal).toBeGreaterThan(economy.supplierTotal);
    expect(business.cabin).toBe('BUSINESS');
  });

  it('surfaces each injected failure instead of silently returning data', async () => {
    await expect(sandboxAdapter.search(ctx('search'), query('LOS', 'ABV'))).rejects.toMatchObject({ statusCode: 502 });
    await expect(sandboxAdapter.book!(ctx('book'), {
      offer: (await sandboxAdapter.search(ctx(), query('LOS', 'ABV')))[0],
      passengers: [passenger],
      contact,
      idempotencyKey: 'TEST-FAIL-BOOK',
    })).rejects.toMatchObject({ statusCode: 502 });
    await expect(sandboxAdapter.search(ctx('timeout'), query('LOS', 'ABV'))).rejects.toMatchObject({ statusCode: 504 });
    await expect(sandboxAdapter.health(ctx('timeout'))).resolves.toMatchObject({ ok: false });
  });

  it('reports the eight target airlines as covered by the sandbox', async () => {
    const airlines = await sandboxAdapter.listAirlines!(ctx());
    for (const target of TARGETS) {
      expect(airlines.some((airline) => airline.code === target.airline)).toBe(true);
    }
  });

  it('never returns an offer without a supplier-native payload to reprice with', async () => {
    const offers: NormalizedOffer[] = await sandboxAdapter.search(ctx(), query('LOS', 'DXB', 'EK'));
    expect(offers[0].raw).toBeTruthy();
    expect(JSON.stringify(offers[0].raw)).toContain('offerId');
  });
});
