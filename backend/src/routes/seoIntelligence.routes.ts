import { Router } from 'express';
import * as c from '../controllers/seoIntelligence.controller.js';
const router = Router();
router.get('/products/:productId', c.getProductSeo);
export { router as seoIntelligenceRoutes };
