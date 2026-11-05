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
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAssetDepreciations);
router.get('/:id', getAssetDepreciation);
router.get('/asset/:assetId/period/:period', getAssetDepreciationByPeriod);
router.get('/asset/:assetId/total', getTotalAccumulatedDepreciation);
router.get('/asset/:assetId/history', getDepreciationHistory);

router.post('/', createAssetDepreciation);
router.patch('/:id', updateAssetDepreciation);
router.delete('/:id', deleteAssetDepreciation);

export const assetDepreciationRoutes = router;

export default router;
