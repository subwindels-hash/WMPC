import { Router } from 'express';
import * as campaignController from '../controllers/campaign.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/', campaignController.listCampaigns);
router.post('/', campaignController.createCampaign);
router.post('/:id/send', campaignController.sendCampaign);
router.get('/:id/analytics', campaignController.analytics);

export { router as campaignRoutes };
