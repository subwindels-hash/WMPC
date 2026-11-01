// ============================================================
// WMPC Flight Booking Platform — customer routes (/api/v1/flights)
//
// The legacy Nigerian flight simulator stays on /api/v1/ng/flights.
// This router is the supplier-backed platform.
// ============================================================

import { Router } from 'express';
import * as controller from '../controllers/flight.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public catalogue: airports and airline logos/names are not sensitive and
// are needed before a customer signs in.
router.get('/airports', controller.listAirports);
router.get('/airlines', controller.listAirlines);
router.get('/airlines/:airlineCode/coverage', controller.airlineCoverage);

// Search can run for guests; pricing and booking are authenticated.
router.post('/search', controller.search);
router.get('/offers/:offerRef', controller.getOffer);

router.use(authenticate);

router.post('/bookings', controller.createBooking);
router.get('/bookings', controller.listBookings);
router.get('/bookings/:bookingRef', controller.getBooking);
router.post('/bookings/:bookingRef/cancel', controller.cancelBooking);
router.post('/bookings/:bookingRef/pay', controller.initiatePayment);
router.post('/bookings/:bookingRef/confirm-payment', controller.confirmPayment);
router.get('/bookings/:bookingRef/ticket.pdf', controller.downloadTicket);

router.get('/requests', controller.listRequests);
router.post('/bookings/:bookingRef/requests', controller.createRequest);

export { router as flightRoutes };
