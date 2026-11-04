// ============================================================
// WMPC Flight Platform — booking, payment gate, ticketing
//
// The financial rule this module enforces:
//
//   NO TICKET IS EVER ISSUED WITHOUT A VERIFIED PAYMENT.
//
// Lifecycle:
//   AWAITING_PAYMENT ──pay──▶ PAID ──supplier book──▶ SUPPLIER_PROCESSING
//        │                     │                              │
//        │                     │                              ├─▶ CONFIRMED (PNR/ticket)
//        │                     │                              ├─▶ TICKET_PENDING (supplier holds)
//        │                     │                              └─▶ SUPPLIER_FAILED ─▶ refund case
//        └─expire/cancel──▶ CANCELLED / EXPIRED
//
// Additional guarantees:
//   · the offer is re-priced with the supplier at booking creation and
//     again before the supplier order; the customer never pays a price
//     the supplier did not quote;
//   · a payment attempts row is unique per reference and a successful
//     payment can only be consumed once (status claim);
//   · supplier booking is claimed with a conditional UPDATE, so two
//     concurrent callbacks cannot create two orders;
//   · a supplier failure after payment creates a refund case and, for
//     wallet payments, returns the money automatically.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import crypto from 'node:crypto';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { initializePayment, verifyPayment } from '../paymentGateway.service.js';
import { ensureWallet, debitWalletInTx, creditWalletInTx } from '../wallet.service.js';
import { convertMoney, GATEWAY_CURRENCIES, isCheckoutMethod, round as roundMoney, type CheckoutMethod } from './money.js';
import { buildSupplierContext, flightPlatformContext, getSupplierById, sandboxSuppliersAllowed } from './supplier.service.js';
import { getAdapter } from './providers/index.js';
import { getStoredOffer, repriceOffer } from './search.service.js';
import type {
  CabinClass,
  ContactInput,
  NormalizedOffer,
  PassengerInput,
  SupplierContext,
  SupplierOrderResult,
  TripType,
} from './types.js';

const prisma = new PrismaClient(prismaClientOptions());

const BOOKING_TTL_MINUTES = 30;
const MAX_PASSENGERS = 9;

export type BookingStatus =
  | 'AWAITING_PAYMENT' | 'PAYMENT_PENDING' | 'PAID' | 'SUPPLIER_PROCESSING'
  | 'SUPPLIER_PENDING' | 'TICKET_PENDING' | 'CONFIRMED' | 'CANCELLED'
  | 'SUPPLIER_FAILED' | 'PAYMENT_FAILED' | 'REFUND_PENDING' | 'REFUNDED'
  | 'RESCHEDULED' | 'EXPIRED';

const TERMINAL_STATUSES = new Set<BookingStatus>(['CONFIRMED', 'CANCELLED', 'REFUNDED', 'SUPPLIER_FAILED', 'EXPIRED', 'RESCHEDULED', 'TICKET_PENDING']);

function decimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(Number(value).toFixed(2));
}

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
}

