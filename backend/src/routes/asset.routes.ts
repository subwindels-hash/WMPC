import { Router } from 'express';
import {
  createAsset,
  listAssets,
  getAsset,
  updateAsset,
  deleteAsset,
} from '../controllers/asset.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAssets);
router.get('/:id', getAsset);

router.post('/', createAsset);
router.patch('/:id', updateAsset);
router.delete('/:id', deleteAsset);

export const assetRoutes = router;

export default router;
