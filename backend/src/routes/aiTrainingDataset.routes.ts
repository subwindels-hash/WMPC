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

const router = Router();

// Public routes (read-only)
router.get('/', listAiTrainingDatasets);
router.get('/:id', getAiTrainingDataset);
router.get('/by-size', getDatasetsBySize);
router.get('/statistics', getDatasetStatistics);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAiTrainingDataset);
router.patch('/:id', updateAiTrainingDataset);
router.delete('/:id', deleteAiTrainingDataset);

export const aiTrainingDatasetRoutes = router;

export default router;
