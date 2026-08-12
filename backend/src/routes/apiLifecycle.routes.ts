import { Router } from 'express';
import {
  createApiLifecycle,
  listApiLifecycles,
  getApiLifecycle,
  getApiLifecycleByVersion,
  updateApiLifecycle,
  deleteApiLifecycle,
} from '../controllers/apiLifecycle.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listApiLifecycles);
router.get('/:id', getApiLifecycle);
router.get('/api/:apiId/version/:version', getApiLifecycleByVersion);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createApiLifecycle);
router.patch('/:id', updateApiLifecycle);
router.delete('/:id', deleteApiLifecycle);

export const apiLifecycleRoutes = router;

export default router;
