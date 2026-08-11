import { Router } from 'express';
import * as c from '../controllers/unifiedProduct.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public: get product with type + variations + attributes + extension
router.get('/:id', c.getProduct);

// Vendor: manage type + variations + attributes (ownership enforced in service)
router.use(authenticate);
router.put('/:id/type', c.setType);
router.post('/:id/variations', c.createVariation);
router.post('/:id/attributes', c.createAttribute);
router.post('/:id/extension/service', c.createServiceExt);
router.post('/:id/extension/course', c.createCourseExt);
router.post('/:id/extension/booking', c.createBookingExt);
router.post('/:id/extension/membership', c.createMembershipExt);
router.post('/:id/extension/stream', c.createStreamExt);
router.post('/:id/extension/community', c.createCommunityExt);
router.post('/:id/extension/animal', c.createAnimalExt);

export { router as unifiedProductRoutes };
