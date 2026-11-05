import { Router } from 'express';
import {
  createAiTrainingDataset,
  listAiTrainingDatasets,
  getAiTrainingDataset,
  updateAiTrainingDataset,
  deleteAiTrainingDataset,
  getDatasetsBySize,
  getDatasetStatistics,
} from '../controllers/aiTrainingDataset.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAiTrainingDatasets);
router.get('/:id', getAiTrainingDataset);
router.get('/by-size', getDatasetsBySize);
router.get('/statistics', getDatasetStatistics);

router.post('/', createAiTrainingDataset);
router.patch('/:id', updateAiTrainingDataset);
router.delete('/:id', deleteAiTrainingDataset);

export const aiTrainingDatasetRoutes = router;

export default router;
