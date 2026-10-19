import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import * as c from '../controllers/superAdminConfiguration.controller.js';

// ============================================================
// Super Admin configuration — the API surface behind the Configuration section
// of the Super Admin dashboard.
//
// SUPER_ADMIN only, on purpose: ADMIN keeps its own per-area screens, while this
// mount aggregates every outbound API and the platform-wide settings in one
// place. RBAC here is the security boundary; the typed confirmation pattern the
// destructive screens use is not needed because nothing on this surface deletes
// customer data.
//
// Order matters: role checks run before the handlers so an unauthorized caller
// gets 403 without the service ever touching the vault.
// ============================================================

const router = Router();

router.use(authenticate);
router.use(requireRoles('SUPER_ADMIN'));

router.get('/configuration', c.configurationOverview);
router.patch('/configuration/integrations/:id', c.updateIntegrationConfig);

router.put('/configuration/secrets/:key', c.storeSecret);
router.patch('/configuration/secrets/:key', c.updateSecretState);
router.delete('/configuration/secrets/:key', c.retireSecret);

router.put('/configuration/settings/:key', c.updatePlatformSetting);

export { router as superAdminConfigurationRoutes };
export default router;
