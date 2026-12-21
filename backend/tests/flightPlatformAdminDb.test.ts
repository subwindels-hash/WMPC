// ============================================================
// Flight platform — admin read surfaces and controls, against a real database.
//
// The end-to-end booking suite proves the money path; this suite exercises the
// admin service itself (dashboard, filtered listings, reconciliation, reports,
// markup CRUD) so an unreachable/undefined field surfaces in CI rather than in
// the admin console.
//
//   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npm test
// ============================================================

import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { searchFlights } from '../src/services/flights/search.service.js';
import { createBooking, initiateBookingPayment } from '../src/services/flights/booking.service.js';
import {
  adminBookingDetail,
  adminCreateMarkupRule,
  adminDashboard,
  adminDeleteMarkupRule,
  adminFailureReport,
  adminListBookings,
  adminListMarkupRules,
  adminListRefundRequests,
  adminListSupplierTransactions,
  adminReconcilePendingPayments,
  adminReconcileTransaction,
  adminRevenueReport,
  adminUpdateMarkupRule,
} from '../src/services/flights/admin.service.js';
import { ensureFlightCatalogue, saveSupplierCredentials, updateSupplier } from '../src/services/flights/supplier.service.js';

const prisma = tenantPrisma();
const TRAVELER = 830002;

async function resetData() {
  // Credentials are sealed with a key derived from the runtime secrets; a row
  // left over from a different key cannot be merged and must be re-sealed.
  await prisma.flightSupplierSecret.deleteMany({ where: { supplier: { code: 'SANDBOX' } } });
  await prisma.flightTicket.deleteMany({});
  await prisma.flightBookingEvent.deleteMany({});
  await prisma.flightPayment.deleteMany({});
  await prisma.flightRefundRequest.deleteMany({});
  await prisma.flightLedgerEntry.deleteMany({});
  await prisma.flightSupplierTransaction.deleteMany({});
  await prisma.flightBookingOrder.deleteMany({});
  await prisma.flightOffer.deleteMany({});
  await prisma.flightSearchRequest.deleteMany({});
}

