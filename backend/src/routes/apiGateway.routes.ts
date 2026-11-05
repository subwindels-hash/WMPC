import { Router } from 'express';
import {
  createApiGateway,
  listApiGateways,
  getApiGateway,
  updateApiGateway,
  deleteApiGateway,
} from '../controllers/apiGateway.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listApiGateways);
router.get('/:id', getApiGateway);

router.post('/', createApiGateway);
router.patch('/:id', updateApiGateway);
router.delete('/:id', deleteApiGateway);

export const apiGatewayRoutes = router;

export default router;
