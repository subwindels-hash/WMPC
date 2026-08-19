import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import * as controller from '../controllers/newsletter.controller.js';

const router = Router();
router.use(authenticate);
// Every authenticated WMPC customer/user/vendor controls their own subscription.
router.get('/subscription', controller.getSubscription);
router.put('/subscription', controller.setSubscription);
// Builder, subscriber directory and delivery are restricted to platform administrators.
router.get('/templates', requireRoles('ADMIN', 'SUPER_ADMIN'), controller.listTemplates);
router.post('/templates', requireRoles('ADMIN', 'SUPER_ADMIN'), controller.saveTemplate);
router.put('/templates/:name', requireRoles('ADMIN', 'SUPER_ADMIN'), controller.saveTemplate);
router.delete('/templates/:name', requireRoles('SUPER_ADMIN'), controller.deleteTemplate);
router.post('/preview', requireRoles('ADMIN', 'SUPER_ADMIN'), controller.preview);
router.get('/subscribers', requireRoles('ADMIN', 'SUPER_ADMIN'), controller.subscribers);
router.post('/campaigns', requireRoles('ADMIN', 'SUPER_ADMIN'), controller.createCampaign);
router.post('/campaigns/:id/send', requireRoles('ADMIN', 'SUPER_ADMIN'), controller.sendCampaign);

export { router as newsletterRoutes };
