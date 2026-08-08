
import { Router } from 'express';
import * as c from '../controllers/marketplaceFederation.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/marketplaces', c.listMarketplaces);
router.post('/marketplaces', c.createMarketplace);
router.post('/marketplaces/:id/regions', c.addRegion);
export { router as marketplaceFederationRoutes };
