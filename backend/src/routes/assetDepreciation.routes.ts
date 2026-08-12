import { Router } from 'express';
import {
  createAssetDepreciation,
  listAssetDepreciations,
  getAssetDepreciation,
  getAssetDepreciationByPeriod,
  getTotalAccumulatedDepreciation,
  getDepreciationHistory,
  updateAssetDepreciation,
  deleteAssetDepreciation,
} from '../controllers/assetDepreciation.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAssetDepreciations);
router.get('/:id', getAssetDepreciation);
router.get('/asset/:assetId/period/:period', getAssetDepreciationByPeriod);
router.get('/asset/:assetId/total', getTotalAccumulatedDepreciation);
router.get('/asset/:assetId/history', getDepreciationHistory);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAssetDepreciation);
router.patch('/:id', updateAssetDepreciation);
router.delete('/:id', deleteAssetDepreciation);

export const assetDepreciationRoutes = router;

export default router;
