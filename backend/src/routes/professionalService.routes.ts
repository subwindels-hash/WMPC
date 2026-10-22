import { Router } from 'express';
import * as controller from '../controllers/professionalService.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';

/**
 * Professional services — the provider side of the marketplace search.
 *
 * Listings remain catalogue products (product_type = SERVICE); these routes add
 * the provider profile, the listing fields that search/filters need, the
 * availability calendar and bookings. They do not create a second catalogue.
 */
const router = Router();

// Public discovery reads
router.get('/profiles/:userId', optionalAuthenticate, controller.getProfile);
router.get('/listings/:id', optionalAuthenticate, controller.getListing);
router.get('/listings/:id/availability', controller.availability);

// Provider (vendor) self-service
router.get('/profile', authenticate, controller.getMyProfile);
router.get('/my-listings', authenticate, controller.myListings);
router.put('/profile', authenticate, requirePermission('products', 'create'), controller.upsertProfile);
router.post('/listings', authenticate, requirePermission('products', 'create'), controller.createListing);
router.patch('/listings/:id', authenticate, requirePermission('products', 'update'), controller.updateListing);

// Bookings (customers book; both parties list their own)
router.post('/listings/:id/book', authenticate, controller.book);
router.get('/bookings', authenticate, controller.bookings);

// Admin maintenance
router.post('/reindex', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), controller.reindex);

export { router as professionalServiceRoutes };
