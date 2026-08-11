import { Router } from 'express';
import {
  createCapacityPlanning,
  listCapacityPlannings,
  getCapacityPlanning,
  getCapacityPlanningByServicePeriod,
  getCapacityUtilization,
  getCapacityAlerts,
  getCapacityHistory,
  updateCapacityPlanning,
  deleteCapacityPlanning,
} from '../controllers/capacityPlanning.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listCapacityPlannings);
router.get('/:id', getCapacityPlanning);
router.get('/service/:service/period/:period', getCapacityPlanningByServicePeriod);
router.get('/service/:service/period/:period/utilization', getCapacityUtilization);
router.get('/alerts', getCapacityAlerts);
router.get('/service/:service/history', getCapacityHistory);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createCapacityPlanning);
router.patch('/:id', updateCapacityPlanning);
router.delete('/:id', deleteCapacityPlanning);

export default router;
