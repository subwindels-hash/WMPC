import { Router } from 'express';
import * as c from '../controllers/giftCardPublicApi.controller.js';
import * as dev from '../controllers/developerPlatform.controller.js';
import { requireDeveloperApi } from '../middleware/developerApiAuth.middleware.js';
import { authenticate } from '../middleware/auth.middleware.js';

// ============================================================
// /developers — developer identity + credential lifecycle.
//   GET  /me              API-key (developers:read) — account + access info
//   GET  /me/session      session-authenticated portal view (same payload)
//   POST /api-keys        session (portal) — create scoped key, secret once
//   POST /api-keys/:id/rotate  session — rotate, new secret shown once
// ============================================================
const router = Router();

router.get('/me', requireDeveloperApi('developers:read'), c.me);
router.get('/me/session', authenticate, c.meSession);
router.post('/api-keys', authenticate, dev.createKey);
router.post('/api-keys/:id/rotate', authenticate, dev.rotateKey);

export { router as developerApiRoutes };
