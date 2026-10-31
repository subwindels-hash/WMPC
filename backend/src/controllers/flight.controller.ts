// ============================================================
// WMPC Flight Booking Platform — customer API
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as flights from '../services/flights/search.service.js';
import * as booking from '../services/flights/booking.service.js';
import { generateFlightTicketPdf } from '../services/flights/ticketPdf.js';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';

function userId(req: Request): number {
  if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}

const sliceSchema = z.object({
  origin: z.string().trim().length(3),
  destination: z.string().trim().length(3),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const searchSchema = z.object({
  tripType: z.enum(['ONE_WAY', 'RETURN', 'MULTI_CITY']),
  slices: z.array(sliceSchema).min(1).max(6),
  cabin: z.enum(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']).optional(),
  adults: z.coerce.number().int().min(1).max(9).optional(),
  children: z.coerce.number().int().min(0).max(8).optional(),
  infants: z.coerce.number().int().min(0).max(8).optional(),
  currency: z.string().trim().length(3).optional(),
  airlineCode: z.string().trim().length(2).optional(),
  directOnly: z.coerce.boolean().optional(),
  flexibleDays: z.coerce.number().int().min(0).max(7).optional(),
});

const passengerSchema = z.object({
  type: z.enum(['ADULT', 'CHILD', 'INFANT']),
  title: z.string().max(20).optional(),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  middleName: z.string().trim().max(80).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  gender: z.enum(['M', 'F', 'X']).optional(),
  email: z.string().email().optional(),
  phone: z.string().trim().max(30).optional(),
  nationality: z.string().trim().length(2).optional(),
  passportNumber: z.string().trim().max(40).optional(),
  passportExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  passportIssuingCountry: z.string().trim().length(2).optional(),
});

const bookingSchema = z.object({
  offerRef: z.string().trim().min(10).max(60),
  passengers: z.array(passengerSchema).min(1).max(9),
  contact: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().email(),
    phone: z.string().trim().min(6).max(30),
    addressLine1: z.string().trim().max(200).optional(),
    city: z.string().trim().max(120).optional(),
    countryCode: z.string().trim().length(2).optional(),
  }),
  idempotencyKey: z.string().trim().min(8).max(80).optional(),
  acceptPriceChange: z.boolean().optional(),
});

const paymentSchema = z.object({
  method: z.enum(['WALLET', 'PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL']),
  returnUrl: z.string().url().max(500).optional(),
});

const requestSchema = z.object({
  type: z.enum(['CANCEL', 'REFUND', 'RESCHEDULE']),
  reason: z.string().trim().max(1000).optional(),
});

// ---- Catalogue --------------------------------------------------------------

export async function listAirports(req: Request, res: Response, next: NextFunction) {
  try {
    const category = req.query.category === 'DOMESTIC' || req.query.category === 'INTERNATIONAL'
      ? req.query.category
      : undefined;
    successResponse(res, await flights.listAirports(
      typeof req.query.q === 'string' ? req.query.q : undefined,
      category,
    ));
  } catch (error) {
    next(error);
  }
}

export async function listAirlines(req: Request, res: Response, next: NextFunction) {
  try {
    const category = req.query.category === 'DOMESTIC' || req.query.category === 'INTERNATIONAL'
      ? req.query.category
      : undefined;
    successResponse(res, await flights.listAirlineCatalogue(category));
  } catch (error) {
    next(error);
  }
}

export async function airlineCoverage(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await flights.airlineCoverage(
      typeof req.params.airlineCode === 'string' ? req.params.airlineCode : undefined,
    ));
  } catch (error) {
    next(error);
  }
}

// ---- Search -----------------------------------------------------------------

export async function search(req: Request, res: Response, next: NextFunction) {
  try {
    const input = searchSchema.parse(req.body ?? {});
    successResponse(res, await flights.searchFlights(input));
  } catch (error) {
    next(error);
  }
}

export async function getOffer(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await flights.repriceOffer(req.params.offerRef);
    if (!result.available) {
      throw createError(409, 'OFFER_UNAVAILABLE', 'This fare is no longer available. Please search again.');
    }
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Bookings ---------------------------------------------------------------

export async function createBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const input = bookingSchema.parse(req.body ?? {});
    const created = await booking.createBooking(userId(req), input);
    successResponse(res, created, 201);
  } catch (error) {
    next(error);
  }
}

export async function getBooking(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await booking.getBookingForCustomer(userId(req), req.params.bookingRef, req.user?.roleName));
  } catch (error) {
    next(error);
  }
}

export async function listBookings(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    successResponse(res, await booking.listCustomerBookings(userId(req), {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      limit: Number.isFinite(limit) ? limit : 50,
    }));
  } catch (error) {
    next(error);
  }
}

export async function cancelBooking(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await booking.cancelUnpaidBooking(userId(req), req.params.bookingRef));
  } catch (error) {
    next(error);
  }
}

export async function initiatePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const input = paymentSchema.parse(req.body ?? {});
    successResponse(res, await booking.initiateBookingPayment(userId(req), req.params.bookingRef, input));
  } catch (error) {
    next(error);
  }
}

/** Called after the customer returns from the gateway (and by the client poller). */
export async function confirmPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const reference = typeof req.query.reference === 'string'
      ? req.query.reference
      : typeof req.body?.reference === 'string'
        ? req.body.reference
        : undefined;
    successResponse(res, await booking.confirmBookingPayment(userId(req), req.params.bookingRef, { reference }));
  } catch (error) {
    next(error);
  }
}

/**
 * Downloadable / printable e-ticket. Only issued ticket numbers are printed;
 * a booking that is still TICKET_PENDING renders an explicit pending banner.
 */
export async function downloadTicket(req: Request, res: Response, next: NextFunction) {
  try {
    const detail = await booking.getBookingForCustomer(userId(req), req.params.bookingRef, req.user?.roleName);
    if (!['CONFIRMED', 'TICKET_PENDING'].includes(detail.status) && detail.tickets.length === 0) {
      throw createError(409, 'TICKET_NOT_ISSUED', 'An e-ticket is only available once the booking is paid and confirmed by the supplier');
    }
    const pdf = await generateFlightTicketPdf(detail as unknown as Parameters<typeof generateFlightTicketPdf>[0]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="wmpc-eticket-${detail.booking_ref}.pdf"`);
    res.setHeader('Content-Length', String(pdf.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(pdf);
  } catch (error) {
    next(error);
  }
}

// ---- Service requests -------------------------------------------------------

export async function createRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const input = requestSchema.parse(req.body ?? {});
    successResponse(res, await booking.createServiceRequest(userId(req), req.params.bookingRef, input), 201);
  } catch (error) {
    next(error);
  }
}

export async function listRequests(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await booking.listCustomerRequests(userId(req)));
  } catch (error) {
    next(error);
  }
}
