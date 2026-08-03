import { Router } from 'express';
import * as loyaltyController from '../controllers/loyalty.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/account', loyaltyController.getAccount);
router.get('/transactions', loyaltyController.listTransactions);
router.post('/redeem', loyaltyController.redeem);

export { router as loyaltyRoutes };
