import { Router } from 'express';
import {
  createAnomalyDetection,
  listAnomalyDetections,
  getAnomalyDetection,
  updateAnomalyDetection,
  deleteAnomalyDetection,
  getHighSeverityAnomalies,
  resolveAnomaly,
  markAsFalsePositive,
  getAnomalyStatistics,
} from '../controllers/anomalyDetection.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only for admins)
router.get('/statistics', authenticate, getAnomalyStatistics);
router.get('/high-severity', authenticate, getHighSeverityAnomalies);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAnomalyDetection);
router.get('/', listAnomalyDetections);
router.get('/:id', getAnomalyDetection);
router.patch('/:id', updateAnomalyDetection);
router.delete('/:id', deleteAnomalyDetection);
router.post('/:id/resolve', resolveAnomaly);
router.post('/:id/false-positive', markAsFalsePositive);

export const anomalyDetectionRoutes = router;

export default router;