describeDb('flight platform — admin surfaces', () => {
  beforeAllDb(async () => {
    process.env.FLIGHT_ALLOW_SANDBOX = 'true';
    await resetData();
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
      await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${TRAVELER}, 1, 'flight-admin@example.com', 'x', 'Flight', 'Admin', (SELECT id FROM roles WHERE name='CUSTOMER' ORDER BY id LIMIT 1), NOW())
               ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${TRAVELER}, 1, ${TRAVELER}, 50000000, NOW())
               ON CONFLICT (id) DO UPDATE SET balance = 50000000`);
    });
    await ensureFlightCatalogue();
    await updateSupplier(1, 'SANDBOX', { isEnabled: true, status: 'SANDBOX' });
    await saveSupplierCredentials(1, 'SANDBOX', { failureMode: 'none' });
  });

  afterAllDb(async () => {
    await updateSupplier(1, 'SANDBOX', { isEnabled: false, status: 'DISABLED' });
    await resetData();
    delete process.env.FLIGHT_ALLOW_SANDBOX;
  });

  async function confirmedBooking() {
    const date = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
    const search = await searchFlights({
      tripType: 'ONE_WAY',
      slices: [{ origin: 'LOS', destination: 'ABV', date }],
      adults: 1,
      currency: 'NGN',
      airlineCode: 'P4',
    });
    const offer = search.offers.find((candidate) => candidate.airlineCode === 'P4');
    expect(offer).toBeTruthy();
    const created = await createBooking(TRAVELER, {
      offerRef: offer!.offerRef,
      passengers: [{ type: 'ADULT', firstName: 'Ada', lastName: 'Bello', dateOfBirth: '1990-01-01' }],
      contact: { name: 'Ada Bello', email: 'ada@example.com', phone: '+2348000000000' },
      idempotencyKey: `ADMIN-DB-${offer!.offerRef}`,
    });
    await initiateBookingPayment(TRAVELER, created.booking.booking_ref, { method: 'WALLET' });
    return created.booking;
  }

  itDb('builds the dashboard from real bookings and supplier state', async () => {
    const booking = await confirmedBooking();
    const dashboard = await adminDashboard();
    expect(dashboard.bookings.total).toBeGreaterThanOrEqual(1);
    expect(dashboard.bookings.confirmed).toBeGreaterThanOrEqual(1);
    expect(dashboard.revenue.grossNgn30).toBeGreaterThan(0);
    expect(dashboard.suppliers.some((supplier) => supplier.code === 'SANDBOX' && supplier.enabled)).toBe(true);
    expect(Array.isArray(dashboard.alerts)).toBe(true);
    expect(booking.booking_ref).toMatch(/^FL/);
  });

  itDb('lists and opens bookings with filters, and records reconciliation', async () => {
    const list = await adminListBookings({ status: 'CONFIRMED', search: 'FL', limit: 10 });
    expect(list.rows.length).toBeGreaterThanOrEqual(1);
    expect(list.pagination.total).toBeGreaterThanOrEqual(1);
    const row = list.rows[0];
    expect(row.bookingRef).toMatch(/^FL/);
    expect(row.tickets.length).toBeGreaterThanOrEqual(1);

    const detail = await adminBookingDetail(row.bookingRef);
    expect(detail.events.length).toBeGreaterThan(0);
    expect(detail.payments.length).toBeGreaterThan(0);

    const txns = await adminListSupplierTransactions({ status: 'SUCCESS', limit: 10 });
    expect(txns.rows.length).toBeGreaterThanOrEqual(1);
    const reconciled = await adminReconcileTransaction(1, Number(txns.rows[0].id), { status: 'MATCHED', note: 'suite' });
    expect(reconciled.reconciliation_status).toBe('MATCHED');
  });

  itDb('reports revenue by day, airline, supplier and route', async () => {
    for (const groupBy of ['day', 'airline', 'supplier', 'route'] as const) {
      const report = await adminRevenueReport({ groupBy });
      expect(report.groupBy).toBe(groupBy);
      expect(report.totals.bookings).toBeGreaterThanOrEqual(1);
      expect(report.totals.grossNgn).toBeGreaterThan(0);
      expect(report.rows.length).toBeGreaterThanOrEqual(1);
      for (const row of report.rows) {
        expect(Number.isFinite(row.grossNgn)).toBe(true);
        expect(Number.isFinite(row.marginNgn)).toBe(true);
      }
    }
    const failures = await adminFailureReport();
    expect(Array.isArray(failures.rows)).toBe(true);
    expect(Array.isArray(failures.summary)).toBe(true);
  });

  itDb('manages markup rules and refund request queues', async () => {
    const before = await adminListMarkupRules();
    const created = await adminCreateMarkupRule(1, {
      category: 'DOMESTIC',
      markupPercent: 2.5,
      commissionPercent: 1,
      markupFixed: 500,
      priority: 200,
    });
    expect(Number(created.markup_percent)).toBe(2.5);
    const updated = await adminUpdateMarkupRule(1, created.id, { isActive: false, markupPercent: 3 });
    expect(updated.is_active).toBe(false);
    expect(Number(updated.markup_percent)).toBe(3);
    await adminDeleteMarkupRule(1, created.id);
    expect((await adminListMarkupRules()).length).toBe(before.length);

    const requests = await adminListRefundRequests();
    expect(Array.isArray(requests)).toBe(true);
  });

  itDb('recovers gateway payments that never returned to the browser', async () => {
    const empty = await adminReconcilePendingPayments(1);
    expect(empty.checked).toBe(0);
    expect(empty.results).toEqual([]);

    const date = new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10);
    const search = await searchFlights({
      tripType: 'ONE_WAY',
      slices: [{ origin: 'LOS', destination: 'ABV', date }],
      adults: 1,
      currency: 'NGN',
      airlineCode: 'QI',
    });
    const offer = search.offers.find((candidate) => candidate.airlineCode === 'QI');
    expect(offer).toBeTruthy();
    const created = await createBooking(TRAVELER, {
      offerRef: offer!.offerRef,
      passengers: [{ type: 'ADULT', firstName: 'Ada', lastName: 'Bello', dateOfBirth: '1990-01-01' }],
      contact: { name: 'Ada Bello', email: 'ada@example.com', phone: '+2348000000000' },
      idempotencyKey: `ADMIN-RECON-${offer!.offerRef}`,
    });
    expect(created.booking.status).toBe('AWAITING_PAYMENT');
    const reference = `FLT-${created.booking.booking_ref}-PAYSTACK`;
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.flightPayment.create({
        data: {
          booking_id: created.booking.id,
          user_id: TRAVELER,
          method: 'PAYSTACK',
          reference,
          amount: created.booking.total_amount,
          currency: created.booking.currency,
          status: 'PENDING',
          created_at: new Date(Date.now() - 30 * 60_000),
        },
      });
    });

    const report = await adminReconcilePendingPayments(1, { olderThanMinutes: 5 });
    expect(report.checked).toBe(1);
    expect(report.settled).toBe(0);
    expect(report.results[0]).toMatchObject({ bookingRef: created.booking.booking_ref, reference });
    // The sandbox gateway is not configured, so the provider cannot confirm it:
    // the booking must stay unpaid rather than drift into a paid state.
    expect(report.results[0].outcome).toBe('FAILED');
    const after = await prisma.flightPayment.findFirst({ where: { reference } });
    expect(after?.status).toBe('PENDING');
    const order = await prisma.flightBookingOrder.findUnique({ where: { id: created.booking.id } });
    expect(order?.status).toBe('AWAITING_PAYMENT');
    expect(order?.payment_status).toBe('PENDING');
  });
});
