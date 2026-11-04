// ============================================================
// WMPC Flight Platform — administration, reconciliation, reports
//
// Everything here is platform-level (a flight is sold once by the
// platform, not per marketplace tenant). Reads use the SUPER_ADMIN
// service context so an administrator sees every booking; writes are
// audited through `recordAdminAudit`.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { ensureWallet, creditWalletInTx, debitWalletInTx } from '../wallet.service.js';
import { buildSupplierContext, flightPlatformContext, getSupplierById, probeSupplierCoverage, testSupplierConnection, listSuppliers, saveSupplierCredentials, updateSupplier } from './supplier.service.js';
import { getAdapter } from './providers/index.js';
import { repriceOffer } from './search.service.js';
import { confirmBookingPayment, getBookingForCustomer } from './booking.service.js';
import { convertMoney, round as roundMoney } from './money.js';
import type { NormalizedOffer, PassengerInput, SupplierOrderResult } from './types.js';

const prisma = new PrismaClient(prismaClientOptions());

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
}

function dec(value: number) {
  return new Prisma.Decimal(Number(value).toFixed(2));
}

/** Rehydrate the supplier order the way adapters expect it for cancel/reschedule. */
function orderFromBooking(booking: {
  booking_ref: string;
  supplier_order_id: string | null;
  supplier_booking_ref: string | null;
  pnr: string | null;
  status: string;
  supplier_status: string | null;
  ticketed_at: Date | null;
  supplier_total: Prisma.Decimal | number;
  supplier_currency: string;
  offer_snapshot: Prisma.JsonValue;
  trip_type: string;
  cabin: string;
  passengers: Prisma.JsonValue;
  tickets?: Array<{ passenger_index: number; passenger_name: string; ticket_number: string; pnr: string | null; airline_code: string; flight_number: string | null }>;
}): SupplierOrderResult & { offer: NormalizedOffer; passengers: PassengerInput[] } {
  const snapshot = (booking.offer_snapshot ?? {}) as Record<string, unknown>;
  const offer: NormalizedOffer = {
    supplierCode: String(snapshot.supplierCode ?? ''),
    supplierOfferId: String(snapshot.supplierOfferId ?? ''),
    tripType: booking.trip_type as NormalizedOffer['tripType'],
    cabin: booking.cabin as NormalizedOffer['cabin'],
    currency: String(snapshot.currency ?? booking.supplier_currency),
    supplierTotal: Number(snapshot.supplierTotal ?? Number(booking.supplier_total ?? 0)),
    slices: Array.isArray(snapshot.slices) ? (snapshot.slices as NormalizedOffer['slices']) : [],
    passengers: [],
    baggage: (snapshot.baggage ?? {}) as Record<string, string>,
    fareRules: (snapshot.fareRules ?? { conditions: [] }) as NormalizedOffer['fareRules'],
    expiresAt: String(snapshot.expiresAt ?? new Date().toISOString()),
    validatingAirlines: [String(snapshot.airlineCode ?? 'UN')],
    raw: snapshot.raw,
  };
  return {
    supplierOrderId: booking.supplier_order_id ?? booking.booking_ref,
    supplierBookingRef: booking.supplier_booking_ref ?? undefined,
    pnr: booking.pnr ?? undefined,
    status: booking.supplier_status ?? booking.status,
    ticketed: Boolean(booking.ticketed_at),
    tickets: (booking.tickets ?? []).map((ticket) => ({
      passengerIndex: ticket.passenger_index,
      passengerName: ticket.passenger_name,
      ticketNumber: ticket.ticket_number,
      pnr: ticket.pnr ?? undefined,
      airlineCode: ticket.airline_code,
      flightNumber: ticket.flight_number ?? undefined,
    })),
    totalAmount: Number(booking.supplier_total ?? 0),
    currency: booking.supplier_currency,
    raw: snapshot.raw ?? snapshot,
    offer,
    passengers: Array.isArray(booking.passengers) ? (booking.passengers as unknown as PassengerInput[]) : [],
  };
}

// ---- Dashboard --------------------------------------------------------------

