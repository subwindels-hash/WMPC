import { Router } from 'express';
import {
  createArchitectureDecision,
  listArchitectureDecisions,
  getArchitectureDecision,
  updateArchitectureDecision,
  deleteArchitectureDecision,
} from '../controllers/architectureDecision.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listArchitectureDecisions);
router.get('/:id', getArchitectureDecision);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createArchitectureDecision);
router.patch('/:id', updateArchitectureDecision);
router.delete('/:id', deleteArchitectureDecision);

export const architectureDecisionRoutes = router;

export default router;
