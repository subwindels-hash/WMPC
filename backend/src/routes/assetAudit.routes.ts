import { Router } from 'express';
import {
  createAssetAudit,
  listAssetAudits,
  getAssetAudit,
  getLatestAudit,
  closeAssetAudit,
  updateAssetAudit,
  deleteAssetAudit,
} from '../controllers/assetAudit.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAssetAudits);
router.get('/:id', getAssetAudit);
router.get('/asset/:assetId/latest', getLatestAudit);

router.post('/', createAssetAudit);
router.post('/:id/close', closeAssetAudit);
router.patch('/:id', updateAssetAudit);
router.delete('/:id', deleteAssetAudit);

export const assetAuditRoutes = router;

export default router;