export async function adminDashboard() {
  const now = new Date();
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start30 = new Date(Date.now() - 30 * 86_400_000);

  const [bookings, suppliers, refunds, txns, ledger] = await Promise.all([
    withTenantContext(flightPlatformContext(), (db) =>
      db.flightBookingOrder.findMany({
        select: {
          id: true, status: true, payment_status: true, category: true, charge_amount: true,
          charge_currency: true, created_at: true, supplier_id: true, failure_code: true,
        },
      }),
    ),
    listSuppliers(),
    withTenantContext(flightPlatformContext(), (db) =>
      db.flightRefundRequest.findMany({ select: { id: true, status: true, type: true, requested_at: true, approved_amount: true } }),
    ),
    withTenantContext(flightPlatformContext(), (db) =>
      db.flightSupplierTransaction.findMany({
        where: { created_at: { gte: start30 } },
        select: { id: true, operation: true, status: true, reconciliation_status: true, supplier_id: true },
      }),
    ),
    withTenantContext(flightPlatformContext(), (db) =>
      db.flightLedgerEntry.findMany({ where: { created_at: { gte: start30 } }, select: { entry_type: true, amount_ngn: true } }),
    ),
  ]);

  const todays = bookings.filter((booking) => booking.created_at >= startOfToday);
  const last30 = bookings.filter((booking) => booking.created_at >= start30);
  const confirmed = bookings.filter((booking) => ['CONFIRMED', 'TICKET_PENDING', 'SUPPLIER_PENDING'].includes(booking.status));
  const failed = bookings.filter((booking) => ['SUPPLIER_FAILED', 'PAYMENT_FAILED'].includes(booking.status));
  const paid = bookings.filter((booking) => isPaymentPaid(booking.payment_status));

  const revenue30 = ledger
    .filter((entry) => entry.entry_type === 'SALE')
    .reduce((sum, entry) => sum + Number(entry.amount_ngn), 0);
  const cost30 = ledger
    .filter((entry) => entry.entry_type === 'SUPPLIER_COST')
    .reduce((sum, entry) => sum + Number(entry.amount_ngn), 0);

  const perSupplier = suppliers.map((supplier) => {
    const supplierBookings = last30.filter((booking) => booking.supplier_id === supplier.id);
    const supplierTxns = txns.filter((txn) => txn.supplier_id === supplier.id);
    return {
      code: supplier.code,
      name: supplier.name,
      enabled: supplier.isEnabled,
      status: supplier.status,
      environment: supplier.environment,
      credentialsConfigured: supplier.credentialsConfigured,
      bookings30: supplierBookings.length,
      confirmed30: supplierBookings.filter((booking) => ['CONFIRMED', 'TICKET_PENDING'].includes(booking.status)).length,
      failed30: supplierBookings.filter((booking) => booking.status === 'SUPPLIER_FAILED').length,
      successRate: supplierTxns.length
        ? roundMoney((supplierTxns.filter((txn) => txn.status === 'SUCCESS').length / supplierTxns.length) * 100)
        : null,
      unreconciled: supplierTxns.filter((txn) => txn.reconciliation_status === 'PENDING').length,
      lastHealthAt: supplier.lastHealthAt,
      lastHealthStatus: supplier.lastHealthStatus,
      airlineBookingReady: supplier.airlineBookingReady,
      coverage: supplier.coverage,
    };
  });

  return {
    generatedAt: now.toISOString(),
    bookings: {
      total: bookings.length,
      today: todays.length,
      last30: last30.length,
      awaitingPayment: bookings.filter((booking) => booking.status === 'AWAITING_PAYMENT').length,
      paid: paid.length,
      confirmed: confirmed.length,
      ticketed: bookings.filter((booking) => Boolean(booking.status === 'CONFIRMED')).length,
      ticketPending: bookings.filter((booking) => booking.status === 'TICKET_PENDING').length,
      failed: failed.length,
      cancelled: bookings.filter((booking) => booking.status === 'CANCELLED' || booking.status === 'REFUNDED').length,
      byCategory: {
        domestic: bookings.filter((booking) => booking.category === 'DOMESTIC').length,
        international: bookings.filter((booking) => booking.category === 'INTERNATIONAL').length,
      },
    },
    revenue: {
      grossNgn30: roundMoney(revenue30),
      supplierCostNgn30: roundMoney(cost30),
      marginNgn30: roundMoney(revenue30 - cost30),
      currency: 'NGN',
      window: '30d',
    },
    refunds: {
      open: refunds.filter((request) => ['REQUESTED', 'APPROVED', 'PROCESSING'].includes(request.status)).length,
      awaitingDecision: refunds.filter((request) => request.status === 'REQUESTED').length,
      completed: refunds.filter((request) => request.status === 'COMPLETED').length,
      rejected: refunds.filter((request) => request.status === 'REJECTED').length,
    },
    suppliers: perSupplier,
    reconciliation: {
      pending: txns.filter((txn) => txn.reconciliation_status === 'PENDING').length,
      mismatched: txns.filter((txn) => txn.reconciliation_status === 'MISMATCH').length,
    },
    alerts: buildAlerts(perSupplier, failed, refunds),
  };
}

function isPaymentPaid(status: string): boolean {
  return status === 'PAID' || status === 'REFUNDED' || status === 'PARTIALLY_REFUNDED';
}

function buildAlerts(
  suppliers: Array<{ code: string; name: string; enabled: boolean; credentialsConfigured: boolean; lastHealthStatus: string | null; failed30: number }>,
  failed: Array<{ failure_code: string | null }>,
  refunds: Array<{ status: string }>,
): Array<{ level: 'INFO' | 'WARN' | 'CRITICAL'; message: string }> {
  const alerts: Array<{ level: 'INFO' | 'WARN' | 'CRITICAL'; message: string }> = [];
  const enabled = suppliers.filter((supplier) => supplier.enabled);
  if (enabled.length === 0) {
    alerts.push({ level: 'CRITICAL', message: 'No flight supplier is enabled — customers cannot search or book.' });
  }
  for (const supplier of suppliers.filter((row) => row.enabled && row.lastHealthStatus === 'FAILED')) {
    alerts.push({ level: 'CRITICAL', message: `${supplier.name} is enabled but its last health check failed.` });
  }
  for (const supplier of suppliers.filter((row) => !row.enabled && row.credentialsConfigured)) {
    alerts.push({ level: 'INFO', message: `${supplier.name} has credentials but is disabled.` });
  }
  if (failed.length > 0) {
    alerts.push({ level: 'WARN', message: `${failed.length} flight booking(s) failed at the supplier stage and need refund/reconciliation review.` });
  }
  const pendingRefunds = refunds.filter((request) => request.status === 'REQUESTED').length;
  if (pendingRefunds > 0) {
    alerts.push({ level: 'WARN', message: `${pendingRefunds} cancellation/refund request(s) await a decision.` });
  }
  return alerts;
}

// ---- Bookings ---------------------------------------------------------------

