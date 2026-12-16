import express, { Router } from 'express';
import * as c from '../controllers/externalGiftCardMarketplace.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { captureRawBody } from '../middleware/rawBody.middleware.js';

const router = Router();

// ---- Public catalog (browse like any marketplace product) ----
router.get('/catalog', c.listCatalog);
router.get('/brands', c.listBrands);
router.get('/facets', c.facets);
router.get('/products/:id/quote', c.quote);
router.get('/products/:id', c.getProduct);

// ---- Customer orders (authenticated) ----
router.post('/orders', authenticate, c.createOrder);
router.get('/orders/:orderRef', authenticate, c.getOrder);
router.get('/my-gift-cards', authenticate, c.myGiftCards);

// ---- Provider webhook (public raw body — signature verified in service) ----
router.post('/webhooks/:provider', express.raw({ type: '*/*', limit: '2mb' }), captureRawBody, c.webhook);

// ---- Admin (SUPER_ADMIN / ADMIN only) ----
router.get('/admin/providers', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminProviders);
router.post('/admin/providers', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminUpsertProvider);
router.post('/admin/providers/:id/credentials', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminProviderCredentials);
router.put('/admin/providers/:id/commercial-approval', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminProviderCommercialApproval);
router.post('/admin/providers/:id/test-connection', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminTestConnection);
router.post('/admin/providers/:id/sync', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminSyncCatalog);
router.get('/admin/pricing', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminPricing);
router.post('/admin/pricing', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminUpsertPricing);
router.get('/admin/orders', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminOrders);
router.get('/admin/syncs', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminSyncs);
router.get('/admin/monitoring', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminMonitoring);

export { router as externalGiftCardMarketplaceRoutes };
