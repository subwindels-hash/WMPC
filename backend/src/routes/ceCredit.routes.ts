import { Router } from 'express';
import {
  createCeCredit,
  listCeCredits,
  getCeCredit,
  getCeCreditsByUserProgram,
  getTotalCreditsByUser,
  getTotalCreditsByProgram,
  getExpiringCredits,
  getExpiredCredits,
  extendCreditExpiration,
  updateCeCredit,
  deleteCeCredit,
} from '../controllers/ceCredit.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listCeCredits);
router.get('/:id', getCeCredit);
router.get('/user/:userId/program/:programId', getCeCreditsByUserProgram);
router.get('/user/:userId/total', getTotalCreditsByUser);
router.get('/program/:programId/total', getTotalCreditsByProgram);
router.get('/expiring', getExpiringCredits);
router.get('/expired', getExpiredCredits);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createCeCredit);
router.post('/:id/extend', extendCreditExpiration);
router.patch('/:id', updateCeCredit);
router.delete('/:id', deleteCeCredit);

export default router;
