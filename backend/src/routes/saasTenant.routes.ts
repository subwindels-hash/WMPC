
import { Router } from 'express';
import * as c from '../controllers/saasTenant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/tenants', c.listTenants);
router.post('/tenants', c.createTenant);
router.post('/tenants/:id/subscriptions', c.createSubscription);
router.post('/tenants/:id/usage', c.recordUsage);
export { router as saasTenantRoutes };
