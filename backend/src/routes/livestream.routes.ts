import { Router } from 'express';
import * as livestreamController from '../controllers/livestream.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public
router.get('/', livestreamController.listStreams);
router.get('/:id', livestreamController.getStream);

// Vendor
router.post('/', authenticate, requirePermission('products', 'create'), livestreamController.createStream);
router.put('/:id', authenticate, requirePermission('products', 'update'), livestreamController.updateStream);
router.post('/:id/start', authenticate, requirePermission('products', 'update'), livestreamController.startStream);
router.post('/:id/end', authenticate, requirePermission('products', 'update'), livestreamController.endStream);
router.get('/vendor/my', authenticate, requirePermission('products', 'read'), livestreamController.vendorStreams);

export { router as livestreamRoutes };
