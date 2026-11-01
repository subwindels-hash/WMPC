// ============================================================
// WMPC Flight Platform — supplier adapter registry
//
// Adding a supplier is: implement SupplierAdapter, register it
// here, add a `flight_suppliers` row (or let ensureFlightCatalogue
// create it), then store credentials and run the coverage probe.
// No other part of the platform changes.
// ============================================================

import type { SupplierAdapter } from '../types.js';
import { duffelAdapter } from './duffel.js';
import { tripgicAdapter } from './tripgic.js';
import { tripsAdapter } from './trips.js';
import { travuAdapter } from './travu.js';
import { travelportAdapter } from './travelport.js';
import { sabreAdapter } from './sabre.js';
import { amadeusAdapter } from './amadeus.js';
import { sandboxAdapter } from './sandbox.js';

export const FLIGHT_ADAPTERS: Record<string, SupplierAdapter> = {
  DUFFEL: duffelAdapter,
  TRIPGIC: tripgicAdapter,
  TRIPS: tripsAdapter,
  TRAVU: travuAdapter,
  TRAVELPORT: travelportAdapter,
  SABRE: sabreAdapter,
  AMADEUS: amadeusAdapter,
  SANDBOX: sandboxAdapter,
};

export const SUPPLIER_CATALOGUE = [
  {
    code: 'DUFFEL',
    name: 'Duffel',
    kind: 'NDC',
    baseUrl: 'https://api.duffel.com',
    priority: 10,
    timeoutMs: 20000,
    capabilities: {
      domestic: true, international: true, oneWay: true, return: true, multiCity: true,
      ticketing: true, cancellation: true, refund: true, reschedule: true, ancillaries: true, airlineList: true,
    },
    supportedCurrencies: ['NGN', 'USD', 'EUR', 'GBP', 'AED'],
    notes: duffelAdapter.contractNotes,
  },
  {
    code: 'TRIPGIC',
    name: 'Tripgic',
    kind: 'AGGREGATOR',
    baseUrl: null,
    priority: 1,
    timeoutMs: 60000,
    capabilities: {
      domestic: true, international: true, oneWay: true, return: false, multiCity: false,
      ticketing: false, cancellation: false, refund: false, reschedule: false, ancillaries: false, airlineList: false,
      bookingContractVerified: false,
    },
    supportedCurrencies: [],
    notes: tripgicAdapter.contractNotes,
  },
  {
    code: 'TRIPS',
    name: 'Trips.ng Airline Vending',
    kind: 'DOMESTIC',
    baseUrl: 'https://api.staging.trips.ng',
    priority: 30,
    timeoutMs: 30000,
    capabilities: {
      domestic: true, international: true, oneWay: true, return: true, multiCity: true,
      ticketing: true, cancellation: true, refund: true, reschedule: false, ancillaries: false, airlineList: false,
    },
    supportedCurrencies: ['NGN', 'USD'],
    notes: tripsAdapter.contractNotes,
  },
  {
    code: 'TRAVU',
    name: 'Travu Africa',
    kind: 'AGGREGATOR',
    baseUrl: null,
    priority: 60,
    timeoutMs: 30000,
    capabilities: {
      domestic: true, international: true, oneWay: true, return: false, multiCity: false,
      ticketing: false, cancellation: false, refund: false, reschedule: false, ancillaries: false, airlineList: false,
    },
    supportedCurrencies: ['NGN'],
    notes: travuAdapter.contractNotes,
  },
  {
    code: 'TRAVELPORT',
    name: 'Travelport TripServices',
    kind: 'GDS',
    baseUrl: 'https://api.travelport.com',
    priority: 40,
    timeoutMs: 30000,
    capabilities: {
      domestic: true, international: true, oneWay: true, return: true, multiCity: true,
      ticketing: true, cancellation: true, refund: true, reschedule: true, ancillaries: true, airlineList: true,
    },
    supportedCurrencies: ['NGN', 'USD', 'EUR', 'GBP', 'AED'],
    notes: travelportAdapter.contractNotes,
  },
  {
    code: 'SABRE',
    name: 'Sabre Dev Studio',
    kind: 'GDS',
    baseUrl: 'https://api.cert.sabre.com',
    priority: 50,
    timeoutMs: 30000,
    capabilities: {
      domestic: true, international: true, oneWay: true, return: true, multiCity: true,
      ticketing: false, cancellation: true, refund: false, reschedule: false, ancillaries: false, airlineList: false,
    },
    supportedCurrencies: ['NGN', 'USD', 'EUR', 'GBP'],
    notes: sabreAdapter.contractNotes,
  },
  {
    code: 'AMADEUS',
    name: 'Amadeus Self-Service',
    kind: 'GDS',
    baseUrl: 'https://test.api.amadeus.com',
    priority: 55,
    timeoutMs: 30000,
    capabilities: {
      domestic: true, international: true, oneWay: true, return: true, multiCity: false,
      ticketing: true, cancellation: true, refund: false, reschedule: false, ancillaries: false, airlineList: false,
    },
    supportedCurrencies: ['NGN', 'USD', 'EUR', 'GBP'],
    notes: amadeusAdapter.contractNotes,
  },
  {
    code: 'SANDBOX',
    name: 'WMPC Contract Sandbox (test only)',
    kind: 'SANDBOX',
    baseUrl: null,
    priority: 999,
    timeoutMs: 5000,
    capabilities: {
      domestic: true, international: true, oneWay: true, return: true, multiCity: true,
      ticketing: true, cancellation: true, refund: true, reschedule: true, ancillaries: false, airlineList: true, testOnly: true,
    },
    supportedCurrencies: ['NGN', 'USD'],
    notes: sandboxAdapter.contractNotes,
  },
] as const;

export const TARGET_AIRLINES = [
  { code: 'P4', name: 'Air Peace', domestic: true, international: false },
  { code: 'QI', name: 'Ibom Air', domestic: true, international: false },
  { code: 'U5', name: 'United Nigeria Airlines', domestic: true, international: false },
  { code: 'AJ', name: 'Aero Contractors', domestic: true, international: false },
  { code: 'EK', name: 'Emirates', domestic: false, international: true },
  { code: 'QR', name: 'Qatar Airways', domestic: false, international: true },
  { code: 'TK', name: 'Turkish Airlines', domestic: false, international: true },
  { code: 'ET', name: 'Ethiopian Airlines', domestic: false, international: true },
] as const;

export function getAdapter(code: string): SupplierAdapter {
  const adapter = FLIGHT_ADAPTERS[String(code || '').toUpperCase()];
  if (!adapter) {
    throw new Error(`No flight supplier adapter registered for ${code}`);
  }
  return adapter;
}

export function adapterCodes(): string[] {
  return Object.keys(FLIGHT_ADAPTERS);
}
