import { Router } from 'express';
import * as c from '../controllers/ecosystem.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();

// Public reads
router.get('/apps', c.listApps);
router.get('/themes', c.listThemes);
router.get('/rules', c.listRules);
router.get('/tenants', c.listTenants);

router.use(authenticate);
// App Store (admin publishes, anyone installs)
router.post('/apps', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createApp);
router.post('/apps/:id/install', c.installApp);
// Themes (admin)
router.post('/themes', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createTheme);
router.put('/themes/:id/activate', requireRoles('ADMIN', 'SUPER_ADMIN'), c.activateTheme);
// Tenants (super admin)
router.post('/tenants', requireRoles('SUPER_ADMIN'), c.createTenant);
router.put('/tenants/:id/plan', requireRoles('SUPER_ADMIN'), c.updateTenantPlan);
// Business rules (admin)
router.post('/rules', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createRule);

export { router as ecosystemRoutes };
