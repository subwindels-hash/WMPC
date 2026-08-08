
import { Router } from 'express';
import * as c from '../controllers/taxIntelligence.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/rules', c.listRules);
router.post('/rules', c.createRule);
router.post('/invoices', c.createInvoice);
export { router as taxIntelligenceRoutes };
