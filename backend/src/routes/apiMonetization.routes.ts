import { Router } from 'express';
import {
  createApiMonetization,
  listApiMonetizations,
  getApiMonetization,
  getApiMonetizationByApiId,
  updateApiMonetization,
  deleteApiMonetization,
} from '../controllers/apiMonetization.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listApiMonetizations);
router.get('/:id', getApiMonetization);
router.get('/api/:apiId', getApiMonetizationByApiId);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createApiMonetization);
router.patch('/:id', updateApiMonetization);
router.delete('/:id', deleteApiMonetization);

export const apiMonetizationRoutes = router;

export default router;
