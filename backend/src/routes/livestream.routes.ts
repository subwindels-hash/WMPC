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

// Public viewer presence (Session 5 Deep Batch 2 — dynamic viewer count)
router.post('/:id/view', livestreamController.recordStreamView);

// Stream live chat (Session 5, Step 43) — viewer-facing, authenticated
router.get('/:id/chat', authenticate, livestreamController.getStreamChat);
router.post('/:id/chat/join', authenticate, livestreamController.joinStreamChat);

export { router as livestreamRoutes };
