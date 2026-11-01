// ============================================================
// Flight platform — end-to-end booking lifecycle against a real database.
//
// Gated behind WMPC_RUN_DB_TESTS=1 (see tests/dbGate.ts). The supplier is the
// TEST-ONLY contract sandbox: this proves the WMPC pipeline (search → hold →
// verified payment → supplier reservation → ticket → ledger → refund) for all
// eight target airlines. It does NOT prove live airline inventory.
//
//   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npm test
// ============================================================

import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { searchFlights } from '../src/services/flights/search.service.js';
import {
  createBooking,
  initiateBookingPayment,
  confirmBookingPayment,
  createServiceRequest,
  getBookingForCustomer,
} from '../src/services/flights/booking.service.js';
import { adminDecideRefund } from '../src/services/flights/admin.service.js';
import { updateSupplier, saveSupplierCredentials, flightPlatformContext } from '../src/services/flights/supplier.service.js';
import { getWallet } from '../src/services/wallet.service.js';
import { ensureFlightCatalogue } from '../src/services/flights/supplier.service.js';

const prisma = tenantPrisma();
const TRAVELER = 830001;
const WALLET_START = 80_000_000;

async function seedTraveler() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9010, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${TRAVELER}, 1, 'flight-platform@example.com', 'x', 'Flight', 'Tester',
                     (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW())
             ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at)
             VALUES (${TRAVELER}, 1, ${TRAVELER}, ${WALLET_START}, NOW())
             ON CONFLICT (id) DO UPDATE SET balance = ${WALLET_START}`);
  });
}

const passenger = {
  type: 'ADULT' as const,
  title: 'Mr',
  firstName: 'Chinedu',
  lastName: 'Eze',
  dateOfBirth: '1988-03-02',
  gender: 'M' as const,
  nationality: 'NG',
  passportNumber: 'A0987654',
  passportExpiry: '2031-06-30',
  passportIssuingCountry: 'NG',
};

const contact = {
  name: 'Chinedu Eze',
  email: 'chinedu.eze@example.com',
  phone: '+2348098765432',
  countryCode: 'NG',
};

const TARGETS = [
  { airline: 'P4', name: 'Air Peace', origin: 'LOS', destination: 'ABV' },
  { airline: 'QI', name: 'Ibom Air', origin: 'LOS', destination: 'ABV' },
  { airline: 'U5', name: 'United Nigeria Airlines', origin: 'LOS', destination: 'ABV' },
  { airline: 'AJ', name: 'Aero Contractors', origin: 'LOS', destination: 'ABV' },
  { airline: 'EK', name: 'Emirates', origin: 'LOS', destination: 'DXB' },
  { airline: 'QR', name: 'Qatar Airways', origin: 'LOS', destination: 'DOH' },
  { airline: 'TK', name: 'Turkish Airlines', origin: 'LOS', destination: 'IST' },
  { airline: 'ET', name: 'Ethiopian Airlines', origin: 'LOS', destination: 'ADD' },
];

function departureDate(daysAhead = 45): string {
  return new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);
}

async function searchForAirline(airline: string, origin: string, destination: string) {
  const search = await searchFlights({
    tripType: 'ONE_WAY',
    slices: [{ origin, destination, date: departureDate() }],
    cabin: 'ECONOMY',
    adults: 1,
    airlineCode: airline,
    currency: 'NGN',
  });
  expect(search.suppliers.some((supplier) => supplier.ok)).toBe(true);
  const offer = search.offers.find((candidate) => candidate.airlineCode === airline);
  expect(offer, `no sandbox offer for ${airline}`).toBeTruthy();
  return offer!;
}

async function book(airline: string, origin: string, destination: string) {
  const offer = await searchForAirline(airline, origin, destination);
  const created = await createBooking(TRAVELER, {
    offerRef: offer.offerRef,
    passengers: [passenger],
    contact,
    idempotencyKey: `DBTEST-${airline}-${offer.offerRef}`,
  });
  return { offer, booking: created.booking };
}

describeDb('flight platform — sandbox end-to-end', () => {
  beforeAllDb(async () => {
    process.env.FLIGHT_ALLOW_SANDBOX = 'true';
    await prisma.flightTicket.deleteMany({});
    await prisma.flightBookingEvent.deleteMany({});
    await prisma.flightPayment.deleteMany({});
    await prisma.flightRefundRequest.deleteMany({});
    await prisma.flightLedgerEntry.deleteMany({});
    await prisma.flightSupplierTransaction.deleteMany({});
    await prisma.flightBookingOrder.deleteMany({});
    await prisma.flightOffer.deleteMany({});
    await prisma.flightSearchRequest.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet_id: TRAVELER } });
    await seedTraveler();
    await ensureFlightCatalogue();
    await updateSupplier(1, 'SANDBOX', { isEnabled: true, status: 'SANDBOX' });
    // A previous run (or a developer script) may have left failure injection on.
    await saveSupplierCredentials(1, 'SANDBOX', { failureMode: 'none' });
  });

  afterAllDb(async () => {
    await updateSupplier(1, 'SANDBOX', { isEnabled: false, status: 'DISABLED' });
    await prisma.flightTicket.deleteMany({});
    await prisma.flightBookingEvent.deleteMany({});
    await prisma.flightPayment.deleteMany({});
    await prisma.flightRefundRequest.deleteMany({});
    await prisma.flightLedgerEntry.deleteMany({});
    await prisma.flightSupplierTransaction.deleteMany({});
    await prisma.flightBookingOrder.deleteMany({});
    await prisma.flightOffer.deleteMany({});
    await prisma.flightSearchRequest.deleteMany({});
    delete process.env.FLIGHT_ALLOW_SANDBOX;
  });

  itDb('returns live-priced domestic offers for the four Nigerian carriers', async () => {
    const search = await searchFlights({
      tripType: 'ONE_WAY',
      slices: [{ origin: 'LOS', destination: 'ABV', date: departureDate() }],
      adults: 1,
      currency: 'NGN',
    });
    expect(search.category).toBe('DOMESTIC');
    const airlines = new Set(search.offers.map((offer) => offer.airlineCode));
    for (const code of ['P4', 'QI', 'U5', 'AJ']) expect(airlines.has(code)).toBe(true);
    for (const offer of search.offers) {
      expect(offer.supplier.tier).toBe('SANDBOX');
      expect(offer.chargeCurrency).toBe('NGN');
      expect(offer.chargeAmount).toBeGreaterThan(0);
      expect(offer.totalAmount).toBeGreaterThan(0);
    }
  });

  itDb('returns international offers priced in USD with an NGN charge amount', async () => {
    const search = await searchFlights({
      tripType: 'ONE_WAY',
      slices: [{ origin: 'LOS', destination: 'DXB', date: departureDate() }],
      adults: 1,
      currency: 'NGN',
    });
    expect(search.category).toBe('INTERNATIONAL');
    const emirates = search.offers.find((offer) => offer.airlineCode === 'EK');
    expect(emirates).toBeTruthy();
    expect(emirates!.supplierCurrency).toBe('USD');
    expect(emirates!.chargeCurrency).toBe('NGN');
    expect(emirates!.fxRate).toBeGreaterThan(1);
    expect(emirates!.chargeAmount).toBeGreaterThan(emirates!.supplierTotal);
  });

  for (const target of TARGETS) {
    itDb(`books, pays and tickets ${target.name} (${target.airline})`, async () => {
      const { offer, booking } = await book(target.airline, target.origin, target.destination);
      expect(booking.status).toBe('AWAITING_PAYMENT');
      expect(booking.payment_status).toBe('PENDING');
      expect(booking.booking_ref).toMatch(/^FL\d{6}[A-Z0-9]{6}$/);

      const before = await getWallet(TRAVELER);
      const paid = await initiateBookingPayment(TRAVELER, booking.booking_ref, { method: 'WALLET' });
      expect(paid.booking.status).toBe('CONFIRMED');
      expect(paid.booking.payment_status).toBe('PAID');
      expect(paid.booking.pnr).toBeTruthy();
      expect(paid.booking.ticket_numbers.length).toBe(1);

      const after = await getWallet(TRAVELER);
      expect(Number(before.balance) - Number(after.balance)).toBeCloseTo(Number(booking.charge_amount), 2);

      const detail = await getBookingForCustomer(TRAVELER, booking.booking_ref);
      expect(detail.tickets).toHaveLength(1);
      expect(detail.tickets[0].ticket_number).toMatch(/^SBX-TKT-/);
      expect(detail.tickets[0].airline_code).toBe(target.airline);
      expect(detail.tickets[0].passenger_name).toBe('Chinedu Eze');

      // Paying twice is impossible: the second call replays the paid booking
      // and must not move the wallet balance again.
      const balanceAfterFirstPayment = Number((await getWallet(TRAVELER)).balance);
      const replayPayment = await initiateBookingPayment(TRAVELER, booking.booking_ref, { method: 'WALLET' });
      expect(replayPayment.replay).toBe(true);
      expect(Number((await getWallet(TRAVELER)).balance)).toBeCloseTo(balanceAfterFirstPayment, 2);

      const ledger = await withTenantContext(flightPlatformContext(), (db) =>
        db.flightLedgerEntry.findMany({ where: { booking_id: booking.id } }),
      );
      expect(ledger.map((entry) => entry.entry_type).sort()).toEqual(['FEE', 'SALE', 'SUPPLIER_COST']);
      for (const entry of ledger) expect(entry.currency).toBe('NGN');

      // Confirmation is idempotent: re-running never issues a second ticket.
      const replay = await confirmBookingPayment(TRAVELER, booking.booking_ref);
      expect(replay.booking.status).toBe('CONFIRMED');
      const tickets = await withTenantContext(flightPlatformContext(), (db) =>
        db.flightTicket.count({ where: { booking_id: booking.id } }),
      );
      expect(tickets).toBe(1);
      expect(offer.supplier.tier).toBe('SANDBOX');
    });
  }

  itDb('refunds a cancelled booking to the wallet only after an admin approves it', async () => {
    const { booking } = await book('P4', 'LOS', 'ABV');
    const paid = await initiateBookingPayment(TRAVELER, booking.booking_ref, { method: 'WALLET' });
    expect(paid.booking.status).toBe('CONFIRMED');

    const request = await createServiceRequest(TRAVELER, booking.booking_ref, {
      type: 'REFUND',
      reason: 'Schedule change — customer cannot travel',
    });
    expect(request.status).toBe('REQUESTED');

    const balanceBefore = Number((await getWallet(TRAVELER)).balance);
    const decided = await adminDecideRefund(1, request.id, { action: 'APPROVE', note: 'Approved in test' });
    expect(decided.status).toBe('COMPLETED');
    expect(Number(decided.approved_amount)).toBeGreaterThan(0);

    const balanceAfter = Number((await getWallet(TRAVELER)).balance);
    expect(balanceAfter).toBeGreaterThan(balanceBefore);

    const bookingAfter = await getBookingForCustomer(TRAVELER, booking.booking_ref);
    expect(bookingAfter.status).toBe('REFUNDED');
    expect(bookingAfter.payment_status).toBe('REFUNDED');

    const refundLedger = await withTenantContext(flightPlatformContext(), (db) =>
      db.flightLedgerEntry.findFirst({ where: { booking_id: booking.id, entry_type: 'REFUND' } }),
    );
    expect(refundLedger).toBeTruthy();
  });

  itDb('never marks a booking CONFIRMED when the supplier fails to book, and refunds the wallet', async () => {
    await saveSupplierCredentials(1, 'SANDBOX', { failureMode: 'book' });
    try {
      const balanceBefore = Number((await getWallet(TRAVELER)).balance);
      const { booking, offer } = await book('QI', 'LOS', 'ABV');
      expect(offer.airlineCode).toBe('QI');

      const result = await initiateBookingPayment(TRAVELER, booking.booking_ref, { method: 'WALLET' });
      expect(result.booking.status).not.toBe('CONFIRMED');
      expect(['SUPPLIER_FAILED', 'PAYMENT_PENDING', 'REFUND_PENDING']).toContain(result.booking.status);

      const failed = await withTenantContext(flightPlatformContext(), (db) =>
        db.flightBookingOrder.findUniqueOrThrow({ where: { id: booking.id }, include: { refund_requests: true } }),
      );
      expect(['SUPPLIER_FAILED', 'REFUNDED']).toContain(failed.status);
      expect(['PAID', 'REFUNDED']).toContain(failed.payment_status);
      expect(failed.pnr).toBeNull();
      expect(failed.ticket_numbers).toEqual([]);
      expect(failed.refund_requests.length).toBeGreaterThanOrEqual(1);
      expect(Number((await getWallet(TRAVELER)).balance)).toBeGreaterThan(balanceBefore - Number(booking.charge_amount));
    } finally {
      await saveSupplierCredentials(1, 'SANDBOX', { failureMode: 'none' });
    }
  });
});
