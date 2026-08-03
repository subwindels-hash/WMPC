import { Router } from 'express';
import * as eventController from '../controllers/event.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public
router.get('/', eventController.listEvents);
router.get('/:id', eventController.getEvent);

// Customer
router.post('/:id/purchase', authenticate, eventController.purchaseTickets);
router.post('/:id/waitlist', authenticate, eventController.joinWaitlist);
router.delete('/:id/waitlist', authenticate, eventController.leaveWaitlist);
router.get('/my/tickets', authenticate, eventController.myTickets);

// Vendor
router.post('/', authenticate, requirePermission('events', 'create'), eventController.createEvent);
router.put('/:id', authenticate, requirePermission('events', 'update'), eventController.updateEvent);
router.post('/:id/publish', authenticate, requirePermission('events', 'update'), eventController.publishEvent);
router.post('/:id/tickets', authenticate, requirePermission('events', 'update'), eventController.createTicketType);
router.put('/tickets/:id', authenticate, requirePermission('events', 'update'), eventController.updateTicketType);
router.get('/vendor/my', authenticate, requirePermission('events', 'read'), eventController.vendorEvents);

// Check-in (vendor/delivery staff scanning QR codes)
router.post('/check-in/scan', authenticate, requirePermission('events', 'update'), eventController.checkIn);

// Admin
router.get('/admin/all', authenticate, requirePermission('admin', 'manage'), eventController.adminListEvents);

export { router as eventRoutes };