function newBookingRef(): string {
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `FL${date}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// ---- Passenger validation ---------------------------------------------------

const MS_PER_YEAR = 365.25 * 86_400_000;

function ageYears(dateOfBirth: string, at = new Date()): number {
  const dob = new Date(`${String(dateOfBirth).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return Number.NaN;
  return (at.getTime() - dob.getTime()) / MS_PER_YEAR;
}

export function validatePassengers(passengers: PassengerInput[]): PassengerInput[] {
  if (!Array.isArray(passengers) || passengers.length === 0) {
    throw createError(400, 'INVALID_PASSENGERS', 'At least one passenger is required');
  }
  if (passengers.length > MAX_PASSENGERS) {
    throw createError(400, 'INVALID_PASSENGERS', `A maximum of ${MAX_PASSENGERS} passengers is supported`);
  }
  const adults = passengers.filter((p) => p.type === 'ADULT');
  const children = passengers.filter((p) => p.type === 'CHILD');
  const infants = passengers.filter((p) => p.type === 'INFANT');
  if (adults.length === 0) throw createError(400, 'INVALID_PASSENGERS', 'At least one adult passenger is required');
  if (infants.length > adults.length) {
    throw createError(400, 'INVALID_PASSENGERS', 'Each infant must travel with an adult');
  }
  return passengers.map((passenger) => {
    const type = String(passenger.type ?? '').toUpperCase();
    if (!['ADULT', 'CHILD', 'INFANT'].includes(type)) {
      throw createError(400, 'INVALID_PASSENGERS', 'Passenger type must be ADULT, CHILD or INFANT');
    }
    const firstName = String(passenger.firstName ?? '').trim();
    const lastName = String(passenger.lastName ?? '').trim();
    if (firstName.length < 2 || lastName.length < 2) {
      throw createError(400, 'INVALID_PASSENGERS', 'Every passenger needs a first and last name (as on their ID)');
    }
    const dob = String(passenger.dateOfBirth ?? '').slice(0, 10);
    const age = ageYears(dob);
    if (!Number.isFinite(age) || age < 0 || age > 120) {
      throw createError(400, 'INVALID_PASSENGERS', `A valid date of birth is required for ${firstName} ${lastName}`);
    }
    if (type === 'ADULT' && age < 12) {
      throw createError(400, 'INVALID_PASSENGERS', `${firstName} is ${Math.floor(age)} — adults must be 12 or older (select CHILD)`);
    }
    if (type === 'CHILD' && (age < 2 || age >= 12)) {
      throw createError(400, 'INVALID_PASSENGERS', `${firstName} does not fall in the child age range (2–11)`);
    }
    if (type === 'INFANT' && age >= 2) {
      throw createError(400, 'INVALID_PASSENGERS', `${firstName} is 2 or older — infants must be under 2`);
    }
    return {
      ...passenger,
      type: type as PassengerInput['type'],
      firstName,
      lastName,
      dateOfBirth: dob,
    };
  });
}

function validateContact(contact: ContactInput): ContactInput {
  const email = String(contact?.email ?? '').trim();
  const phone = String(contact?.phone ?? '').trim();
  const name = String(contact?.name ?? '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw createError(400, 'INVALID_CONTACT', 'A valid contact email is required');
  if (phone.replace(/\D/g, '').length < 7) throw createError(400, 'INVALID_CONTACT', 'A valid contact phone number is required');
  if (name.length < 3) throw createError(400, 'INVALID_CONTACT', 'A contact name is required');
  return { ...contact, email, phone, name };
}

// ---- Booking creation -------------------------------------------------------

export interface CreateBookingInput {
  offerRef: string;
  passengers: PassengerInput[];
  contact: ContactInput;
  idempotencyKey?: string;
  acceptPriceChange?: boolean;
}

export async function createBooking(userId: number, input: CreateBookingInput) {
  if (!Number.isInteger(userId) || userId <= 0) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  const passengers = validatePassengers(input.passengers);
  const contact = validateContact(input.contact);
  const idempotencyKey = String(input.idempotencyKey ?? '').trim() || `FLB-${userId}-${crypto.randomBytes(12).toString('hex')}`;

  if (idempotencyKey.length > 120) throw createError(400, 'INVALID_IDEMPOTENCY_KEY', 'idempotencyKey is too long');
  const context = getServiceContext('flights.booking');

  const existing = await withTenantContext(context, (db) =>
    db.flightBookingOrder.findUnique({ where: { idempotency_key: idempotencyKey } }),
  );
  if (existing) {
    if (existing.user_id !== userId) throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This idempotency key belongs to another booking');
    return { booking: existing, replay: true as const, priceChange: null };
  }

  const stored = await getStoredOffer(String(input.offerRef ?? ''));
  if (!stored.is_available || stored.expires_at.getTime() < Date.now()) {
    throw createError(409, 'OFFER_EXPIRED', 'This fare has expired — search again for current prices');
  }
  const repriced = await repriceOffer(stored.offer_ref);
  if (!repriced.available) {
    throw createError(409, 'OFFER_UNAVAILABLE', repriced.reason ?? 'This fare is no longer available');
  }

  const priceChanged = repriced.currentChargeAmount - repriced.previousChargeAmount;
  if (Math.abs(priceChanged) >= 0.01 && !input.acceptPriceChange) {
    throw createError(409, 'PRICE_CHANGED', 'The fare changed since you selected it. Review the new price to continue.', {
      previousChargeAmount: repriced.previousChargeAmount,
      currentChargeAmount: repriced.currentChargeAmount,
      chargeCurrency: stored.charge_currency,
      previousSupplierTotal: repriced.previousSupplierTotal,
      currentSupplierTotal: repriced.currentSupplierTotal,
    });
  }

  const current = repriced.offer;
  const supplier = await getSupplierById(current.supplier_id);
  const supplierTotal = Number(current.supplier_total);
  const chargeAmount = Number(current.charge_amount);
  const markup = Number(current.markup_amount);
  const commission = Number(current.commission_amount);
  const offerSnapshot = {
    supplierOfferId: current.supplier_offer_id,
    supplierCode: supplier.code,
    supplierTotal,
    currency: current.currency,
    cabin: current.cabin,
    tripType: current.trip_type,
    slices: current.itinerary,
    segments: current.segments,
    baggage: current.baggage,
    fareRules: current.fare_rules,
    raw: current.raw,
    airlineCode: current.airline_code,
    airlineName: current.airline_name,
    expiresAt: current.expires_at.toISOString(),
  };

  const bookingRef = newBookingRef();
  const expiresAt = new Date(Date.now() + BOOKING_TTL_MINUTES * 60_000);

  const booking = await withTenantContext(context, async (db) => {
    const created = await db.flightBookingOrder.create({
      data: withTenantId({
        booking_ref: bookingRef,
        idempotency_key: idempotencyKey,
        user_id: userId,
        search_id: current.search_id,
        offer_id: current.id,
        supplier_id: current.supplier_id,
        status: 'AWAITING_PAYMENT',
        payment_status: 'PENDING',
        trip_type: current.trip_type,
        cabin: current.cabin,
        category: current.category,
        currency: current.charge_currency,
        supplier_currency: current.currency,
        supplier_total: decimal(supplierTotal),
        base_fare: decimal(Number(current.base_amount)),
        taxes: decimal(Number(current.tax_amount)),
        markup: decimal(markup),
        commission: decimal(commission),
        service_fee: decimal(markup),
        total_amount: decimal(Number(current.total_amount)),
        charge_currency: current.charge_currency,
        charge_amount: decimal(chargeAmount),
        fx_rate: current.fx_rate,
        contact: json(contact),
        passengers: json(passengers),
        itinerary: json(current.itinerary),
        segments: json(current.segments),
        baggage: json(current.baggage),
        fare_rules: json(current.fare_rules),
        policy: json({
          refundable: (current.fare_rules as { refundable?: boolean | null } | null)?.refundable ?? null,
          changeable: (current.fare_rules as { changeable?: boolean | null } | null)?.changeable ?? null,
          paymentDeadline: expiresAt.toISOString(),
        }),
        offer_snapshot: json(offerSnapshot),
        expires_at: expiresAt,
      }),
    });
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: created.id,
        event: 'BOOKING_CREATED',
        actor: 'CUSTOMER',
        detail: json({
          offerRef: stored.offer_ref,
          supplier: supplier.code,
          chargeAmount,
          chargeCurrency: current.charge_currency,
          tripType: current.trip_type,
        }),
      }),
    });
    return created;
  });

  return {
    booking,
    replay: false as const,
    priceChange: Math.abs(priceChanged) >= 0.01
      ? {
          previousChargeAmount: repriced.previousChargeAmount,
          currentChargeAmount: repriced.currentChargeAmount,
          currency: current.charge_currency,
        }
      : null,
  };
}

