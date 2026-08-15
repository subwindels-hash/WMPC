import { Router } from 'express';
import * as ctrl from '../controllers/enterpriseMultiTenant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Organization management
router.post('/organizations', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.createOrganization);
router.get('/organizations', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.listOrganizations);
router.get('/organizations/:orgId', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getOrganization);
router.patch('/organizations/:orgId', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.updateOrganization);

// Organization unit management
router.post('/organizations/:orgId/units', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.createUnit);
router.get('/organizations/:orgId/units', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.listUnits);

// Organization member management
router.post('/organizations/:orgId/members', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.addMember);
router.delete('/organizations/:orgId/members/:userId', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.removeMember);
router.get('/organizations/:orgId/members', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.listMembers);

export { router as enterpriseMultiTenantRoutes };