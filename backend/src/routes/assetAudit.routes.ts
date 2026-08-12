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

const router = Router();

// Public routes (read-only)
router.get('/', listAssetAudits);
router.get('/:id', getAssetAudit);
router.get('/asset/:assetId/latest', getLatestAudit);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAssetAudit);
router.post('/:id/close', closeAssetAudit);
router.patch('/:id', updateAssetAudit);
router.delete('/:id', deleteAssetAudit);

export const assetAuditRoutes = router;

export default router;
