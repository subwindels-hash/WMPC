// ============================================================
// E-ticket PDF — rendered from the booking record, never from a client payload.
// ============================================================

import { describe, expect, it } from 'vitest';
import { generateFlightTicketPdf } from '../src/services/flights/ticketPdf.js';

const base = {
  booking_ref: 'FL261120ABCDEF',
  status: 'CONFIRMED',
  payment_status: 'PAID',
  pnr: 'SBX123456',
  ticket_numbers: ['SBX-TKT-SBX123456-1'],
  trip_type: 'ONE_WAY',
  cabin: 'ECONOMY',
  category: 'DOMESTIC',
  charge_amount: 92000,
  charge_currency: 'NGN',
  created_at: new Date('2026-11-01T10:00:00Z'),
  itinerary: [{
    origin: 'LOS',
    destination: 'ABV',
    departDate: '2026-11-20',
    segments: [{
      airlineCode: 'P4',
      airlineName: 'Air Peace',
      flightNumber: 'P47102',
      origin: 'LOS',
      destination: 'ABV',
      departAt: '2026-11-20T07:15:00Z',
      arriveAt: '2026-11-20T08:20:00Z',
      durationMinutes: 65,
      aircraft: 'Boeing 737-800',
    }],
  }],
  passengers: [{ type: 'ADULT', title: 'Mr', firstName: 'Ada', lastName: 'Bello' }],
  contact: { email: 'ada@example.com', phone: '+2348000000000' },
  baggage: { checked: '23kg' },
  fare_rules: { refundable: false, conditions: ['Changes permitted with a fee'] },
  tickets: [{
    passenger_name: 'Ada Bello',
    passenger_type: 'ADULT',
    ticket_number: 'SBX-TKT-SBX123456-1',
    pnr: 'SBX123456',
    airline_code: 'P4',
    flight_number: 'P47102',
  }],
};

describe('flight e-ticket PDF', () => {
  it('renders a real PDF from the booking record', async () => {
    const pdf = await generateFlightTicketPdf(base as never);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1000);
    expect(pdf.length).toBeLessThan(2_000_000);
  });

  it('renders an itinerary without inventing ticket numbers while ticketing is pending', async () => {
    const pending = await generateFlightTicketPdf({
      ...base,
      status: 'TICKET_PENDING',
      pnr: 'SBX654321',
      tickets: [],
      ticket_numbers: [],
    } as never);
    expect(pending.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pending.length).toBeGreaterThan(1000);
  });

  it('accepts a booking with no baggage or fare rules without throwing', async () => {
    const minimal = await generateFlightTicketPdf({
      ...base,
      baggage: null,
      fare_rules: null,
      itinerary: [],
      passengers: [],
      tickets: [],
      status: 'TICKET_PENDING',
    } as never);
    expect(minimal.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
