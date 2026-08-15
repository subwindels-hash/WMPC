import { Router } from 'express';
import * as c from '../controllers/flightBooking.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

// ============================================================
// Flight search & multi-airline booking (session 35)
// Mounted at /api/v1/ng/flights — search is public (read-only
// inventory); booking/payment/confirmation require authentication;
// admin console is role-gated.
// ============================================================

const router = Router();

router.get('/search', c.searchFlights);
router.get('/airlines', c.listAirlines);

router.use(authenticate);
router.post('/bookings', c.createBooking);
router.post('/bookings/:id/pay', c.payBooking);
router.post('/bookings/:id/confirm', c.confirmBooking);
router.post('/bookings/:id/cancel', c.cancelBooking);
router.get('/bookings/:id', c.getBooking);
router.get('/bookings', c.listMyBookings);

router.get('/admin/bookings', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminListBookings);

export { router as flightBookingRoutes };
