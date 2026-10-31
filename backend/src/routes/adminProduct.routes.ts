import { Router } from 'express';
import * as c from '../controllers/adminProduct.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/stats', c.stats);
router.get('/', c.list);
router.get('/limits', c.getLimits);
router.put('/limits', requireRoles('SUPER_ADMIN'), c.updateLimits);
router.get('/promotions', c.listPromotions);
router.post('/promotions/:requestId/decide', c.decidePromotion);
router.get('/vendors/:vendorId/history', c.vendorHistory);
router.get('/categories/:categoryId/attributes', c.listAttributes);
router.post('/categories/attributes', requireRoles('SUPER_ADMIN'), c.upsertAttribute);
router.delete('/categories/attributes/:id', requireRoles('SUPER_ADMIN'), c.deleteAttribute);
router.get('/:id', c.detail);
router.post('/:id/moderate', c.moderate);
router.put('/:id', requireRoles('SUPER_ADMIN'), c.saveProduct);
router.post('/:id/replace-demo-vendor', requireRoles('SUPER_ADMIN'), c.replaceDemoVendor);

export { router as adminProductRoutes };