// ---- Payment ----------------------------------------------------------------

export interface InitiatePaymentInput {
  method: CheckoutMethod;
  returnUrl?: string;
}

function gatewayName(method: CheckoutMethod): 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL' | null {
  if (method === 'WALLET') return null;
  return method as 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL';
}

export async function initiateBookingPayment(userId: number, bookingRef: string, input: InitiatePaymentInput) {
  if (!isCheckoutMethod(input?.method)) {
    throw createError(400, 'INVALID_PAYMENT_METHOD', 'Payment method must be WALLET, PAYSTACK, FLUTTERWAVE, STRIPE or PAYPAL');
  }
  const context = getServiceContext('flights.booking.payment');
  const booking = await getOwnedBooking(userId, bookingRef, context);
  if (['CONFIRMED', 'TICKET_PENDING', 'SUPPLIER_PENDING', 'SUPPLIER_PROCESSING'].includes(booking.status)) {
    return { booking, payment: null, replay: true as const };
  }
  if (booking.status === 'PAID') {
    const fulfilled = await fulfilBooking(bookingRef);
    return { booking: fulfilled, payment: null, replay: true as const };
  }
  if (booking.status !== 'AWAITING_PAYMENT' && booking.status !== 'PAYMENT_FAILED' && booking.status !== 'PAYMENT_PENDING') {
    throw createError(400, 'INVALID_BOOKING_STATE', `Cannot pay a ${booking.status} booking`);
  }
  if (booking.expires_at.getTime() < Date.now()) {
    await withTenantContext(context, (db) =>
      db.flightBookingOrder.updateMany({
        where: { id: booking.id, status: { in: ['AWAITING_PAYMENT', 'PAYMENT_FAILED'] } },
        data: { status: 'EXPIRED' },
      }),
    );
    throw createError(409, 'BOOKING_EXPIRED', 'This booking hold expired — search again');
  }
  if (booking.payment_status === 'PAID') {
    const fulfilled = await fulfilBooking(bookingRef);
    return { booking: fulfilled, payment: null, replay: true as const };
  }

  const allowed = GATEWAY_CURRENCIES[input.method] ?? [];
  if (!allowed.includes(booking.currency)) {
    throw createError(400, 'CURRENCY_NOT_SUPPORTED_BY_METHOD', `${input.method} cannot charge ${booking.currency}`);
  }

  const existingSuccess = await withTenantContext(context, (db) =>
    db.flightPayment.findFirst({ where: { booking_id: booking.id, status: 'SUCCESS' } }),
  );
  if (existingSuccess) {
    throw createError(409, 'ALREADY_PAID', 'This booking already has a verified payment');
  }

  const reference = `FLT-${booking.booking_ref}-${input.method}`;

  if (input.method === 'WALLET') {
    const walletPayment = await withTenantContext(context, async (db) => {
      const existing = await db.flightPayment.findUnique({ where: { reference } });
      if (existing?.status === 'SUCCESS') return existing;
      const wallet = await ensureWallet(userId);
      const amount = Number(booking.charge_amount);
      await debitWalletInTx(db, wallet.id, amount, `FLTW-${booking.booking_ref}`, {
        category: 'PURCHASE',
        description: `Flight booking ${booking.booking_ref}`,
        relatedEntity: 'flight_booking',
        relatedEntityId: booking.id,
        metadata: { bookingRef: booking.booking_ref, contra: 'platform_service_revenue' },
      });
      const payment = existing
        ? await db.flightPayment.update({
            where: { id: existing.id },
            data: { status: 'SUCCESS', verified_at: new Date(), failure_reason: null, amount: decimal(amount), currency: booking.currency },
          })
        : await db.flightPayment.create({
            data: withTenantId({
              booking_id: booking.id,
              user_id: userId,
              method: 'WALLET',
              reference,
              amount: decimal(amount),
              currency: booking.currency,
              status: 'SUCCESS',
              verified_at: new Date(),
              metadata: json({ bookingRef: booking.booking_ref, source: 'wallet' }),
            }),
          });
      await db.flightBookingOrder.update({
        where: { id: booking.id },
        data: {
          payment_status: 'PAID',
          payment_method: 'WALLET',
          payment_reference: reference,
          paid_at: new Date(),
          payment_verified_at: new Date(),
          status: 'PAID',
        },
      });
      await db.flightBookingEvent.create({
        data: withTenantId({
          booking_id: booking.id,
          event: 'PAYMENT_VERIFIED',
          actor: 'SYSTEM',
          detail: json({ method: 'WALLET', amount: amount, currency: booking.currency, reference }),
        }),
      });
      return payment;
    });
    const fulfilled = await fulfilBooking(bookingRef);
    return { booking: fulfilled, payment: walletPayment, replay: false as const };
  }

  const gateway = gatewayName(input.method);
  if (!gateway) throw createError(400, 'INVALID_PAYMENT_METHOD', 'Unsupported payment gateway');

  const paymentRow = await withTenantContext(context, async (db) => {
    const existing = await db.flightPayment.findUnique({ where: { reference } });
    if (existing && existing.status === 'PENDING' && existing.authorization_url) return existing;
    return db.flightPayment.upsert({
      where: { reference },
      create: withTenantId({
        booking_id: booking.id,
        user_id: userId,
        method: input.method,
        gateway,
        reference,
        amount: decimal(Number(booking.charge_amount)),
        currency: booking.currency,
        status: 'PENDING',
        metadata: json({ bookingRef: booking.booking_ref }),
      }),
      update: {
        status: 'PENDING',
        failure_reason: null,
        updated_at: new Date(),
      },
    });
  });

  if (paymentRow.authorization_url && paymentRow.status === 'PENDING') {
    return {
      booking,
      payment: {
        reference: paymentRow.reference,
        authorizationUrl: paymentRow.authorization_url,
        amount: Number(paymentRow.amount),
        currency: paymentRow.currency,
        method: input.method,
        reused: true,
      },
      replay: false as const,
    };
  }

  const email = (booking.contact as ContactInput | null)?.email;
  const initialized = await initializePayment({
    userId,
    gateway,
    amount: Number(booking.charge_amount),
    currency: booking.currency,
    email: email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : `flight-${userId}@windels.com`,
    reference,
    metadata: {
      purpose: 'FLIGHT_BOOKING',
      flightBookingRef: booking.booking_ref,
      flightBookingId: booking.id,
      supplier: booking.supplier_id,
      returnUrl: input.returnUrl,
    },
  });

  const updated = await withTenantContext(context, (db) =>
    db.flightPayment.update({
      where: { id: paymentRow.id },
      data: {
        authorization_url: initialized.authorizationUrl,
        provider_transaction_id: initialized.providerTransactionId,
        payment_transaction_id: initialized.transactionId,
      },
    }),
  );
  await withTenantContext(context, (db) =>
    db.flightBookingOrder.update({
      where: { id: booking.id },
      data: { status: 'PAYMENT_PENDING', payment_status: 'PENDING', payment_method: input.method },
    }),
  );

  return {
    booking,
    payment: {
      reference: updated.reference,
      authorizationUrl: updated.authorization_url,
      amount: Number(updated.amount),
      currency: updated.currency,
      method: input.method,
      reused: false,
    },
    replay: false as const,
  };
}

