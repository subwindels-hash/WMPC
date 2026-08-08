import { Router } from 'express';
import * as c from '../controllers/stream.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/:productId/sessions', c.listSessions);

router.use(authenticate);
router.post('/:productId/sessions', c.createSession);
router.post('/:productId/playback', c.track);
router.get('/:productId/playback/summary', c.summary);

export { router as streamRoutes };
