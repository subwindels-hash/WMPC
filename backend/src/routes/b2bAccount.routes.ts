import { Router } from 'express';
import {
  createB2BAccount,
  listB2BAccounts,
  getB2BAccount,
  getB2BAccountByRegNumber,
  getB2BAccountsByOwner,
  approveB2BAccount,
  suspendB2BAccount,
  updateCreditLimit,
  updateB2BAccount,
  deleteB2BAccount,
} from '../controllers/b2bAccount.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listB2BAccounts);
router.get('/:id', getB2BAccount);
router.get('/reg-number/:regNumber', getB2BAccountByRegNumber);
router.get('/owner/:ownerId', getB2BAccountsByOwner);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createB2BAccount);
router.post('/:id/approve', approveB2BAccount);
router.post('/:id/suspend', suspendB2BAccount);
router.patch('/:id/credit-limit', updateCreditLimit);
router.patch('/:id', updateB2BAccount);
router.delete('/:id', deleteB2BAccount);

export const b2bAccountRoutes = router;

export default router;
