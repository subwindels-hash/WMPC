import { Router } from 'express';
import {
  createAppStoreVersion,
  listAppStoreVersions,
  getAppStoreVersion,
  getAppStoreVersionByKey,
  getLatestVersion,
  updateAppStoreVersion,
  deleteAppStoreVersion,
} from '../controllers/appStoreVersion.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAppStoreVersions);
router.get('/:id', getAppStoreVersion);
router.get('/app/:appId/version/:version', getAppStoreVersionByKey);
router.get('/app/:appId/latest', getLatestVersion);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAppStoreVersion);
router.patch('/:id', updateAppStoreVersion);
router.delete('/:id', deleteAppStoreVersion);

export const appStoreVersionRoutes = router;

export default router;
