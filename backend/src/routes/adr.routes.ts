import { Router } from 'express';
import {
  createAdr,
  listAdrs,
  getAdr,
  updateAdr,
  deleteAdr,
  searchAdrs,
} from '../controllers/adr.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAdrs);
router.get('/:id', getAdr);
router.get('/search', searchAdrs);

router.post('/', createAdr);
router.patch('/:id', updateAdr);
router.delete('/:id', deleteAdr);

export const adrRoutes = router;

export default router;