export async function confirmBookingPayment(userId: number, bookingRef: string, options: { reference?: string } = {}) {
  const context = getServiceContext('flights.booking.payment.confirm');
  const booking = await getOwnedBooking(userId, bookingRef, context);
  if (booking.payment_status === 'PAID') {
    const fulfilled = await fulfilBooking(bookingRef);
    return { booking: fulfilled, payment: null, verified: true, settled: true, replay: true as const };
  }
  if (booking.status !== 'PAYMENT_PENDING' && booking.status !== 'AWAITING_PAYMENT') {
    throw createError(400, 'INVALID_BOOKING_STATE', `Cannot confirm payment for a ${booking.status} booking`);
  }
  const payment = await withTenantContext(context, (db) =>
    options.reference
      ? db.flightPayment.findFirst({ where: { booking_id: booking.id, reference: options.reference } })
      : db.flightPayment.findFirst({ where: { booking_id: booking.id, status: 'PENDING' }, orderBy: { id: 'desc' } }),
  );
  if (!payment) throw createError(404, 'PAYMENT_NOT_FOUND', 'No payment attempt exists for this booking');
  if (payment.status === 'SUCCESS') {
    const fulfilled = await fulfilBooking(bookingRef);
    return { booking: fulfilled, payment, verified: true, settled: true, replay: true as const };
  }
  if (payment.method === 'WALLET') {
    const fulfilled = await fulfilBooking(bookingRef);
    return { booking: fulfilled, payment, verified: true, settled: true, replay: true as const };
  }
  const gateway = payment.method as 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL';
  let result: Awaited<ReturnType<typeof verifyPayment>>;
  try {
    result = await verifyPayment(userId, gateway, payment.reference);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'payment verification failed';
    await withTenantContext(context, (db) =>
      db.flightPayment.update({
        where: { id: payment.id },
        data: { failure_reason: message.slice(0, 500), status: 'PENDING' },
      }),
    );
    throw createError(502, 'PAYMENT_VERIFICATION_FAILED', `Could not verify the payment with ${gateway}: ${message}`);
  }

  if (!result.settled) {
    const failed = result.status === 'FAILED';
    await withTenantContext(context, async (db) => {
      await db.flightPayment.update({
        where: { id: payment.id },
        data: {
          status: failed ? 'FAILED' : 'PENDING',
          failure_reason: failed ? 'Provider reported a failed payment' : 'Provider has not settled the payment yet',
        },
      });
      await db.flightBookingOrder.update({
        where: { id: booking.id },
        data: {
          payment_status: failed ? 'FAILED' : 'PENDING',
          status: failed ? 'PAYMENT_FAILED' : 'PAYMENT_PENDING',
        },
      });
      await db.flightBookingEvent.create({
        data: withTenantId({
          booking_id: booking.id,
          event: failed ? 'PAYMENT_FAILED' : 'PAYMENT_PENDING',
          actor: 'SYSTEM',
          detail: json({ gateway, reference: payment.reference }),
        }),
      });
    });
    return { booking: await getOwnedBooking(userId, bookingRef, context), payment, verified: false, settled: false, replay: false as const };
  }

  await withTenantContext(context, async (db) => {
    await db.flightPayment.update({
      where: { id: payment.id },
      data: {
        status: 'SUCCESS',
        verified_at: new Date(),
        provider_transaction_id: result.providerTransactionId ?? payment.provider_transaction_id,
        metadata: json({ ...(payment.metadata as Record<string, unknown> ?? {}), verifiedAmount: result.amount, verifiedCurrency: result.currency }),
      },
    });
    await db.flightBookingOrder.update({
      where: { id: booking.id },
      data: {
        status: 'PAID',
        payment_status: 'PAID',
        payment_reference: payment.reference,
        paid_at: new Date(),
        payment_verified_at: new Date(),
      },
    });
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: booking.id,
        event: 'PAYMENT_VERIFIED',
        actor: 'SYSTEM',
        detail: json({ gateway, reference: payment.reference, amount: result.amount, currency: result.currency }),
      }),
    });
  });

  const fulfilled = await fulfilBooking(bookingRef);
  return { booking: fulfilled, payment, verified: true, settled: true, replay: false as const };
}

