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
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listApiMarketplaces);
router.get('/:id', getApiMarketplace);
router.get('/api/:apiId', getApiMarketplaceByApiId);

router.post('/', createApiMarketplace);
router.patch('/:id', updateApiMarketplace);
router.delete('/:id', deleteApiMarketplace);

export const apiMarketplaceRoutes = router;

export default router;
