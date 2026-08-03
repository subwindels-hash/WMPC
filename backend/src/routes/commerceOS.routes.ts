import { Router } from 'express';
import * as c from '../controllers/commerceOS.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();

router.use(authenticate);
// AI Agents
router.post('/agents', requireRoles('ADMIN', 'SUPER_ADMIN'), c.registerAgent);
router.get('/agents', c.listAgents);
router.put('/agents/:id/activate', requireRoles('ADMIN', 'SUPER_ADMIN'), c.activateAgent);
router.post('/agents/tasks', c.dispatchTask);
router.put('/agents/tasks/:id/complete', requireRoles('ADMIN', 'SUPER_ADMIN'), c.completeTask);
router.get('/agents/tasks', c.listTasks);
// Digital Identity
router.post('/identities', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createIdentity);
router.get('/identities', c.listIdentities);
router.post('/identities/:id/credentials', requireRoles('ADMIN', 'SUPER_ADMIN'), c.addCredential);
// Contracts
router.post('/contracts', c.createContract);
router.get('/contracts', c.listContracts);
router.put('/contracts/:id/execute', requireRoles('ADMIN', 'SUPER_ADMIN'), c.executeContract);
// Command Center
router.post('/dashboards', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createDashboard);
router.get('/dashboards', c.listDashboards);
router.post('/alerts', c.createAlert);
router.get('/alerts', c.listAlerts);
router.put('/alerts/:id/acknowledge', c.acknowledgeAlert);
router.put('/alerts/:id/resolve', c.resolveAlert);

export { router as commerceOSRoutes };