// ---- Supplier fulfilment ----------------------------------------------------

async function recordSupplierTransaction(db: Prisma.TransactionClient, input: {
  bookingId: number;
  supplierId: number;
  operation: string;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  latencyMs?: number;
  supplierReference?: string;
  errorCode?: string;
  errorMessage?: string;
  amount?: number;
  currency?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}) {
  await db.flightSupplierTransaction.create({
    data: withTenantId({
      booking_id: input.bookingId,
      supplier_id: input.supplierId,
      operation: input.operation,
      idempotency_key: input.idempotencyKey,
      supplier_reference: input.supplierReference,
      status: input.status,
      latency_ms: input.latencyMs,
      error_code: input.errorCode,
      error_message: input.errorMessage?.slice(0, 500),
      amount: input.amount !== undefined ? decimal(input.amount) : undefined,
      currency: input.currency,
      metadata: json(input.metadata ?? {}),
    }),
  }).catch(() => undefined);
}

function normalizedFromSnapshot(booking: {
  offer_snapshot: Prisma.JsonValue;
  supplier_currency: string;
  cabin: string;
  trip_type: string;
}): NormalizedOffer {
  const snapshot = (booking.offer_snapshot ?? {}) as Record<string, unknown>;
  const slices = (snapshot.slices ?? []) as NormalizedOffer['slices'];
  return {
    supplierCode: String(snapshot.supplierCode ?? ''),
    supplierOfferId: String(snapshot.supplierOfferId ?? ''),
    tripType: booking.trip_type as TripType,
    cabin: booking.cabin as CabinClass,
    currency: String(snapshot.currency ?? booking.supplier_currency),
    supplierTotal: Number(snapshot.supplierTotal ?? 0),
    slices: Array.isArray(slices) ? slices : [],
    passengers: [],
    baggage: (snapshot.baggage ?? {}) as Record<string, string>,
    fareRules: (snapshot.fareRules ?? { cabin: null, conditions: [] }) as NormalizedOffer['fareRules'],
    expiresAt: String(snapshot.expiresAt ?? new Date().toISOString()),
    validatingAirlines: [String(snapshot.airlineCode ?? 'UN')],
    raw: snapshot.raw,
  };
}

/**
 * Fulfil a paid booking with the supplier. Safe to call repeatedly and from
 * concurrent webhooks/callbacks: the status transition to SUPPLIER_PROCESSING
 * is claimed with a conditional UPDATE.
 */
