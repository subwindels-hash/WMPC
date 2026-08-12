import { Router } from 'express';
import {
  createAsset,
  listAssets,
  getAsset,
  updateAsset,
  deleteAsset,
} from '../controllers/asset.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAssets);
router.get('/:id', getAsset);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAsset);
router.patch('/:id', updateAsset);
router.delete('/:id', deleteAsset);

export const assetRoutes = router;

export default router;
