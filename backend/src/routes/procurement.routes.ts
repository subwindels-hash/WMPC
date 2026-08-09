
import { Router } from 'express';
import * as c from '../controllers/procurement.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/suppliers', c.listSuppliers);
router.post('/suppliers', c.registerSupplier);
router.get('/tenders', c.listTenders);
router.post('/tenders', c.createTender);
router.get('/bids', c.listBids);
router.post('/bids', c.submitBid);
router.post('/bid-evaluations', c.evaluateBid);
router.post('/approvals', c.approvePurchase);
router.get('/contracts', c.listContracts);
router.post('/contracts', c.createContract);
router.post('/supplier-performance', c.recordSupplierPerformance);
router.post('/dashboard', c.dashboard);
export { router as procurementRoutes };
