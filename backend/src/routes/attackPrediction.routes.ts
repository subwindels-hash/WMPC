import { Router } from 'express';
import {
  createAttackPrediction,
  listAttackPredictions,
  getAttackPrediction,
  getHighRiskPredictions,
  getPredictionsByTarget,
  mitigatePrediction,
  dismissPrediction,
  updateAttackPrediction,
  deleteAttackPrediction,
} from '../controllers/attackPrediction.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAttackPredictions);
router.get('/:id', getAttackPrediction);
router.get('/high-risk', getHighRiskPredictions);
router.get('/target/:targetEntityType/:targetEntityId', getPredictionsByTarget);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAttackPrediction);
router.post('/:id/mitigate', mitigatePrediction);
router.post('/:id/dismiss', dismissPrediction);
router.patch('/:id', updateAttackPrediction);
router.delete('/:id', deleteAttackPrediction);

export const attackPredictionRoutes = router;

export default router;
