import { Router } from 'express';
import * as c from '../controllers/aiRecommendation.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/for-you/:userId', c.forYou);
router.get('/frequently-bought/:productId', c.frequentlyBought);
router.get('/similar/:productId', c.similar);

// Session 36 Module 3 (spec §18) — AI product assistant: natural-language
// query → REAL products with match reasons (never fabricated).
router.post('/assistant', optionalAuthenticate, c.assistant);

export { router as aiRecommendationRoutes };
