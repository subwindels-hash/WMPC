import { Router } from 'express';
import * as showLoveController from '../controllers/showLove.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();
router.use(authenticate);

router.post('/products/:productId/like', showLoveController.likeProduct);
router.delete('/products/:productId/like', showLoveController.unlikeProduct);
router.post('/vendors/:vendorId/follow', showLoveController.followVendor);
router.delete('/vendors/:vendorId/follow', showLoveController.unfollowVendor);
router.post('/gift', showLoveController.sendLove);
router.get('/received', showLoveController.loveReceived);

export { router as showLoveRoutes };
