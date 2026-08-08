
import { Router } from 'express';
import * as c from '../controllers/integrationGateway.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/gateways', c.createGateway);
router.post('/adrs', c.createAdr);
export { router as integrationGatewayRoutes };
