import { Router } from 'express';
import * as c from '../controllers/seoIntelligence.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.get('/products/:productId', c.getProductSeo);
// Session 13 Deep Batch 2 — Security Configuration Center + sitemap (admin-gated)
router.get('/sitemap', c.sitemap);
// Unified SEO+AEO+GEO audit (admin-only)
router.get('/audit', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), c.audit);
router.get('/settings', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), c.getSeoSettings);
router.put('/settings', authenticate, requireRoles('SUPER_ADMIN'), c.updateSeoSetting);
router.get('/security-config', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), c.getSecurityConfig);
router.put('/security-config', authenticate, requireRoles('SUPER_ADMIN'), c.updateSecurityConfig);
export { router as seoIntelligenceRoutes };
