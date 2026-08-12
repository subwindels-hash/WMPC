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

const router = Router();

// Public routes (read-only)
router.get('/', listAssetMaintenances);
router.get('/:id', getAssetMaintenance);
router.get('/upcoming', getUpcomingMaintenance);
router.get('/overdue', getOverdueMaintenance);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAssetMaintenance);
router.post('/:id/start', startMaintenance);
router.post('/:id/complete', completeMaintenance);
router.patch('/:id', updateAssetMaintenance);
router.delete('/:id', deleteAssetMaintenance);

export const assetMaintenanceRoutes = router;

export default router;
