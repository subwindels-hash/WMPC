import { Router } from 'express';
import * as pageBuilderController from '../controllers/pageBuilder.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.get('/', pageBuilderController.listPages);
router.get('/:slug', pageBuilderController.getPage);
router.post('/', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), pageBuilderController.createPage);
router.put('/:id/blocks', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), pageBuilderController.setBlocks);
router.put('/:id/publish', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), pageBuilderController.publishPage);

export { router as pageBuilderRoutes };
