import { Router } from 'express';
import {
  createCarbonGoal,
  listCarbonGoals,
  getCarbonGoal,
  getCarbonGoalByYear,
  getLatestCarbonGoal,
  getCarbonGoalProgress,
  getCarbonGoalsWithProgress,
  updateCurrentTons,
  updateCarbonGoal,
  deleteCarbonGoal,
} from '../controllers/carbonGoal.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listCarbonGoals);
router.get('/:id', getCarbonGoal);
router.get('/year/:year', getCarbonGoalByYear);
router.get('/latest', getLatestCarbonGoal);
router.get('/:id/progress', getCarbonGoalProgress);
router.get('/with-progress', getCarbonGoalsWithProgress);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createCarbonGoal);
router.post('/:id/update-tons', updateCurrentTons);
router.patch('/:id', updateCarbonGoal);
router.delete('/:id', deleteCarbonGoal);

export default router;
