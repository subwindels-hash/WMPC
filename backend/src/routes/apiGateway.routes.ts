import { Router } from 'express';
import {
  createApiGateway,
  listApiGateways,
  getApiGateway,
  updateApiGateway,
  deleteApiGateway,
} from '../controllers/apiGateway.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listApiGateways);
router.get('/:id', getApiGateway);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createApiGateway);
router.patch('/:id', updateApiGateway);
router.delete('/:id', deleteApiGateway);

export const apiGatewayRoutes = router;

export default router;
