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
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listB2BAccounts);
router.get('/:id', getB2BAccount);
router.get('/reg-number/:regNumber', getB2BAccountByRegNumber);
router.get('/owner/:ownerId', getB2BAccountsByOwner);

router.post('/', createB2BAccount);
router.post('/:id/approve', approveB2BAccount);
router.post('/:id/suspend', suspendB2BAccount);
router.patch('/:id/credit-limit', updateCreditLimit);
router.patch('/:id', updateB2BAccount);
router.delete('/:id', deleteB2BAccount);

export const b2bAccountRoutes = router;

export default router;
