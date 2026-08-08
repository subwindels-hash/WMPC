import { Router } from 'express';
import * as c from '../controllers/installment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);
router.get('/my/plans', c.listPlans);
router.post('/:productId/plans', c.createPlan);
router.post('/schedules/:scheduleId/pay', c.pay);
router.post('/plans/:planId/payoff', c.payoff);

export { router as installmentRoutes };
