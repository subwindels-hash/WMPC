import { Router } from 'express';
import * as eventController from '../controllers/event.controller.js';
import * as cleanupController from '../controllers/eventTicketCleanup.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';
import { verifiedImageUpload } from '../middleware/upload.middleware.js';

const router = Router();

// Administrative cleanup visibility and tightly restricted overrides. Static
// routes must precede /:id so they cannot be interpreted as an event id.
router.get(
  '/admin/ticket-cleanup',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'),
  cleanupController.adminListCleanups,
);
router.get(
  '/admin/ticket-cleanup/summary',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'),
  cleanupController.adminCleanupSummary,
);
router.post(
  '/admin/ticket-cleanup/:id/override',
  authenticate,
  requireRoles('SUPER_ADMIN'),
  cleanupController.adminOverrideCleanup,
);
router.get('/admin/all', authenticate, requirePermission('admin', 'manage'), eventController.adminListEvents);

// Customer
router.post('/:id/purchase', authenticate, eventController.purchaseTickets);
router.post('/:id/waitlist', authenticate, eventController.joinWaitlist);
router.delete('/:id/waitlist', authenticate, eventController.leaveWaitlist);
router.get('/my/tickets', authenticate, eventController.myTickets);

// Vendor
// Cover image upload (verified JPEG/PNG/WebP/AVIF, 5 MB) → { url: '/uploads/<file>' },
// which create/update accept as `coverImageUrl`.
router.post('/media', authenticate, requirePermission('events', 'create'), verifiedImageUpload('file'), eventController.uploadEventCoverImage);
router.post('/', authenticate, requirePermission('events', 'create'), eventController.createEvent);
router.put('/:id', authenticate, requirePermission('events', 'update'), eventController.updateEvent);
router.post('/:id/publish', authenticate, requirePermission('events', 'update'), eventController.publishEvent);
router.post('/:id/tickets', authenticate, requirePermission('events', 'update'), eventController.createTicketType);
router.put('/tickets/:id', authenticate, requirePermission('events', 'update'), eventController.updateTicketType);
router.get('/vendor/my', authenticate, requirePermission('events', 'read'), eventController.vendorEvents);

// Check-in (vendor/delivery staff scanning QR codes)
router.post('/check-in/scan', authenticate, requirePermission('events', 'update'), eventController.checkIn);

// Public catalog (keep the dynamic id route after every static GET route).
router.get('/', eventController.listEvents);
router.get('/:id', eventController.getEvent);

export { router as eventRoutes };