export interface AdminBookingQuery {
  status?: string;
  supplierCode?: string;
  category?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export async function adminListBookings(query: AdminBookingQuery = {}) {
  const page = Math.max(1, Number(query.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? 25)));
  const where: Prisma.FlightBookingOrderWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.category) where.category = query.category;
  if (query.from || query.to) {
    where.created_at = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }
  if (query.supplierCode) {
    const supplier = await withTenantContext(flightPlatformContext(), (db) =>
      db.flightSupplier.findUnique({ where: { code: query.supplierCode!.toUpperCase() }, select: { id: true } }),
    );
    if (supplier) where.supplier_id = supplier.id;
  }
  if (query.search?.trim()) {
    const term = query.search.trim();
    where.OR = [
      { booking_ref: { contains: term, mode: 'insensitive' } },
      { pnr: { contains: term, mode: 'insensitive' } },
      { payment_reference: { contains: term, mode: 'insensitive' } },
    ];
  }
  const [total, rows] = await Promise.all([
    withTenantContext(flightPlatformContext(), (db) => db.flightBookingOrder.count({ where })),
    withTenantContext(flightPlatformContext(), (db) =>
      db.flightBookingOrder.findMany({
        where,
        include: { tickets: true },
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ),
  ]);
  return {
    rows: rows.map((row) => ({
      id: row.id,
      bookingRef: row.booking_ref,
      status: row.status,
      paymentStatus: row.payment_status,
      category: row.category,
      tripType: row.trip_type,
      cabin: row.cabin,
      supplierId: row.supplier_id,
      pnr: row.pnr,
      tickets: row.tickets.map((ticket) => ticket.ticket_number),
      totalAmount: Number(row.total_amount),
      chargeAmount: Number(row.charge_amount),
      chargeCurrency: row.charge_currency,
      supplierCurrency: row.supplier_currency,
      supplierTotal: Number(row.supplier_total),
      markup: Number(row.markup),
      commission: Number(row.commission),
      airlineCode: (row.itinerary as Array<{ segments?: Array<{ airlineCode?: string }> }> | null)?.[0]?.segments?.[0]?.airlineCode ?? null,
      itinerary: row.itinerary,
      passengerCount: Array.isArray(row.passengers) ? (row.passengers as unknown[]).length : 0,
      contact: row.contact,
      createdAt: row.created_at.toISOString(),
      failureCode: row.failure_code,
      failureReason: row.failure_reason,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

export async function adminBookingDetail(bookingRef: string) {
  const booking = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightBookingOrder.findUnique({
      where: { booking_ref: String(bookingRef).toUpperCase() },
      include: {
        tickets: true,
        events: { orderBy: { created_at: 'asc' } },
        payments: { orderBy: { created_at: 'asc' } },
        refund_requests: { orderBy: { requested_at: 'asc' } },
        supplier: { select: { code: true, name: true, environment: true, kind: true } },
      },
    }),
  );
  if (!booking) throw createError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  return booking;
}

export async function adminRetryFulfilment(adminId: number, bookingRef: string) {
  const { fulfilBooking } = await import('./booking.service.js');
  const booking = await adminBookingDetail(bookingRef);
  if (booking.payment_status !== 'PAID') {
    throw createError(409, 'PAYMENT_NOT_VERIFIED', 'Supplier fulfilment cannot start without a verified payment');
  }
  const updated = await fulfilBooking(booking.booking_ref);
  await recordAdminAudit(adminId, 'FLIGHT_BOOKING_RETRY_FULFILMENT', 'flight_booking', booking.id, {
    bookingRef: booking.booking_ref, status: updated.status,
  });
  return updated;
}

/**
 * Record airline-issued e-ticket numbers manually. This is the only path for
 * suppliers that ticket outside WMPC (Sabre/ARC). It cannot be used on an
 * unpaid booking.
 */
export async function adminRecordTickets(
  adminId: number,
  bookingRef: string,
  tickets: Array<{ passengerIndex?: number; passengerName?: string; ticketNumber: string; pnr?: string; airlineCode?: string; flightNumber?: string }>,
) {
  if (!Array.isArray(tickets) || tickets.length === 0) {
    throw createError(400, 'INVALID_TICKETS', 'At least one ticket number is required');
  }
  const booking = await adminBookingDetail(bookingRef);
  if (booking.payment_status !== 'PAID') {
    throw createError(409, 'PAYMENT_NOT_VERIFIED', 'A ticket cannot be recorded for an unpaid booking');
  }
  const passengers = (booking.passengers ?? []) as Array<{ firstName?: string; lastName?: string; type?: string }>;
  const updated = await withTenantContext(flightPlatformContext(), async (db) => {
    for (const [index, ticket] of tickets.entries()) {
      const number = String(ticket.ticketNumber ?? '').trim();
      if (number.length < 6) throw createError(400, 'INVALID_TICKET_NUMBER', 'Ticket numbers must be at least 6 characters');
      const passengerIndex = Number(ticket.passengerIndex ?? index);
      const passenger = passengers[passengerIndex];
      await db.flightTicket.create({
        data: withTenantId({
          booking_id: booking.id,
          passenger_index: passengerIndex,
          passenger_type: passenger?.type?.trim().toUpperCase() || 'ADULT',
          passenger_name: ticket.passengerName
            ?? `${passenger?.firstName ?? ''} ${passenger?.lastName ?? ''}`.trim()
            ?? 'Passenger',
          ticket_number: number,
          pnr: ticket.pnr ?? booking.pnr,
          airline_code: ticket.airlineCode ?? 'UN',
          flight_number: ticket.flightNumber,
          status: 'ISSUED',
        }),
      });
    }
    const existingNumbers = booking.tickets.map((ticket) => ticket.ticket_number);
    const allNumbers = [...new Set([...existingNumbers, ...tickets.map((ticket) => ticket.ticketNumber)])];
    const row = await db.flightBookingOrder.update({
      where: { id: booking.id },
      data: {
        ticket_numbers: json(allNumbers),
        status: 'CONFIRMED',
        ticketed_at: new Date(),
        confirmed_at: booking.confirmed_at ?? new Date(),
        failure_code: null,
        failure_reason: null,
        ...(booking.pnr ? {} : { pnr: tickets[0]?.pnr ?? booking.supplier_booking_ref }),
      },
      include: { tickets: true },
    });
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: booking.id,
        event: 'TICKET_RECORDED_BY_ADMIN',
        actor: 'ADMIN',
        detail: json({ adminId, ticketNumbers: allNumbers }),
      }),
    });
    return row;
  });
  await recordAdminAudit(adminId, 'FLIGHT_TICKETS_RECORDED', 'flight_booking', booking.id, {
    bookingRef: booking.booking_ref, ticketNumbers: tickets.map((ticket) => ticket.ticketNumber),
  });
  return updated;
}

// ---- Refunds / cancellations / reschedules ---------------------------------

export async function adminListRefundRequests(status?: string) {
  const rows = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightRefundRequest.findMany({
      where: status ? { status } : {},
      include: {
        booking: {
          select: {
            booking_ref: true, status: true, payment_method: true, pnr: true, charge_amount: true,
            charge_currency: true, supplier_id: true, itinerary: true, contact: true,
          },
        },
      },
      orderBy: { requested_at: 'desc' },
      take: 200,
    }),
  );
  return rows;
}

