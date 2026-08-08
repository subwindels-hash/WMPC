
import { Router } from 'express';
import * as c from '../controllers/governmentEdition.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/procurement', c.createProcurement);
router.post('/public-tenders', c.createPublicTender);
export { router as governmentEditionRoutes };
