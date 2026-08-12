import { Router } from 'express';
import {
  createApiMarketplace,
  listApiMarketplaces,
  getApiMarketplace,
  getApiMarketplaceByApiId,
  updateApiMarketplace,
  deleteApiMarketplace,
} from '../controllers/apiMarketplace.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listApiMarketplaces);
router.get('/:id', getApiMarketplace);
router.get('/api/:apiId', getApiMarketplaceByApiId);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createApiMarketplace);
router.patch('/:id', updateApiMarketplace);
router.delete('/:id', deleteApiMarketplace);

export const apiMarketplaceRoutes = router;

export default router;
