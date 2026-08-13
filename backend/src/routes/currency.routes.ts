import { Router } from 'express';
import * as c from '../controllers/currencyRates.controller.js';

const router = Router();

// Public display rates (never authoritative for money movement).
router.get('/rates', c.rates);
router.get('/convert', c.convert);

export { router as currencyRoutes };
