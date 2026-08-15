import express, { Router } from 'express';
import * as c from '../controllers/telegram.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { captureRawBody } from '../middleware/rawBody.middleware.js';

const router = Router();

// Public webhook — MUST run before authenticate. Captures raw body for audit;
// Telegram secret_token is verified from header against SecretEntry.
router.post(
  '/webhook',
  express.json({ limit: '2mb', verify: (req, _res, buf) => { (req as any).rawBody = buf.toString('utf8'); } }),
  captureRawBody,
  c.webhookEvent
);

// Mini App session (public but HMAC-validated initData)
router.post('/mini-app/session', express.json(), c.miniAppSession);

// Authenticated account linking (WMPC user must be signed in)
router.post('/account/link', authenticate, c.completeAccountLink);

// Vendor tools (authenticated vendor)
router.get('/vendor/config', authenticate, requireRoles('VENDOR', 'ADMIN', 'SUPER_ADMIN'), c.vendorTelegramConfig);

// Session 36 Module 4 (§19) — resume/pay a bot-created checkout from the web
// payment landing page (/checkout/tg). Authenticated customer endpoint.
router.post('/checkout/resume', authenticate, c.resumeCheckout);

// Admin / Super Admin configuration (authenticated + RBAC)
router.use(authenticate);
router.get('/admin/config', requireRoles('SUPER_ADMIN', 'ADMIN'), c.getConfig);
router.post('/admin/config', requireRoles('SUPER_ADMIN', 'ADMIN'), c.updateConfig);
router.post('/admin/disconnect', requireRoles('SUPER_ADMIN', 'ADMIN'), c.disconnect);
router.get('/admin/health', requireRoles('SUPER_ADMIN', 'ADMIN'), c.health);
router.post('/admin/test-connection', requireRoles('SUPER_ADMIN', 'ADMIN'), c.testConnection);
router.post('/admin/set-webhook', requireRoles('SUPER_ADMIN', 'ADMIN'), c.setWebhook);
router.get('/admin/analytics', requireRoles('SUPER_ADMIN', 'ADMIN'), c.analytics);
router.get('/admin/usage', requireRoles('SUPER_ADMIN', 'ADMIN'), c.usage);

export { router as telegramRoutes };
