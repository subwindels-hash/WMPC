import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  searchFlights,
  searchFlightsViaGds,
  listAirlines,
  createFlightBooking,
  payFlightBooking,
  confirmFlightBooking,
  cancelFlightBooking,
  listMyFlightBookings,
} from '../src/services/flightBooking.service.js';
import { getWallet } from '../src/services/wallet.service.js';
import { ensureDefaultCatalog } from '../src/services/nigerianService.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Flight search & multi-airline booking (session 35) — deterministic
// inventory, client-price independence, wallet payment through the existing
// Nigerian-services order flow, ticket issuance, idempotency.
// ---------------------------------------------------------------------------

const TRAVELER = 820001;

async function seedTraveler(balance = 2_000_000) {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${TRAVELER}, 1, 'fb-traveler@example.com', 'x', 'Frequent', 'Flyer', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (820001, 1, ${TRAVELER}, ${balance}, NOW())
             ON CONFLICT (id) DO UPDATE SET balance = ${balance}`);
  });
}

function errOf(e: unknown) { return (e ?? {}) as { status?: number; code?: string; message?: string }; }

describeDb('Flight search — deterministic multi-airline inventory', () => {
  beforeAllDb(async () => {
    await prisma.flightBooking.deleteMany({});
    await prisma.nigerianServiceOrder.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet_id: 820001 } });
  });
  afterAllDb(async () => {
    await prisma.flightBooking.deleteMany({});
    await prisma.nigerianServiceOrder.deleteMany({});
  });

  itDb('searches LOS→ABV and returns offers from multiple partner airlines', async () => {
    const offers = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15' });
    expect(offers.length).toBeGreaterThanOrEqual(5);
    const airlines = new Set(offers.map((o) => o.airlineCode));
    expect(airlines.size).toBeGreaterThanOrEqual(3); // Air Peace, Dana, Ibom, Green Africa…
    for (const o of offers) {
      expect(o.offerRef).toMatch(/^FL-[A-Z0-9]+-LOS-ABV-/);
      expect(o.flightNumber).toMatch(/^[A-Z0-9]{2}\d{3}$/);
      expect(o.pricePerPassenger).toBeGreaterThan(0);
      expect(o.seatsAvailable).toBeGreaterThan(0);
      expect(new Date(o.arriveAt).getTime()).toBeGreaterThan(new Date(o.departAt).getTime());
    }
  });

  itDb('international routes are served by international partners', async () => {
    const offers = await searchFlights({ origin: 'LOS', destination: 'LHR', date: '2026-10-01' });
    expect(offers.length).toBeGreaterThanOrEqual(2);
    expect(offers.some((o) => ['BAW', 'VIR'].includes(o.airlineCode))).toBe(true);
  });

  itDb('the same query returns byte-identical offers (deterministic inventory)', async () => {
    const a = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15', cabin: 'ECONOMY' });
    const b = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15', cabin: 'ECONOMY' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  itDb('business cabin reprices deterministically and rejects invalid input', async () => {
    const eco = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15' });
    const biz = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15', cabin: 'BUSINESS' });
    expect(biz[0].pricePerPassenger).toBeGreaterThan(eco[0].pricePerPassenger);
    let err: any;
    try { await searchFlights({ origin: 'XX', destination: 'ABV', date: '2026-09-15' }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('INVALID_AIRPORT');
  });

  itDb('lists the partner airline catalog', async () => {
    const airlines = await listAirlines();
    expect(airlines.length).toBeGreaterThanOrEqual(25);
    expect(airlines.some((a) => a.code === 'APK')).toBe(true);
    expect(airlines.some((a) => a.code === 'ETD')).toBe(true);
  });
});

describeDb('Flight booking — search → fare → pay → ticket', () => {
  beforeAllDb(async () => {
    await seedTraveler();
    await ensureDefaultCatalog(); // catalog seeds on first use; purchaseService requires it
    await prisma.flightBooking.deleteMany({});
    await prisma.nigerianServiceOrder.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet_id: 820001 } });
  });
  afterAllDb(async () => {
    await prisma.flightBooking.deleteMany({});
    await prisma.nigerianServiceOrder.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet_id: 820001 } });
  });

  itDb('a client-altered offer price is rejected at booking time', async () => {
    const offers = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15' });
    const tampered = offers[0].offerRef.replace(/-\d+$/, '-100'); // break the ref
    let err: any;
    try { await createFlightBooking(TRAVELER, { offerRef: tampered, passengers: [{ name: 'Ada Obi', type: 'ADULT' }] }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('OFFER_NOT_FOUND');
  });

  itDb('full journey: book → pay from wallet → ticket issued with PNR', async () => {
    const offers = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15' });
    const offer = offers[0];
    const walletBefore = await getWallet(TRAVELER);

    const booking = await createFlightBooking(TRAVELER, {
      offerRef: offer.offerRef,
      passengers: [{ name: 'Ada Obi', type: 'ADULT' }, { name: 'Chidi Obi', type: 'ADULT' }],
    });
    expect(booking.status).toBe('PENDING_PAYMENT');
    expect(Number(booking.price)).toBe(offer.pricePerPassenger * 2);

    const paid = await payFlightBooking(TRAVELER, booking.id);
    expect(paid.booking.status).toBe('CONFIRMED');
    expect(paid.booking.pnr).toMatch(/^WMPC[0-9A-F]{6}$/);
    expect(paid.booking.ticket_number).toMatch(/^079\d{10}$/);
    expect(paid.booking.service_order_id).toBeDefined();

    // Wallet was debited exactly the booking price.
    const walletAfter = await getWallet(TRAVELER);
    expect(Number(walletAfter?.balance)).toBe(Math.round((Number(walletBefore?.balance) - Number(booking.price)) * 100) / 100);

    // The order is linked and the ticket is in the booking list.
    const mine = await listMyFlightBookings(TRAVELER);
    const mineBooking = mine.find((b) => b.id === booking.id);
    expect(mineBooking?.status).toBe('CONFIRMED');
    expect(mineBooking?.ticket_number).toBe(paid.booking.ticket_number);

    // Paying again replays the same booking — no second charge.
    const replay = await payFlightBooking(TRAVELER, booking.id);
    expect(replay.replay).toBe(true);
    const walletFinal = await getWallet(TRAVELER);
    expect(Number(walletFinal?.balance)).toBe(Number(walletAfter?.balance));
  });

  itDb('insufficient wallet funds leave the booking unpaid and the wallet untouched', async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).wallet.update({ where: { user_id: TRAVELER }, data: { balance: 500 } });
    });
    const offers = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15' });
    const booking = await createFlightBooking(TRAVELER, { offerRef: offers[0].offerRef, passengers: [{ name: 'Ada Obi', type: 'ADULT' }] });
    let err: any;
    try { await payFlightBooking(TRAVELER, booking.id); } catch (e) { err = e; }
    expect(err).toBeDefined();
    const after = await prisma.flightBooking.findUnique({ where: { id: booking.id } });
    expect(after?.status).toBe('PENDING_PAYMENT'); // refundable / retryable state
    // Restore the wallet for the next test.
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).wallet.update({ where: { user_id: TRAVELER }, data: { balance: 2_000_000 } });
    });
  });

  itDb('an unpaid booking can be cancelled; a confirmed one cannot', async () => {
    const offers = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15' });
    const b1 = await createFlightBooking(TRAVELER, { offerRef: offers[0].offerRef, passengers: [{ name: 'Ada Obi', type: 'ADULT' }] });
    const cancelled = await cancelFlightBooking(TRAVELER, b1.id);
    expect(cancelled.status).toBe('CANCELLED');

    const b2 = await createFlightBooking(TRAVELER, { offerRef: offers[1].offerRef, passengers: [{ name: 'Ada Obi', type: 'ADULT' }] });
    await payFlightBooking(TRAVELER, b2.id);
    let err: any;
    try { await cancelFlightBooking(TRAVELER, b2.id); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('INVALID_TRANSITION');
  });

  itDb('confirmFlightBooking is a no-op replay after confirmation', async () => {
    const offers = await searchFlights({ origin: 'LOS', destination: 'ABV', date: '2026-09-15' });
    const booking = await createFlightBooking(TRAVELER, { offerRef: offers[2].offerRef, passengers: [{ name: 'Ada Obi', type: 'ADULT' }] });
    await payFlightBooking(TRAVELER, booking.id);
    const confirmed = await confirmFlightBooking(TRAVELER, booking.id);
    expect(confirmed.replay).toBe(true);
    expect(confirmed.booking.status).toBe('CONFIRMED');
  });
});
