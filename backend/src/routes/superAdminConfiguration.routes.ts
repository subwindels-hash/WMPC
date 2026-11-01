import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import * as c from '../controllers/superAdminConfiguration.controller.js';
import * as authProviders from '../controllers/authProvider.controller.js';
import * as payout from '../controllers/vendorPayout.controller.js';
import * as tripgic from '../controllers/tripgic.controller.js';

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

// Dedicated TripGic control plane. The router-wide SUPER_ADMIN guard applies
// before every handler; services repeat the active-account role check.
router.get('/tripgic', tripgic.overview);
router.patch('/tripgic/services/:service', tripgic.changeService);
router.put('/tripgic/credentials/:environment', tripgic.saveCredentials);
router.patch('/tripgic/environment', tripgic.selectEnvironment);
router.post('/tripgic/services/:service/test', tripgic.testConnection);
router.get('/tripgic/logs', tripgic.logs);
router.post('/tripgic/logs/:logId/retry', tripgic.retry);
router.get('/tripgic/monitoring', tripgic.monitoring);

router.get('/configuration', c.configurationOverview);
router.patch('/configuration/integrations/:id', c.updateIntegrationConfig);

router.put('/configuration/secrets/:key', c.storeSecret);
router.patch('/configuration/secrets/:key', c.updateSecretState);
router.delete('/configuration/secrets/:key', c.retireSecret);

router.put('/configuration/settings/:key', c.updatePlatformSetting);

// Automatic vendor payout policy — part of the same Configuration surface
// (payment & settlement settings). The policy decides WHEN money leaves, so it
// stays behind the SUPER_ADMIN guard, and switching the mode to LIVE additionally
// requires an explicit `confirmLivePayouts` acknowledgement in the payload.
router.get('/payout-policy', payout.getPolicy);
router.put('/payout-policy', payout.updatePolicy);
router.post('/payout-policy/sweep', payout.runSweep);

// Configurable authentication providers — part of the same Configuration
// surface, under the same SUPER_ADMIN guard. Credentials are write-only; the
// overview never returns a secret.
router.get('/configuration/auth-providers', authProviders.providerOverview);
router.patch('/configuration/auth-providers/:provider', authProviders.saveProvider);
router.post('/configuration/auth-providers/:provider/validate', authProviders.validateProvider);
router.patch('/configuration/auth-providers/:provider/state', authProviders.setProviderState);

export { router as superAdminConfigurationRoutes };
export default router;
