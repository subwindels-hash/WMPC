import { Router } from 'express';
import {
  createCarbonFootprint,
  listCarbonFootprints,
  getCarbonFootprint,
  getCarbonFootprintByKey,
  getTotalEmissions,
  getEmissionsByScope,
  getEmissionsBySource,
  getEmissionsTrend,
  getScopeEmissions,
  updateCarbonFootprint,
  deleteCarbonFootprint,
} from '../controllers/carbonFootprint.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listCarbonFootprints);
router.get('/:id', getCarbonFootprint);
router.get('/scope/:scope/source/:source/period/:period', getCarbonFootprintByKey);
router.get('/total/:period', getTotalEmissions);
router.get('/by-scope/:period', getEmissionsByScope);
router.get('/by-source/:period', getEmissionsBySource);
router.get('/trend', getEmissionsTrend);
router.get('/scopes/:period', getScopeEmissions);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createCarbonFootprint);
router.patch('/:id', updateCarbonFootprint);
router.delete('/:id', deleteCarbonFootprint);

export default router;
