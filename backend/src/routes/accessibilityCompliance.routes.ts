import { Router } from 'express';
import {
  createAccessibilityCompliance,
  listAccessibilityCompliance,
  getAccessibilityCompliance,
  updateAccessibilityCompliance,
  deleteAccessibilityCompliance,
} from '../controllers/accessibilityCompliance.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAccessibilityCompliance);
router.get('/:id', getAccessibilityCompliance);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAccessibilityCompliance);
router.patch('/:id', updateAccessibilityCompliance);
router.delete('/:id', deleteAccessibilityCompliance);

export const accessibilityComplianceRoutes = router;

export default router;
