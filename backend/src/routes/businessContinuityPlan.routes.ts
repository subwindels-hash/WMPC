import { Router } from 'express';
import {
  createBusinessContinuityPlan,
  listBusinessContinuityPlans,
  getBusinessContinuityPlan,
  getBusinessContinuityPlanByName,
  testBusinessContinuityPlan,
  activateBusinessContinuityPlan,
  deactivateBusinessContinuityPlan,
  getPlansNeedingTesting,
  updateBusinessContinuityPlan,
  deleteBusinessContinuityPlan,
} from '../controllers/businessContinuityPlan.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listBusinessContinuityPlans);
router.get('/:id', getBusinessContinuityPlan);
router.get('/name/:name', getBusinessContinuityPlanByName);
router.get('/needing-testing', getPlansNeedingTesting);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createBusinessContinuityPlan);
router.post('/:id/test', testBusinessContinuityPlan);
router.post('/:id/activate', activateBusinessContinuityPlan);
router.post('/:id/deactivate', deactivateBusinessContinuityPlan);
router.patch('/:id', updateBusinessContinuityPlan);
router.delete('/:id', deleteBusinessContinuityPlan);

export default router;
