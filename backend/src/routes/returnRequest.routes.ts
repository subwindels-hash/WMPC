import { Router } from 'express';
import * as c from '../controllers/returnRequest.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);
router.get('/', c.listReturns);
router.post('/', c.createReturn);
router.post('/:id/transition', c.transition);
router.post('/:id/inspect', c.inspect);
router.post('/:id/label', c.label);

export { router as returnRequestRoutes };
