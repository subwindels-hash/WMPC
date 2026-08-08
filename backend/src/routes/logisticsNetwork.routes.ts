
import { Router } from 'express';
import * as c from '../controllers/logisticsNetwork.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/couriers', c.listCouriers);
router.post('/couriers', c.createCourier);
router.post('/routes', c.createRoute);
export { router as logisticsNetworkRoutes };
