import { Router } from 'express';
import * as c from '../controllers/omnichannel.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);
router.get('/channels', c.listChannels);
router.post('/channels', c.createChannel);
router.post('/channels/:channelId/inventory-sync', c.syncInventory);
router.get('/orders', c.channelOrders);
router.get('/channels/:channelId/orders', c.channelOrders);

export { router as omnichannelRoutes };