export async function adminDecideRefund(
  adminId: number,
  requestId: number,
  decision: { action: 'APPROVE' | 'REJECT'; approvedAmount?: number; note?: string; newOfferRef?: string },
) {
  const request = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightRefundRequest.findUnique({ where: { id: requestId }, include: { booking: true } }),
  );
  if (!request) throw createError(404, 'REFUND_REQUEST_NOT_FOUND', 'Refund request not found');
  if (request.status !== 'REQUESTED') throw createError(409, 'REQUEST_ALREADY_DECIDED', `Request is already ${request.status}`);

  if (decision.action === 'REJECT') {
    const rejected = await withTenantContext(flightPlatformContext(), (db) =>
      db.flightRefundRequest.update({
        where: { id: request.id },
        data: {
          status: 'REJECTED',
          admin_id: adminId,
          admin_note: String(decision.note ?? '').slice(0, 1000) || 'Rejected by administrator',
          processed_at: new Date(),
        },
      }),
    );
    await withTenantContext(flightPlatformContext(), (db) =>
      db.flightBookingEvent.create({
        data: withTenantId({
          booking_id: request.booking_id,
          event: 'SERVICE_REQUEST_REJECTED',
          actor: 'ADMIN',
          detail: json({ requestId: request.id, type: request.type, note: decision.note }),
        }),
      }),
    );
    await recordAdminAudit(adminId, 'FLIGHT_REFUND_REJECTED', 'flight_refund_request', request.id, {
      bookingRef: request.booking.booking_ref, type: request.type,
    });
    return rejected;
  }

  if (request.type === 'RESCHEDULE') {
    return approveReschedule(adminId, request, decision);
  }

  const booking = request.booking;
  const supplier = await getSupplierById(booking.supplier_id);
  const adapter = getAdapter(supplier.code);

  let supplierRefund: { amount: number; currency: string; reference: string } | null = null;
  if (['CONFIRMED', 'TICKET_PENDING', 'SUPPLIER_PENDING'].includes(booking.status)) {
    if (!adapter.cancel) {
      throw createError(409, 'SUPPLIER_CANCEL_UNSUPPORTED', `${supplier.name} does not expose cancellation through WMPC; cancel in the supplier portal and record the refund`);
    }
    try {
      const ctx = await buildSupplierContext(supplier.code);
      const result = await adapter.cancel(ctx, {
        order: orderFromBooking(booking),
        reason: decision.note ?? request.reason ?? 'Customer cancellation',
      });
      supplierRefund = {
        amount: Number(result.refundAmount ?? 0),
        currency: String(result.currency ?? booking.currency),
        reference: String(result.supplierReference ?? booking.booking_ref),
      };
      await withTenantContext(flightPlatformContext(), (db) =>
        db.flightSupplierTransaction.create({
          data: withTenantId({
            booking_id: booking.id,
            supplier_id: supplier.id,
            operation: 'CANCEL',
            supplier_reference: supplierRefund?.reference,
            status: 'SUCCESS',
            amount: supplierRefund ? dec(supplierRefund.amount) : undefined,
            currency: supplierRefund?.currency,
            metadata: json({ requestId: request.id, adminId, supplierStatus: result.status }),
          }),
        }),
      );
    } catch (error) {
      await withTenantContext(flightPlatformContext(), (db) =>
        db.flightBookingEvent.create({
          data: withTenantId({
            booking_id: booking.id,
            event: 'SUPPLIER_CANCEL_FAILED',
            actor: 'ADMIN',
            detail: json({ requestId: request.id, error: error instanceof Error ? error.message.slice(0, 400) : 'unknown' }),
          }),
        }),
      );
      throw createError(502, 'SUPPLIER_CANCEL_FAILED', `Supplier cancellation failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  const approvedAmount = decision.approvedAmount !== undefined
    ? Number(decision.approvedAmount)
    : supplierRefund?.amount && supplierRefund.amount > 0
      ? supplierRefund.amount
      : Number(booking.charge_amount);
  if (!Number.isFinite(approvedAmount) || approvedAmount < 0 || approvedAmount > Number(booking.charge_amount)) {
    throw createError(400, 'INVALID_REFUND_AMOUNT', `Approved amount must be between 0 and ${Number(booking.charge_amount)}`);
  }

  const isWallet = booking.payment_method === 'WALLET';
  const status = isWallet ? 'COMPLETED' : 'PROCESSING';

  const updated = await withTenantContext(flightPlatformContext(), async (db) => {
    if (isWallet && approvedAmount > 0) {
      const wallet = await ensureWallet(booking.user_id);
      await creditWalletInTx(db, wallet.id, approvedAmount, `FLTREF-${booking.booking_ref}`, {
        category: 'REFUND',
        description: `Flight refund ${booking.booking_ref}`,
        relatedEntity: 'flight_booking',
        relatedEntityId: booking.id,
        metadata: { requestId: request.id, adminId },
      });
    }
    await db.flightPayment.updateMany({
      where: { booking_id: booking.id, status: 'SUCCESS' },
      data: { status: approvedAmount >= Number(booking.charge_amount) ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
    });
    await db.flightBookingOrder.update({
      where: { id: booking.id },
      data: {
        status: isWallet ? 'REFUNDED' : 'REFUND_PENDING',
        payment_status: approvedAmount > 0 ? 'REFUNDED' : booking.payment_status,
        cancelled_at: new Date(),
      },
    });
    await db.flightLedgerEntry.create({
      data: withTenantId({
        booking_id: booking.id,
        entry_type: 'REFUND',
        debit: dec(approvedAmount),
        amount_ngn: dec((await convertMoney(approvedAmount, booking.currency, 'NGN')).amount),
        currency: 'NGN',
        reference: `FLT-${booking.booking_ref}-REFUND`,
        description: `Flight refund ${booking.booking_ref}`,
        metadata: json({ requestId: request.id, channel: isWallet ? 'WALLET' : booking.payment_method }),
      }),
    }).catch(() => undefined);
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: booking.id,
        event: isWallet ? 'REFUND_COMPLETED' : 'REFUND_PENDING_GATEWAY',
        actor: 'ADMIN',
        detail: json({
          requestId: request.id,
          approvedAmount,
          currency: booking.currency,
          supplierRefund,
          note: decision.note,
        }),
      }),
    });
    return db.flightRefundRequest.update({
      where: { id: request.id },
      data: {
        status,
        approved_amount: dec(approvedAmount),
        admin_id: adminId,
        admin_note: String(decision.note ?? '').slice(0, 1000) || null,
        supplier_reference: supplierRefund?.reference,
        processed_at: isWallet ? new Date() : null,
      },
    });
  });

  await recordAdminAudit(adminId, 'FLIGHT_REFUND_APPROVED', 'flight_refund_request', request.id, {
    bookingRef: booking.booking_ref,
    approvedAmount,
    channel: isWallet ? 'WALLET' : booking.payment_method,
    supplierRefund,
  });
  return updated;
}

/** Mark a gateway refund as completed after finance processes it in the provider dashboard. */
export async function adminCompleteRefund(adminId: number, requestId: number, input: { refundReference: string; note?: string }) {
  const request = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightRefundRequest.findUnique({ where: { id: requestId }, include: { booking: true } }),
  );
  if (!request) throw createError(404, 'REFUND_REQUEST_NOT_FOUND', 'Refund request not found');
  if (request.status !== 'PROCESSING') throw createError(409, 'INVALID_REFUND_STATE', `Refund is ${request.status}, not PROCESSING`);
  if (!input.refundReference?.trim()) throw createError(400, 'REFUND_REFERENCE_REQUIRED', 'Provider refund reference is required');

  const updated = await withTenantContext(flightPlatformContext(), async (db) => {
    await db.flightBookingOrder.update({
      where: { id: request.booking_id },
      data: { status: 'REFUNDED', payment_status: 'REFUNDED' },
    });
    await db.flightPayment.updateMany({ where: { booking_id: request.booking_id }, data: { status: 'REFUNDED' } });
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: request.booking_id,
        event: 'REFUND_COMPLETED',
        actor: 'ADMIN',
        detail: json({ requestId: request.id, refundReference: input.refundReference, note: input.note }),
      }),
    });
    return db.flightRefundRequest.update({
      where: { id: request.id },
      data: {
        status: 'COMPLETED',
        refund_reference: input.refundReference.trim(),
        admin_note: [request.admin_note, input.note].filter(Boolean).join(' | ').slice(0, 1000) || null,
        processed_at: new Date(),
      },
    });
  });
  await recordAdminAudit(adminId, 'FLIGHT_REFUND_COMPLETED', 'flight_refund_request', request.id, {
    bookingRef: request.booking.booking_ref, refundReference: input.refundReference,
  });
  return updated;
}

async function approveReschedule(
  adminId: number,
  request: { id: number; booking_id: number; booking: { booking_ref: string; supplier_id: number; offer_snapshot: Prisma.JsonValue; charge_amount: Prisma.Decimal; charge_currency: string; payment_method: string | null; user_id: number; status: string } },
  decision: { approvedAmount?: number; note?: string; newOfferRef?: string },
) {
  if (!decision.newOfferRef) {
    throw createError(400, 'NEW_OFFER_REQUIRED', 'A reschedule requires the new offer reference (newOfferRef)');
  }
  const supplier = await getSupplierById(request.booking.supplier_id);
  const adapter = getAdapter(supplier.code);
  if (!adapter.reschedule) {
    throw createError(409, 'SUPPLIER_RESCHEDULE_UNSUPPORTED', `${supplier.name} does not support reschedule through WMPC; change the booking in the supplier portal`);
  }
  const repriced = await repriceOffer(decision.newOfferRef);
  if (!repriced.available) throw createError(409, 'OFFER_UNAVAILABLE', repriced.reason ?? 'New fare unavailable');
  const newOfferRow = repriced.offer;
  const newCharge = Number(newOfferRow.charge_amount);
  const oldCharge = Number(request.booking.charge_amount);
  const difference = roundMoney(newCharge - oldCharge);

  if (difference > 0 && request.booking.payment_method !== 'WALLET') {
    throw createError(
      409,
      'FARE_DIFFERENCE_PAYMENT_REQUIRED',
      `The new fare costs ${difference} ${request.booking.charge_currency} more. Collect the difference before approving a reschedule.`,
    );
  }

  const ctx = await buildSupplierContext(supplier.code);
  const fullBooking = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightBookingOrder.findUniqueOrThrow({ where: { id: request.booking_id }, include: { tickets: true } }),
  );
  const result = await adapter.reschedule(ctx, {
    order: orderFromBooking(fullBooking),
    newOffer: {
      supplierCode: supplier.code,
      supplierOfferId: newOfferRow.supplier_offer_id,
      tripType: newOfferRow.trip_type as NormalizedOffer['tripType'],
      cabin: newOfferRow.cabin as NormalizedOffer['cabin'],
      currency: newOfferRow.currency,
      supplierTotal: Number(newOfferRow.supplier_total),
      slices: newOfferRow.itinerary as unknown as NormalizedOffer['slices'],
      passengers: [],
      baggage: newOfferRow.baggage as Record<string, string>,
      fareRules: newOfferRow.fare_rules as unknown as NormalizedOffer['fareRules'],
      expiresAt: newOfferRow.expires_at.toISOString(),
      validatingAirlines: [newOfferRow.airline_code],
      raw: newOfferRow.raw,
    },
  });

  const updated = await withTenantContext(flightPlatformContext(), async (db) => {
    if (difference > 0) {
      const wallet = await ensureWallet(request.booking.user_id);
      await debitWalletInTx(db, wallet.id, difference, `FLTRS-${request.booking.booking_ref}-${request.id}`, {
        category: 'PURCHASE',
        description: `Reschedule fare difference ${request.booking.booking_ref}`,
        relatedEntity: 'flight_booking',
        relatedEntityId: request.booking_id,
        metadata: { requestId: request.id, adminId },
      });
    }
    await db.flightBookingOrder.update({
      where: { id: request.booking_id },
      data: {
        charge_amount: newOfferRow.charge_amount,
        total_amount: newOfferRow.total_amount,
        supplier_total: newOfferRow.supplier_total,
        markup: newOfferRow.markup_amount,
        commission: newOfferRow.commission_amount,
        itinerary: json(newOfferRow.itinerary),
        segments: json(newOfferRow.segments),
        offer_snapshot: json({
          ...(request.booking.offer_snapshot as Record<string, unknown>),
          supplierOfferId: newOfferRow.supplier_offer_id,
          raw: newOfferRow.raw,
          slices: newOfferRow.itinerary,
          supplierTotal: Number(newOfferRow.supplier_total),
        }),
        status: 'CONFIRMED',
      },
    });
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: request.booking_id,
        event: 'RESCHEDULED',
        actor: 'ADMIN',
        detail: json({ requestId: request.id, newOfferRef: decision.newOfferRef, difference, supplierStatus: result.status }),
      }),
    });
    return db.flightRefundRequest.update({
      where: { id: request.id },
      data: {
        status: 'COMPLETED',
        approved_amount: dec(difference),
        admin_id: adminId,
        admin_note: [decision.note, difference > 0 ? `Fare difference ${difference} ${request.booking.charge_currency} collected from wallet` : null]
          .filter(Boolean).join(' | ').slice(0, 1000) || null,
        supplier_reference: String(result.supplierOrderId ?? request.booking.booking_ref),
        processed_at: new Date(),
      },
    });
  });

  await recordAdminAudit(adminId, 'FLIGHT_RESCHEDULE_APPROVED', 'flight_refund_request', request.id, {
    bookingRef: request.booking.booking_ref, newOfferRef: decision.newOfferRef, difference,
  });
  return updated;
}

// ---- Supplier transactions / reconciliation --------------------------------

export async function adminListSupplierTransactions(query: { supplierCode?: string; status?: string; reconciliationStatus?: string; page?: number; limit?: number } = {}) {
  const page = Math.max(1, Number(query.page ?? 1));
  const limit = Math.min(200, Math.max(1, Number(query.limit ?? 50)));
  const where: Prisma.FlightSupplierTransactionWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.reconciliationStatus) where.reconciliation_status = query.reconciliationStatus;
  if (query.supplierCode) {
    const supplier = await withTenantContext(flightPlatformContext(), (db) =>
      db.flightSupplier.findUnique({ where: { code: query.supplierCode!.toUpperCase() }, select: { id: true } }),
    );
    if (supplier) where.supplier_id = supplier.id;
  }
  const [total, rows] = await Promise.all([
    withTenantContext(flightPlatformContext(), (db) => db.flightSupplierTransaction.count({ where })),
    withTenantContext(flightPlatformContext(), (db) =>
      db.flightSupplierTransaction.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { supplier: { select: { code: true, name: true } } },
      }),
    ),
  ]);
  return { rows, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function adminReconcileTransaction(
  adminId: number,
  transactionId: number,
  input: { status: 'MATCHED' | 'MISMATCH' | 'IGNORED'; note?: string },
) {
  if (!['MATCHED', 'MISMATCH', 'IGNORED'].includes(input.status)) {
    throw createError(400, 'INVALID_RECONCILIATION_STATUS', 'Status must be MATCHED, MISMATCH or IGNORED');
  }
  const updated = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplierTransaction.update({
      where: { id: transactionId },
      data: {
        reconciliation_status: input.status,
        reconciled_at: new Date(),
        reconciled_by: adminId,
        metadata: json({ note: input.note }),
      },
    }),
  );
  await recordAdminAudit(adminId, 'FLIGHT_SUPPLIER_TXN_RECONCILED', 'flight_supplier_transaction', transactionId, {
    status: input.status, note: input.note,
  });
  return updated;
}

/**
 * Recover payments whose gateway callback never reached the browser. Hosted
 * checkouts return the customer to WMPC, but a closed tab must not leave a
 * paid booking stuck in PAYMENT_PENDING: this verifies each pending gateway
 * payment with the provider and settles + fulfils only when the provider says
 * it was paid. Wallet payments are excluded (they settle synchronously).
 */
export async function adminReconcilePendingPayments(
  adminId: number,
  input: { olderThanMinutes?: number; limit?: number } = {},
) {
  const olderThanMinutes = Math.min(1440, Math.max(1, Number(input.olderThanMinutes ?? 5)));
  const limit = Math.min(100, Math.max(1, Number(input.limit ?? 25)));
  const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);
  const pending = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightPayment.findMany({
      where: {
        status: 'PENDING',
        created_at: { lt: cutoff },
        method: { not: 'WALLET' },
        booking: { status: { in: ['AWAITING_PAYMENT', 'PAYMENT_PENDING'] } },
      },
      include: { booking: { select: { booking_ref: true, user_id: true, status: true } } },
      orderBy: { created_at: 'asc' },
      take: limit,
    }),
  );

  const results: Array<{ bookingRef: string; reference: string; outcome: 'SETTLED' | 'STILL_PENDING' | 'FAILED'; detail?: string }> = [];
  for (const payment of pending) {
    try {
      const confirmation = await confirmBookingPayment(payment.booking.user_id, payment.booking.booking_ref, {
        reference: payment.reference,
      });
      results.push({
        bookingRef: payment.booking.booking_ref,
        reference: payment.reference,
        outcome: confirmation.settled ? 'SETTLED' : 'STILL_PENDING',
      });
    } catch (error) {
      results.push({
        bookingRef: payment.booking.booking_ref,
        reference: payment.reference,
        outcome: 'FAILED',
        detail: error instanceof Error ? error.message.slice(0, 300) : 'unknown error',
      });
    }
  }
  if (results.length > 0) {
    await recordAdminAudit(adminId, 'FLIGHT_PAYMENTS_RECONCILED', 'flight_payment', null, {
      checked: pending.length,
      settled: results.filter((row) => row.outcome === 'SETTLED').length,
    });
  }
  return {
    checked: pending.length,
    settled: results.filter((row) => row.outcome === 'SETTLED').length,
    stillPending: results.filter((row) => row.outcome === 'STILL_PENDING').length,
    failed: results.filter((row) => row.outcome === 'FAILED').length,
    results,
  };
}

// ---- Reports ---------------------------------------------------------------

export async function adminRevenueReport(input: { from?: string; to?: string; groupBy?: 'day' | 'airline' | 'supplier' | 'route' } = {}) {
  const from = input.from ? new Date(input.from) : new Date(Date.now() - 30 * 86_400_000);
  const to = input.to ? new Date(input.to) : new Date();
  const groupBy = input.groupBy ?? 'day';
  const ledger = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightLedgerEntry.findMany({ where: { created_at: { gte: from, lte: to } } }),
  );
  const bookings = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightBookingOrder.findMany({
      where: { created_at: { gte: from, lte: to } },
      select: {
        id: true, booking_ref: true, status: true, supplier_id: true, category: true,
        itinerary: true, charge_amount: true, charge_currency: true, total_amount: true,
        supplier_total: true, supplier_currency: true, commission: true, markup: true,
        created_at: true, payment_status: true,
      },
    }),
  );
  const suppliers = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplier.findMany({ select: { id: true, code: true, name: true } }),
  );
  const supplierMap = new Map(suppliers.map((supplier) => [supplier.id, supplier]));

  const buckets = new Map<string, { key: string; label: string; bookings: number; confirmed: number; failed: number; grossNgn: number; costNgn: number; marginNgn: number; commissionNgn: number }>();
  const bucketFor = (key: string, label: string) => {
    if (!buckets.has(key)) {
      buckets.set(key, { key, label, bookings: 0, confirmed: 0, failed: 0, grossNgn: 0, costNgn: 0, marginNgn: 0, commissionNgn: 0 });
    }
    return buckets.get(key)!;
  };

  const ledgerByBooking = new Map<number, { sale: number; cost: number; margin: number }>();
  for (const entry of ledger) {
    const current = ledgerByBooking.get(entry.booking_id) ?? { sale: 0, cost: 0, margin: 0 };
    if (entry.entry_type === 'SALE') current.sale += Number(entry.amount_ngn);
    if (entry.entry_type === 'SUPPLIER_COST') current.cost += Number(entry.amount_ngn);
    if (entry.entry_type === 'FEE') current.margin += Number(entry.amount_ngn);
    ledgerByBooking.set(entry.booking_id, current);
  }

  for (const booking of bookings) {
    const itinerary = (booking.itinerary ?? []) as Array<{ segments?: Array<{ airlineCode?: string; origin?: string; destination?: string }> }>;
    const firstSegment = itinerary[0]?.segments?.[0];
    let key = booking.created_at.toISOString().slice(0, 10);
    let label = key;
    if (groupBy === 'airline') {
      key = firstSegment?.airlineCode ?? 'UNKNOWN';
      label = key;
    } else if (groupBy === 'supplier') {
      const supplier = supplierMap.get(booking.supplier_id);
      key = supplier?.code ?? 'UNKNOWN';
      label = supplier?.name ?? key;
    } else if (groupBy === 'route') {
      key = `${firstSegment?.origin ?? '???'}-${firstSegment?.destination ?? '???'}`;
      label = key;
    }
    const bucket = bucketFor(key, label);
    bucket.bookings += 1;
    if (['CONFIRMED', 'TICKET_PENDING', 'SUPPLIER_PENDING'].includes(booking.status)) bucket.confirmed += 1;
    if (booking.status === 'SUPPLIER_FAILED' || booking.status === 'PAYMENT_FAILED') bucket.failed += 1;
    const financials = ledgerByBooking.get(booking.id);
    if (financials) {
      bucket.grossNgn += financials.sale;
      bucket.costNgn += financials.cost;
      bucket.marginNgn += financials.margin;
    }
    bucket.commissionNgn += (await convertMoney(Number(booking.commission), booking.supplier_currency, 'NGN')).amount;
  }

  const rows = [...buckets.values()]
    .map((bucket) => ({
      ...bucket,
      grossNgn: roundMoney(bucket.grossNgn),
      costNgn: roundMoney(bucket.costNgn),
      marginNgn: roundMoney(bucket.marginNgn),
      commissionNgn: roundMoney(bucket.commissionNgn),
      conversionRate: bucket.bookings ? roundMoney((bucket.confirmed / bucket.bookings) * 100) : 0,
    }))
    .sort((a, b) => (groupBy === 'day' ? a.key.localeCompare(b.key) : b.grossNgn - a.grossNgn));

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    groupBy,
    currency: 'NGN',
    totals: {
      bookings: bookings.length,
      confirmed: bookings.filter((booking) => ['CONFIRMED', 'TICKET_PENDING'].includes(booking.status)).length,
      failed: bookings.filter((booking) => ['SUPPLIER_FAILED', 'PAYMENT_FAILED'].includes(booking.status)).length,
      grossNgn: roundMoney([...ledgerByBooking.values()].reduce((sum, value) => sum + value.sale, 0)),
      costNgn: roundMoney([...ledgerByBooking.values()].reduce((sum, value) => sum + value.cost, 0)),
      marginNgn: roundMoney([...ledgerByBooking.values()].reduce((sum, value) => sum + value.margin, 0)),
    },
    rows,
    note: 'Gross = customer charges (NGN). Cost = supplier cost (NGN). Margin = markup. Refunds are separate ledger debits.',
  };
}

export async function adminFailureReport() {
  const rows = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightBookingOrder.findMany({
      where: {
        OR: [
          { status: 'SUPPLIER_FAILED' },
          { status: 'PAYMENT_FAILED' },
          { status: 'REFUND_PENDING' },
          { status: 'TICKET_PENDING' },
          { failure_code: { not: null } },
        ],
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    }),
  );
  const byCode = new Map<string, number>();
  for (const row of rows) {
    const code = row.failure_code ?? row.status;
    byCode.set(code, (byCode.get(code) ?? 0) + 1);
  }
  return {
    rows: rows.map((row) => ({
      bookingRef: row.booking_ref,
      status: row.status,
      paymentStatus: row.payment_status,
      failureCode: row.failure_code,
      failureReason: row.failure_reason,
      chargeAmount: Number(row.charge_amount),
      chargeCurrency: row.charge_currency,
      createdAt: row.created_at.toISOString(),
      pnr: row.pnr,
    })),
    summary: [...byCode.entries()].map(([code, count]) => ({ code, count })),
  };
}

// ---- Markup rules -----------------------------------------------------------

export async function adminListMarkupRules() {
  return withTenantContext(flightPlatformContext(), (db) =>
    db.flightMarkupRule.findMany({ orderBy: [{ priority: 'asc' }, { id: 'asc' }] }),
  );
}

export async function adminCreateMarkupRule(adminId: number, input: {
  supplierCode?: string | null;
  airlineCode?: string | null;
  origin?: string | null;
  destination?: string | null;
  cabin?: string | null;
  category?: string | null;
  commissionPercent?: number;
  markupPercent?: number;
  markupFixed?: number;
  priority?: number;
}) {
  // Percentages are capped at 100; markupFixed is a currency amount, not a
  // percentage, so it is only required to be non-negative.
  for (const [key, value] of Object.entries({
    commissionPercent: input.commissionPercent, markupPercent: input.markupPercent,
  })) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 100)) {
      throw createError(400, 'INVALID_MARKUP', `${key} must be a non-negative percentage ≤ 100`);
    }
  }
  if (input.markupFixed !== undefined && (!Number.isFinite(input.markupFixed) || input.markupFixed < 0)) {
    throw createError(400, 'INVALID_MARKUP', 'markupFixed must be a non-negative amount');
  }
  let supplierId: number | null = null;
  if (input.supplierCode) {
    const supplier = await withTenantContext(flightPlatformContext(), (db) =>
      db.flightSupplier.findUnique({ where: { code: input.supplierCode!.toUpperCase() }, select: { id: true } }),
    );
    if (!supplier) throw createError(404, 'SUPPLIER_NOT_FOUND', 'Unknown supplier');
    supplierId = supplier.id;
  }
  const row = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightMarkupRule.create({
      data: withTenantId({
        supplier_id: supplierId ?? undefined,
        airline_code: input.airlineCode?.toUpperCase() ?? undefined,
        origin: input.origin?.toUpperCase() ?? undefined,
        destination: input.destination?.toUpperCase() ?? undefined,
        cabin: input.cabin?.toUpperCase() ?? undefined,
        category: input.category?.toUpperCase() ?? undefined,
        commission_percent: dec(input.commissionPercent ?? 0),
        markup_percent: dec(input.markupPercent ?? 0),
        markup_fixed: dec(input.markupFixed ?? 0),
        priority: input.priority ?? 100,
        created_by: adminId,
      }),
    }),
  );
  await recordAdminAudit(adminId, 'FLIGHT_MARKUP_RULE_CREATED', 'flight_markup_rule', row.id, { ...input });
  return row;
}

export async function adminUpdateMarkupRule(adminId: number, ruleId: number, input: Record<string, unknown>) {
  const data: Prisma.FlightMarkupRuleUpdateInput = {};
  if (typeof input.commissionPercent === 'number') data.commission_percent = dec(input.commissionPercent);
  if (typeof input.markupPercent === 'number') data.markup_percent = dec(input.markupPercent);
  if (typeof input.markupFixed === 'number') data.markup_fixed = dec(input.markupFixed);
  if (typeof input.priority === 'number') data.priority = input.priority;
  if (typeof input.isActive === 'boolean') data.is_active = input.isActive;
  const row = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightMarkupRule.update({ where: { id: ruleId }, data }),
  );
  await recordAdminAudit(adminId, 'FLIGHT_MARKUP_RULE_UPDATED', 'flight_markup_rule', ruleId, { fields: Object.keys(input) });
  return row;
}

export async function adminDeleteMarkupRule(adminId: number, ruleId: number) {
  await withTenantContext(flightPlatformContext(), (db) => db.flightMarkupRule.delete({ where: { id: ruleId } }));
  await recordAdminAudit(adminId, 'FLIGHT_MARKUP_RULE_DELETED', 'flight_markup_rule', ruleId, {});
  return { deleted: true };
}

export {
  listSuppliers,
  updateSupplier,
  saveSupplierCredentials,
  testSupplierConnection,
  probeSupplierCoverage,
  getBookingForCustomer,
};