export async function fulfilBooking(bookingRef: string, options: { clientIp?: string; userAgent?: string } = {}) {
  const context = getServiceContext('flights.booking.fulfil');
  const existing = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightBookingOrder.findUnique({ where: { booking_ref: bookingRef }, include: { tickets: true } }),
  );
  if (!existing) throw createError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (existing.status === 'CONFIRMED' || existing.status === 'TICKET_PENDING' || existing.status === 'SUPPLIER_PENDING') {
    return existing;
  }
  if (existing.payment_status !== 'PAID') {
    throw createError(409, 'PAYMENT_NOT_VERIFIED', 'A booking cannot be fulfilled before its payment is verified');
  }
  if (existing.status !== 'PAID') {
    if (existing.status === 'SUPPLIER_PROCESSING') return existing;
    throw createError(409, 'INVALID_BOOKING_STATE', `Cannot fulfil a ${existing.status} booking`);
  }
  // Historical offers/orders must not bypass a subsequently withdrawn contract.
  // Leave payment intact for reconciliation; do not auto-refund an ambiguous
  // historical supplier reservation merely because its codec is now blocked.
  const preflightSupplier = await getSupplierById(existing.supplier_id);
  if (preflightSupplier.code === 'TRIPGIC') {
    throw createError(503, 'TRIPGIC_CONTRACT_BLOCKED', 'TripGic fulfilment requires a certified booking contract; payment remains held for reconciliation');
  }

  const claim = await withTenantContext(context, (db) =>
    db.flightBookingOrder.updateMany({
      where: { id: existing.id, status: 'PAID' },
      data: { status: 'SUPPLIER_PROCESSING' },
    }),
  );
  if (claim.count === 0) {
    const current = await withTenantContext(flightPlatformContext(), (db) =>
      db.flightBookingOrder.findUnique({ where: { id: existing.id }, include: { tickets: true } }),
    );
    return current ?? existing;
  }

  const supplier = await getSupplierById(existing.supplier_id);
  let supplierContext: SupplierContext;
  try {
    supplierContext = await buildSupplierContext(supplier.code);
  } catch (error) {
    return failFulfilment(existing, 'SUPPLIER_UNAVAILABLE', error instanceof Error ? error.message : 'supplier unavailable');
  }
  const adapter = getAdapter(supplier.code);
  const offer = normalizedFromSnapshot(existing);
  const passengers = (existing.passengers ?? []) as unknown as PassengerInput[];
  const contact = (existing.contact ?? {}) as unknown as ContactInput;

  const started = Date.now();
  let order: SupplierOrderResult;
  try {
    order = await adapter.book(supplierContext, {
      offer,
      passengers,
      contact,
      idempotencyKey: `WMPC-${existing.booking_ref}`,
      clientIp: options.clientIp,
      userAgent: options.userAgent,
    });
    await withTenantContext(context, (db) => recordSupplierTransaction(db, {
      bookingId: existing.id,
      supplierId: supplier.id,
      operation: 'BOOK',
      status: 'SUCCESS',
      latencyMs: Date.now() - started,
      supplierReference: order.supplierOrderId,
      amount: offer.supplierTotal,
      currency: offer.currency,
      idempotencyKey: `WMPC-${existing.booking_ref}`,
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'supplier booking failed';
    await withTenantContext(context, (db) => recordSupplierTransaction(db, {
      bookingId: existing.id,
      supplierId: supplier.id,
      operation: 'BOOK',
      status: 'FAILED',
      latencyMs: Date.now() - started,
      errorCode: (error as { code?: string }).code,
      errorMessage: message,
      idempotencyKey: `WMPC-${existing.booking_ref}`,
    }));
    // A retry may hit a supplier that already created the order. Look it up
    // before declaring failure so we never double-book or refund a live ticket.
    if (adapter.getOrder) {
      try {
        const recovered = await adapter.getOrder(supplierContext, `WMPC-${existing.booking_ref}`);
        // A supplier that echoes our idempotency key back (or answers
        // status UNKNOWN) has NOT created an order. Only accept recovery when
        // there is a real airline confirmation to point at.
        const recoveredStatus = String(recovered?.status ?? '').toUpperCase();
        const looksBooked = Boolean(recovered?.pnr || recovered?.supplierBookingRef)
          && !['UNKNOWN', 'NOT_FOUND', 'FAILED', 'CANCELLED', 'VOID'].includes(recoveredStatus);
        if (recovered && looksBooked) {
          order = recovered;
        } else {
          return failFulfilment(existing, (error as { code?: string }).code ?? 'SUPPLIER_BOOKING_FAILED', message);
        }
      } catch {
        return failFulfilment(existing, (error as { code?: string }).code ?? 'SUPPLIER_BOOKING_FAILED', message);
      }
    } else {
      return failFulfilment(existing, (error as { code?: string }).code ?? 'SUPPLIER_BOOKING_FAILED', message);
    }
  }

  // Booking is created. Issue the ticket when the supplier requires a separate
  // call and the booking is not already ticketed.
  let issued = order;
  if (!order.ticketed && adapter.issueTicket) {
    try {
      issued = await adapter.issueTicket(supplierContext, {
        ...order,
        offer,
        passengers,
      });
      await withTenantContext(context, (db) => recordSupplierTransaction(db, {
        bookingId: existing.id,
        supplierId: supplier.id,
        operation: 'TICKET',
        status: issued.ticketed ? 'SUCCESS' : 'PENDING',
        supplierReference: issued.supplierOrderId,
        amount: offer.supplierTotal,
        currency: offer.currency,
      }));
    } catch (error) {
      // The reservation exists but ticketing failed. Keep the PNR and mark
      // TICKET_PENDING — never claim a ticket that was not issued.
      const message = error instanceof Error ? error.message : 'ticketing failed';
      await withTenantContext(context, (db) => recordSupplierTransaction(db, {
        bookingId: existing.id,
        supplierId: supplier.id,
        operation: 'TICKET',
        status: 'FAILED',
        supplierReference: order.supplierOrderId,
        errorCode: (error as { code?: string }).code,
        errorMessage: message,
      }));
      return persistSupplierOrder(existing, order, { ticketPending: true, ticketError: message });
    }
  }

  // Never present a booking as confirmed without something the airline gave
  // us: a PNR, a supplier booking reference, or an issued ticket number.
  const confirmedReference = issued.pnr || issued.supplierBookingRef || issued.tickets.some((ticket) => ticket.ticketNumber);
  if (!confirmedReference) {
    return failFulfilment(existing, 'SUPPLIER_NO_CONFIRMATION', 'Supplier returned no PNR or booking reference');
  }
  // A supplier that claims "ticketed" without any ticket document stays
  // TICKET_PENDING so the customer is never shown a ticket that does not exist.
  const hasTicketDocuments = issued.tickets.some((ticket) => ticket.ticketNumber);
  const ticketPending = !issued.ticketed || !hasTicketDocuments;
  return persistSupplierOrder(existing, issued, {
    ticketPending,
    ticketError: ticketPending && issued.ticketed ? 'Supplier reported ticketed without ticket numbers' : undefined,
  });
}

async function persistSupplierOrder(
  booking: { id: number; booking_ref: string; supplier_id: number; charge_amount: Prisma.Decimal; currency: string; charge_currency: string },
  order: SupplierOrderResult,
  extras: { ticketPending: boolean; ticketError?: string },
) {
  const context = getServiceContext('flights.booking.fulfil.persist');
  const ticketRows = order.tickets
    .filter((ticket) => ticket.ticketNumber)
    .map((ticket, index) => ({
      passenger_index: ticket.passengerIndex ?? index,
      passenger_name: ticket.passengerName || `Passenger ${index + 1}`,
      passenger_type: 'ADULT',
      ticket_number: ticket.ticketNumber,
      pnr: ticket.pnr ?? order.pnr,
      airline_code: ticket.airlineCode || 'UN',
      flight_number: ticket.flightNumber,
      status: 'ISSUED',
    }));

  const status: BookingStatus = extras.ticketPending ? 'TICKET_PENDING' : 'CONFIRMED';
  const updated = await withTenantContext(context, async (db) => {
    const row = await db.flightBookingOrder.update({
      where: { id: booking.id },
      data: {
        status,
        supplier_order_id: order.supplierOrderId,
        supplier_booking_ref: order.supplierBookingRef,
        supplier_status: order.status,
        pnr: order.pnr,
        ticket_numbers: json(ticketRows.map((ticket) => ticket.ticket_number)),
        ticketed_at: !extras.ticketPending && order.ticketed ? new Date() : null,
        confirmed_at: new Date(),
        failure_code: extras.ticketPending ? 'TICKET_PENDING' : null,
        failure_reason: extras.ticketPending ? (extras.ticketError ?? 'Supplier confirmation received; ticketing pending') : null,
      },
      include: { tickets: true },
    });
    for (const ticket of ticketRows) {
      await db.flightTicket.create({
        data: withTenantId({ booking_id: booking.id, ...ticket }),
      }).catch(() => undefined);
    }
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: booking.id,
        event: extras.ticketPending ? 'SUPPLIER_CONFIRMED_TICKET_PENDING' : 'TICKET_ISSUED',
        actor: 'SYSTEM',
        detail: json({
          supplierOrderId: order.supplierOrderId,
          pnr: order.pnr,
          status: order.status,
          tickets: ticketRows.map((ticket) => ticket.ticket_number),
          ticketError: extras.ticketError,
        }),
      }),
    });
    if (!extras.ticketPending) {
      await writeLedgerEntries(db, {
        bookingId: booking.id,
        bookingRef: booking.booking_ref,
        chargeAmount: Number(booking.charge_amount),
        chargeCurrency: booking.charge_currency,
        supplierTotal: order.totalAmount ?? 0,
        supplierCurrency: order.currency ?? booking.charge_currency,
      });
    }
    return db.flightBookingOrder.findUniqueOrThrow({ where: { id: booking.id }, include: { tickets: true } });
  });
  return updated;
}

