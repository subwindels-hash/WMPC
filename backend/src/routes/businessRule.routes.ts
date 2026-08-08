
import { Router } from 'express';
import * as c from '../controllers/businessRule.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/rules', c.listRules);
router.post('/rules', c.createRule);
router.post('/rules/:id/execute', c.executeRule);
export { router as businessRuleRoutes };
