import { Router } from 'express';
import * as ctrl from '../controllers/globalCommerce.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Exchange rates
router.get('/exchange-rates', ctrl.getExchangeRates);

// Currency conversion
router.post('/convert-currency', ctrl.convertCurrency);
router.get('/supported-currencies', ctrl.getSupportedCurrencies);

export { router as globalCommerceRoutes };