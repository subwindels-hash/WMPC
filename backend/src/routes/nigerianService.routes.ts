import express, { Router } from 'express';
import * as ngController from '../controllers/nigerianService.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { captureRawBody } from '../middleware/rawBody.middleware.js';

const router = Router();

// Public catalog + authoritative quote (no customer data or payment mutation)
router.get('/services', ngController.listCatalog);
router.post('/services/quote', ngController.quote);

// Provider callbacks — exact raw bytes/form payload retained for signature or
// Basic-auth verification. Airalo/VTPass remain polling-only because no
// verifiable callback signature contract is published for this integration.
router.post('/webhooks/:provider', express.raw({ type: '*/*', limit: '1mb' }), captureRawBody, ngController.providerWebhook);

// Authenticated customer
router.use(authenticate);
router.post('/services/purchase', ngController.purchase);
router.post('/services/gateway-checkout', ngController.gatewayCheckout);
router.post('/services/vtpass/verify', ngController.verifyVtpassDestination);
router.get('/services/phone-numbers/search', ngController.searchPhoneNumbers);
router.get('/services/esim/packages', ngController.listEsimPackages);
router.get('/orders', ngController.listMyOrders);
router.post('/orders/:id/poll', ngController.pollStatus);
router.post('/orders/:id/payment/confirm', ngController.confirmGatewayPayment);
router.post('/orders/:id/payment/resume', ngController.resumeGatewayService);
router.post('/orders/:id/verify-otp', ngController.verifyOtp);
router.post('/orders/:id/release-number', ngController.releaseNumber);
router.post('/orders/:id/assign-number', ngController.assignNumber);
router.post('/orders/:id/renew-number', ngController.renewNumber);
router.post('/orders/:id/suspend-number', ngController.suspendNumber);
router.post('/orders/:id/resume-number', ngController.resumeNumber);
router.get('/orders/:id/esim/usage', ngController.esimUsage);
router.get('/orders/:id/esim/instructions', ngController.esimInstructions);
router.get('/orders/:id/logs', ngController.orderLogs);
router.post('/orders/:id/top-up', ngController.topUpResource);

// Super-admin
router.get('/admin/services', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminListCatalog);
router.put('/admin/services', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminUpsertCatalog);
router.get('/admin/usage', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminUsage);
router.get('/admin/provider-health', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminProviderHealth);
router.post('/admin/provider-health/rollup', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminRunHealthRollup);
router.get('/admin/certification', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminCertificationReport);
router.post('/admin/orders/:id/provider-refund', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminProviderRefund);
router.get('/admin/providers/vtpass', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetVtpassConfig);
router.put('/admin/providers/vtpass', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveVtpassConfig);
router.post('/admin/providers/vtpass/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestVtpass);
router.get('/admin/providers/vtpass/variations', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminVtpassVariations);
router.get('/admin/providers/twilio', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetTwilioConfig);
router.put('/admin/providers/twilio', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveTwilioConfig);
router.post('/admin/providers/twilio/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestTwilio);
router.get('/admin/providers/vonage', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetVonageConfig);
router.put('/admin/providers/vonage', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveVonageConfig);
router.post('/admin/providers/vonage/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestVonage);
router.get('/admin/providers/airalo', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetAiraloConfig);
router.put('/admin/providers/airalo', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveAiraloConfig);
router.post('/admin/providers/airalo/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestAiralo);
router.get('/admin/providers/truphone', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetTruphoneConfig);
router.put('/admin/providers/truphone', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveTruphoneConfig);
router.post('/admin/providers/truphone/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestTruphone);
router.get('/admin/providers/gds', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetGdsConfig);
router.put('/admin/providers/gds', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveGdsConfig);
router.post('/admin/providers/gds/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestGds);
router.get('/admin/providers/reloadly', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetReloadlyConfig);
router.put('/admin/providers/reloadly', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveReloadlyConfig);
router.post('/admin/providers/reloadly/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestReloadly);
router.get('/admin/providers/herosms', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetHerosmsConfig);
router.put('/admin/providers/herosms', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveHerosmsConfig);
router.post('/admin/providers/herosms/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestHerosms);
router.get('/admin/reconciliation', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminReconciliationDashboard);
router.post('/admin/reconciliation/run', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminRunReconciliation);

export { router as nigerianServiceRoutes };
