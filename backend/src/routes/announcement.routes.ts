import { Router } from 'express';
import * as c from '../controllers/announcement.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public/end-user bar and interactions.
router.get('/bar', optionalAuthenticate, c.bar);
router.get('/', optionalAuthenticate, c.list);
// Campaign click for CONFIG-DRIVEN bars (seasonal homepages). Registered
// BEFORE `/:id/click` so the literal path is never shadowed by the id param.
router.post('/click', optionalAuthenticate, c.campaignClick);
router.post('/:id/impression', optionalAuthenticate, c.impression);
router.post('/:id/click', optionalAuthenticate, c.click);

router.use(authenticate);
router.post('/:id/dismiss', c.dismiss);

// Vendor can create own promotions; admin/super admin manages all.
router.post('/vendors/me', c.create);
router.post('/:id/dispatch', requireRoles('ADMIN', 'SUPER_ADMIN'), c.dispatch);
router.get('/campaigns/:campaign/analytics', requireRoles('ADMIN', 'SUPER_ADMIN'), c.campaignAnalytics);
router.get('/:id/analytics', requireRoles('ADMIN', 'SUPER_ADMIN', 'VENDOR'), c.analytics);
router.get('/:id/preview', requireRoles('ADMIN', 'SUPER_ADMIN', 'VENDOR'), c.preview);
router.post('/:id/status', requireRoles('ADMIN', 'SUPER_ADMIN', 'VENDOR'), c.setStatus);
router.put('/:id', requireRoles('ADMIN', 'SUPER_ADMIN', 'VENDOR'), c.update);

// Platform announcements are admin-only.
router.post('/', requireRoles('ADMIN', 'SUPER_ADMIN'), c.create);

export { router as announcementRoutes };
