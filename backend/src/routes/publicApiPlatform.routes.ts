import { Router } from 'express';
import * as ctrl from '../controllers/publicApiPlatform.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();

// Public discovery
router.get('/scopes', ctrl.getScopes);
router.get('/versions', ctrl.getVersions);
router.get('/docs', ctrl.getDocumentation);

// Authenticated
router.use(authenticate);

// API key management (any authenticated user)
router.post('/keys', ctrl.createApiKey);

// OAuth authorization
router.post('/oauth/authorize', ctrl.authorizeOAuth);

// Rate limit checking
router.get('/rate-limit/:apiKeyId', ctrl.checkRateLimit);

// Usage tracking (internal)
router.post('/usage', ctrl.trackUsage);

// Analytics (admin)
router.get('/analytics', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getUsageAnalytics);

export { router as publicApiPlatformRoutes };