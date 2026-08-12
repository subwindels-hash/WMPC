import { Router } from 'express';
import {
  createAmlTransactionMonitoring,
  listAmlTransactionMonitoring,
  getAmlTransactionMonitoring,
  updateAmlTransactionMonitoring,
  deleteAmlTransactionMonitoring,
  getHighRiskAmlTransactions,
  getAmlStatistics,
} from '../controllers/amlTransactionMonitoring.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only for admins)
router.get('/statistics', authenticate, getAmlStatistics);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAmlTransactionMonitoring);
router.get('/', listAmlTransactionMonitoring);
router.get('/:id', getAmlTransactionMonitoring);
router.patch('/:id', updateAmlTransactionMonitoring);
router.delete('/:id', deleteAmlTransactionMonitoring);
router.get('/high-risk', getHighRiskAmlTransactions);

export const amlTransactionMonitoringRoutes = router;

export default router;
