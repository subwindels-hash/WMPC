
import { Router } from 'express';
import * as c from '../controllers/logisticsNetwork.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/couriers', requireRoles('ADMIN', 'SUPER_ADMIN'), c.listCouriers);
router.post('/couriers', requireRoles('SUPER_ADMIN'), c.createCourier);
router.post('/routes', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createRoute);
export { router as logisticsNetworkRoutes };
