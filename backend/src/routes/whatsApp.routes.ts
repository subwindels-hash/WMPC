import express, { Router } from 'express';
import * as c from '../controllers/whatsApp.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { captureRawBody } from '../middleware/rawBody.middleware.js';

const router = Router();

// Public webhook endpoints — MUST run before authenticate middleware. The POST
// route captures the exact raw body for Meta signature verification.
router.get('/webhook', c.webhookVerify);
router.post('/webhook', express.raw({ type: '*/*', limit: '4mb' }), captureRawBody, c.webhookEvent);

// Admin / Super Admin configuration (authenticated + RBAC).
router.use(authenticate);

// Session 36 Module 4 (§19) — resume/pay a bot-created checkout from the web
// payment landing page (/checkout/wa). Authenticated customer endpoint.
router.post('/checkout/resume', c.resumeCheckout);

router.get('/admin/config', requireRoles('SUPER_ADMIN', 'ADMIN'), c.getConfig);
router.post('/admin/config', requireRoles('SUPER_ADMIN', 'ADMIN'), c.updateConfig);
router.get('/admin/health', requireRoles('SUPER_ADMIN', 'ADMIN'), c.health);
router.get('/admin/analytics', requireRoles('SUPER_ADMIN', 'ADMIN'), c.analytics);
router.get('/admin/usage', requireRoles('SUPER_ADMIN', 'ADMIN'), c.usage);

export { router as whatsAppRoutes };
