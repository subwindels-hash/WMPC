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
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAttackPredictions);
router.get('/:id', getAttackPrediction);
router.get('/high-risk', getHighRiskPredictions);
router.get('/target/:targetEntityType/:targetEntityId', getPredictionsByTarget);

router.post('/', createAttackPrediction);
router.post('/:id/mitigate', mitigatePrediction);
router.post('/:id/dismiss', dismissPrediction);
router.patch('/:id', updateAttackPrediction);
router.delete('/:id', deleteAttackPrediction);

export const attackPredictionRoutes = router;

export default router;
