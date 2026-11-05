import { Router } from 'express';
import {
  createAssetMaintenance,
  listAssetMaintenances,
  getAssetMaintenance,
  getUpcomingMaintenance,
  getOverdueMaintenance,
  startMaintenance,
  completeMaintenance,
  updateAssetMaintenance,
  deleteAssetMaintenance,
} from '../controllers/assetMaintenance.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAssetMaintenances);
router.get('/:id', getAssetMaintenance);
router.get('/upcoming', getUpcomingMaintenance);
router.get('/overdue', getOverdueMaintenance);

router.post('/', createAssetMaintenance);
router.post('/:id/start', startMaintenance);
router.post('/:id/complete', completeMaintenance);
router.patch('/:id', updateAssetMaintenance);
router.delete('/:id', deleteAssetMaintenance);

export const assetMaintenanceRoutes = router;

export default router;