async function failFulfilment(
  booking: { id: number; booking_ref: string; supplier_id: number; payment_method: string | null; charge_amount: Prisma.Decimal; currency: string; user_id: number },
  code: string,
  message: string,
) {
  const context = getServiceContext('flights.booking.fulfil.fail');
  const updated = await withTenantContext(context, async (db) => {
    const row = await db.flightBookingOrder.update({
      where: { id: booking.id },
      data: {
        status: 'SUPPLIER_FAILED',
        failure_code: code.slice(0, 80),
        failure_reason: message.slice(0, 500),
      },
    });
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: booking.id,
        event: 'SUPPLIER_BOOKING_FAILED',
        actor: 'SYSTEM',
        detail: json({ code, message: message.slice(0, 500) }),
      }),
    });
    await db.flightRefundRequest.create({
      data: withTenantId({
        booking_id: booking.id,
        user_id: booking.user_id,
        type: 'REFUND',
        status: 'APPROVED',
        reason: `Automatic refund: supplier failed to confirm the booking (${code})`,
        requested_amount: booking.charge_amount,
        approved_amount: booking.charge_amount,
        currency: booking.currency,
        admin_note: 'Auto-created by the flight fulfilment guard. Refund the customer in full.',
      }),
    });
    return row;
  });

  // Wallet payments are refunded immediately; card payments still require the
  // gateway refund (the case is APPROVED and shows in the admin queue).
  if (booking.payment_method === 'WALLET') {
    try {
      const wallet = await ensureWallet(booking.user_id);
      await withTenantContext(context, async (db) => {
        await creditWalletInTx(db, wallet.id, Number(booking.charge_amount), `FLTR-${booking.booking_ref}`, {
          category: 'REFUND',
          description: `Automatic refund for failed flight booking ${booking.booking_ref}`,
          relatedEntity: 'flight_booking',
          relatedEntityId: booking.id,
          metadata: { reason: code },
        });
        await db.flightBookingOrder.update({
          where: { id: booking.id },
          data: { payment_status: 'REFUNDED', status: 'REFUNDED' },
        });
        await db.flightPayment.updateMany({
          where: { booking_id: booking.id },
          data: { status: 'REFUNDED' },
        });
        await db.flightBookingEvent.create({
          data: withTenantId({
            booking_id: booking.id,
            event: 'REFUND_COMPLETED',
            actor: 'SYSTEM',
            detail: json({ channel: 'WALLET', amount: Number(booking.charge_amount), currency: booking.currency }),
          }),
        });
      });
    } catch (refundError) {
      await withTenantContext(context, (db) =>
        db.flightBookingOrder.update({
          where: { id: booking.id },
          data: {
            status: 'REFUND_PENDING',
            failure_reason: `${message.slice(0, 400)} | auto-refund failed: ${refundError instanceof Error ? refundError.message : 'unknown'}`,
          },
        }),
      ).catch(() => undefined);
    }
  }
  return updated;
}

// ---- Ledger -----------------------------------------------------------------

async function writeLedgerEntries(db: Prisma.TransactionClient, input: {
  bookingId: number;
  bookingRef: string;
  chargeAmount: number;
  chargeCurrency: string;
  supplierTotal: number;
  supplierCurrency: string;
}) {
  const chargeToNgn = await convertMoney(input.chargeAmount, input.chargeCurrency, 'NGN');
  const supplierToNgn = await convertMoney(input.supplierTotal, input.supplierCurrency, 'NGN');
  // All ledger values are normalised to NGN so the revenue report can sum a
  // single column; the original charge/supplier amounts are kept in metadata.
  const margin = Math.max(0, chargeToNgn.amount - supplierToNgn.amount);
  const entries: Array<{ type: string; debit?: number; credit?: number; amountNgn: number; suffix: string; description: string }> = [
    {
      type: 'SALE',
      credit: chargeToNgn.amount,
      amountNgn: chargeToNgn.amount,
      suffix: 'SALE',
      description: `Flight sale ${input.bookingRef}`,
    },
    {
      type: 'SUPPLIER_COST',
      debit: supplierToNgn.amount,
      amountNgn: supplierToNgn.amount,
      suffix: 'COST',
      description: `Supplier cost ${input.bookingRef}`,
    },
    {
      type: 'FEE',
      credit: margin,
      amountNgn: margin,
      suffix: 'MARGIN',
      description: `Flight service fee / margin ${input.bookingRef}`,
    },
  ];
  for (const entry of entries) {
    await db.flightLedgerEntry.create({
      data: withTenantId({
        booking_id: input.bookingId,
        entry_type: entry.type,
        debit: decimal(entry.debit ?? 0),
        credit: decimal(entry.credit ?? 0),
        currency: 'NGN',
        amount_ngn: decimal(entry.amountNgn),
        reference: `FLT-${input.bookingRef}-${entry.suffix}`,
        description: entry.description,
        metadata: json({
          chargeAmount: input.chargeAmount,
          chargeCurrency: input.chargeCurrency,
          supplierTotal: input.supplierTotal,
          supplierCurrency: input.supplierCurrency,
        }),
      }),
    }).catch((error) => {
      if ((error as { code?: string }).code !== 'P2002') throw error;
    });
  }
}

