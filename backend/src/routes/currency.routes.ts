import { Router } from 'express';
import * as c from '../controllers/currencyRates.controller.js';
import * as lp from '../controllers/listingPricing.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public display rates (never authoritative for money movement).
router.get('/rates', c.rates);
router.get('/convert', c.convert);

// ---- Multi-currency listing pricing -------------------------------------
// Vendor surface (authenticated): enabled currencies for the selector, live
// quote previews, and the stored original+converted price for owned listings.
router.get('/listing-currencies', lp.listingCurrencies);
router.post('/quote', authenticate, lp.quote);
router.get('/listing-price/:entityType/:entityId', authenticate, lp.listingPrice);
router.post('/listing-prices', authenticate, lp.listingPricesBatch);

// Admin surface: reads for ADMIN+, writes SUPER_ADMIN-only (nested role gates
// exactly like admin.routes.ts). Flat route declarations so every path is
// discoverable by the OpenAPI/SDK generators.
const admins = authenticate;
const superAdmins = authenticate;

router.get('/config', admins, requireRoles('ADMIN', 'SUPER_ADMIN'), lp.getConfig);
router.post('/config/default-currency/preview', admins, requireRoles('ADMIN', 'SUPER_ADMIN'), lp.defaultCurrencyPreview);
router.get('/sync', admins, requireRoles('ADMIN', 'SUPER_ADMIN'), lp.getSyncStatus);
router.get('/audit', admins, requireRoles('ADMIN', 'SUPER_ADMIN'), lp.auditLog);
router.post('/test-conversion', admins, requireRoles('ADMIN', 'SUPER_ADMIN'), lp.adminTestConversion);
router.get('/provider-credential', admins, requireRoles('ADMIN', 'SUPER_ADMIN'), lp.getProviderCredential);

router.put('/config', superAdmins, requireRoles('SUPER_ADMIN'), lp.putConfig);
router.post('/config/default-currency/confirm', superAdmins, requireRoles('SUPER_ADMIN'), lp.defaultCurrencyConfirm);
router.post('/sync', superAdmins, requireRoles('SUPER_ADMIN'), lp.triggerSync);
router.put('/rates/manual', superAdmins, requireRoles('SUPER_ADMIN'), lp.putManualRate);
router.put('/provider-credential', superAdmins, requireRoles('SUPER_ADMIN'), lp.putProviderCredential);

export { router as currencyRoutes };
