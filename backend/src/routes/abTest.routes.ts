import { Router } from 'express';
import {
  createAbTest,
  listAbTests,
  getAbTest,
  updateAbTest,
  deleteAbTest,
} from '../controllers/abTest.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAbTests);
router.get('/:id', getAbTest);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAbTest);
router.patch('/:id', updateAbTest);
router.delete('/:id', deleteAbTest);

export const abTestRoutes = router;

export default router;
