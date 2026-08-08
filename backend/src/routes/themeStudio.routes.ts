
import { Router } from 'express';
import * as c from '../controllers/themeStudio.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/packages', c.listPackages);
router.post('/packages', c.createPackage);
router.get('/branding-footer', c.brandingFooter);
router.post('/branding-footer', c.upsertBrandingFooter);
export { router as themeStudioRoutes };
