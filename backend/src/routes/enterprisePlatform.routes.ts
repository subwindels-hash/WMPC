import { Router } from 'express';
import * as c from '../controllers/enterprisePlatform.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();

// AI Models (admin)
router.get('/ai-models', c.listModels);
router.use(authenticate);
router.post('/ai-models', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createModel);
router.put('/ai-models/:id/deploy', requireRoles('ADMIN', 'SUPER_ADMIN'), c.deployModel);
router.put('/ai-models/:id/retire', requireRoles('ADMIN', 'SUPER_ADMIN'), c.retireModel);
router.post('/ai-models/:modelId/prompts', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createPrompt);
router.get('/ai-models/:modelId/prompts', c.listPrompts);

// Documents
router.post('/documents', c.uploadDoc);
router.get('/documents', c.listDocs);
router.get('/documents/:id', c.getDoc);

// SSO (admin)
router.post('/sso', requireRoles('SUPER_ADMIN'), c.upsertSso);
router.get('/sso', c.listSso);
router.put('/sso/:provider', requireRoles('SUPER_ADMIN'), c.toggleSso);

// IAM — attribute policies and temporary privilege elevation
router.get('/iam/abac-policies', requireRoles('ADMIN', 'SUPER_ADMIN'), c.listAbacPolicies);
router.post('/elevations', requireRoles('ADMIN', 'SUPER_ADMIN'), c.requestElevation);
router.get('/elevations', requireRoles('ADMIN', 'SUPER_ADMIN'), c.listElevations);
router.put('/elevations/:id/decide', requireRoles('SUPER_ADMIN'), c.decideElevation);

// CRM
router.post('/crm/segments', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createSegment);
router.get('/crm/segments', c.listSegments);
router.get('/crm/customer-360', c.customer360);
router.get('/crm/customer-360/:userId', requireRoles('ADMIN', 'SUPER_ADMIN'), c.customer360);

export { router as enterprisePlatformRoutes };
