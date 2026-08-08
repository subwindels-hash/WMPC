import { Router } from 'express';
import * as c from '../controllers/aiRecommendation.controller.js';

const router = Router();

router.get('/for-you/:userId', c.forYou);
router.get('/frequently-bought/:productId', c.frequentlyBought);
router.get('/similar/:productId', c.similar);

export { router as aiRecommendationRoutes };
