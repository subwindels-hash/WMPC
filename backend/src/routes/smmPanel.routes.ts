import { Router } from 'express';
import * as smmController from '../controllers/smmPanel.controller.js';
import * as resellerController from '../controllers/smmResellerApi.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

// ============================================================
// Mounted at /api/v1/smm.
//
// The SMM panel replaces the legacy SmartPanel PHP routes:
//   /order/new_order      -> POST /smm/orders
//   /services             -> GET  /smm/services
//   /admin/provider       -> /smm/admin/providers…
//   /cron/status          -> POST /smm/admin/sweep (plus the sweep scheduler)
//
// Catalog + quote stay public (no money, no customer data). Everything that
// touches a wallet or an order requires authentication; provider credentials
// and catalog synchronization are ADMIN/SUPER_ADMIN only.
// ============================================================

const router = Router();

// Public catalog + authoritative quote
router.get('/services', smmController.listServices);
router.post('/services/quote', smmController.quote);

// Authenticated customer
router.use(authenticate);
router.post('/orders', smmController.placeOrder);
router.post('/orders/mass', smmController.massOrder);
router.get('/favorites', smmController.listFavorites);
router.post('/favorites/:id', smmController.toggleFavorite);
router.get('/subscriptions', smmController.listSubscriptions);
router.post('/subscriptions', smmController.createSubscription);
router.patch('/subscriptions/:id', smmController.updateSubscription);
router.post('/reseller/keys', resellerController.issueResellerKey);
router.get('/orders', smmController.listMyOrders);
router.post('/orders/:id/sync', smmController.syncMyOrder);
router.post('/orders/:id/cancel', smmController.cancelOrder);
router.post('/orders/:id/refill', smmController.refillOrder);

// Admin — SMM Service Management
router.get('/admin/providers', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminListProviders);
router.put('/admin/providers', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminUpsertProvider);
router.post('/admin/providers/:id/sync-services', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminSyncProviderServices);
router.post('/admin/providers/:id/sync-balance', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminSyncProviderBalance);
router.get('/admin/services', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminListServices);
router.patch('/admin/services/:id', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminUpdateService);
// Destructive catalog management. Both are ADMIN/SUPER_ADMIN only, both need an
// echoed confirmation, and `GET …/impact` is the read-only preview the admin
// console shows *before* asking for one.
router.get('/admin/providers/:id/impact', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminProviderDeletionImpact);
router.delete('/admin/providers/:id', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminDeleteProvider);
router.get('/admin/services/impact', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminCatalogDeletionImpact);
router.delete('/admin/services', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminDeleteAllServices);
router.get('/admin/orders', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminListOrders);
router.get('/admin/stats', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminStats);
router.post('/admin/sweep', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminRunSweep);
router.post('/admin/sweep/subscriptions', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminRunSubscriptionSweep);
router.post('/admin/sweep/avg-time', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminRunAvgTimeSweep);
router.get('/admin/users/:userId/prices', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminListUserPrices);
router.put('/admin/users/prices', requireRoles('ADMIN', 'SUPER_ADMIN'), smmController.adminSetUserPrice);

export { router as smmPanelRoutes };
export default router;
