import { Router } from 'express';
import * as controller from '../controllers/platformFeatureControl.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';
import { productionOverrideRequired } from '../controllers/platformFeatureControl.controller.js';

const router = Router();

// ============================================================
// Platform Feature Control System — Super Admin routes
// Mounted at /admin/features inside the existing API router
// (§23: conceptual endpoints realized on the WMPC architecture).
//
// RBAC (§21): platform_features:{view|enable|disable|schedule|override|audit}
// Production-environment mutations additionally require :override (§26).
// Audit routes are read-only — audit records are immutable (§22).
// ============================================================

router.use(authenticate);

// Reads
router.get('/', requirePermission('platform_features', 'view'), controller.listFeatures);
router.get('/audit', requirePermission('platform_features', 'audit'), controller.globalAudit);
router.get('/:key', requirePermission('platform_features', 'view'), controller.getFeature);
router.get('/:key/audit', requirePermission('platform_features', 'audit'), controller.featureAudit);

// Writes (production env → override permission as well)
router.post('/:key/enable', requirePermission('platform_features', 'enable'), productionOverrideRequired, controller.enableFeature);
router.post('/:key/disable', requirePermission('platform_features', 'disable'), productionOverrideRequired, controller.disableFeature);
router.post('/:key/suspend', requirePermission('platform_features', 'disable'), productionOverrideRequired, controller.suspendFeature);
router.post('/:key/maintenance', requirePermission('platform_features', 'disable'), productionOverrideRequired, controller.maintenanceFeature);
router.post('/:key/beta', requirePermission('platform_features', 'enable'), productionOverrideRequired, controller.betaFeature);
router.post('/:key/schedule', requirePermission('platform_features', 'schedule'), productionOverrideRequired, controller.scheduleFeature);
router.post('/:key/restore', requirePermission('platform_features', 'override'), productionOverrideRequired, controller.restoreFeature);

// Ops
router.post('/ops/scheduler/run', requirePermission('platform_features', 'override'), controller.runScheduler);
router.post('/ops/registry/sync', requirePermission('platform_features', 'override'), controller.syncRegistry);

export { router as platformFeatureControlRoutes };