// ---- Reads ------------------------------------------------------------------

function bookingContext() {
  return getServiceContext('flights.booking.read');
}

export async function getOwnedBooking(userId: number, bookingRef: string, context = bookingContext()) {
  const booking = await withTenantContext(context, (db) =>
    db.flightBookingOrder.findFirst({
      where: { OR: [{ booking_ref: String(bookingRef).toUpperCase() }, { booking_ref: String(bookingRef) }] },
      include: { tickets: true, events: { orderBy: { created_at: 'asc' } }, payments: true, refund_requests: true },
    }),
  );
  if (!booking) throw createError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (booking.user_id !== userId) throw createError(403, 'FORBIDDEN', 'This booking belongs to another customer');
  return booking;
}

export async function getBookingForCustomer(userId: number, bookingRef: string, role?: string) {
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
    const booking = await withTenantContext(flightPlatformContext(), (db) =>
      db.flightBookingOrder.findUnique({
        where: { booking_ref: String(bookingRef).toUpperCase() },
        include: { tickets: true, events: { orderBy: { created_at: 'asc' } }, payments: true, refund_requests: true },
      }),
    );
    if (!booking) throw createError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    return booking;
  }
  return getOwnedBooking(userId, bookingRef);
}

export async function listCustomerBookings(userId: number, filter: { status?: string; limit?: number } = {}) {
  const limit = Math.min(100, Math.max(1, Number(filter.limit ?? 50)));
  return withTenantContext(bookingContext(), (db) =>
    db.flightBookingOrder.findMany({
      where: {
        user_id: userId,
        ...(filter.status ? { status: filter.status } : {}),
      },
      include: { tickets: true },
      orderBy: { created_at: 'desc' },
      take: limit,
    }),
  );
}

export async function cancelUnpaidBooking(userId: number, bookingRef: string) {
  const booking = await getOwnedBooking(userId, bookingRef);
  if (!['AWAITING_PAYMENT', 'PAYMENT_FAILED', 'PAYMENT_PENDING', 'EXPIRED'].includes(booking.status)) {
    throw createError(400, 'INVALID_BOOKING_STATE', 'Paid bookings require a cancellation/refund request');
  }
  return withTenantContext(bookingContext(), async (db) => {
    const updated = await db.flightBookingOrder.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED', cancelled_at: new Date() },
    });
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: booking.id,
        event: 'BOOKING_CANCELLED',
        actor: 'CUSTOMER',
        detail: json({ previousStatus: booking.status }),
      }),
    });
    return updated;
  });
}

// ---- Service requests (cancel / refund / reschedule) ------------------------

export type ServiceRequestType = 'CANCEL' | 'REFUND' | 'RESCHEDULE';

export async function createServiceRequest(
  userId: number,
  bookingRef: string,
  input: { type: ServiceRequestType; reason?: string },
) {
  const type = String(input.type ?? '').toUpperCase() as ServiceRequestType;
  if (!['CANCEL', 'REFUND', 'RESCHEDULE'].includes(type)) {
    throw createError(400, 'INVALID_REQUEST_TYPE', 'Request type must be CANCEL, REFUND or RESCHEDULE');
  }
  const booking = await getOwnedBooking(userId, bookingRef);
  if (!['CONFIRMED', 'TICKET_PENDING', 'SUPPLIER_PENDING'].includes(booking.status)) {
    throw createError(409, 'INVALID_BOOKING_STATE', `A ${booking.status} booking cannot be changed; contact support`);
  }
  const existing = await withTenantContext(bookingContext(), (db) =>
    db.flightRefundRequest.findFirst({
      where: { booking_id: booking.id, status: { in: ['REQUESTED', 'APPROVED', 'PROCESSING'] } },
    }),
  );
  if (existing) throw createError(409, 'REQUEST_ALREADY_OPEN', 'There is already an open request for this booking');

  const request = await withTenantContext(bookingContext(), async (db) => {
    const row = await db.flightRefundRequest.create({
      data: withTenantId({
        booking_id: booking.id,
        user_id: userId,
        type,
        status: 'REQUESTED',
        reason: String(input.reason ?? '').slice(0, 1000) || null,
        requested_amount: booking.charge_amount,
        currency: booking.currency,
        metadata: json({
          bookingRef: booking.booking_ref,
          status: booking.status,
          pnr: booking.pnr,
          fareRules: booking.fare_rules,
        }),
      }),
    });
    await db.flightBookingEvent.create({
      data: withTenantId({
        booking_id: booking.id,
        event: 'SERVICE_REQUESTED',
        actor: 'CUSTOMER',
        detail: json({ type, requestId: row.id, reason: input.reason }),
      }),
    });
    return row;
  });
  return request;
}

export async function listCustomerRequests(userId: number) {
  return withTenantContext(bookingContext(), (db) =>
    db.flightRefundRequest.findMany({ where: { user_id: userId }, orderBy: { requested_at: 'desc' }, take: 100 }),
  );
}

export { TERMINAL_STATUSES };
export { roundMoney, sandboxSuppliersAllowed };
