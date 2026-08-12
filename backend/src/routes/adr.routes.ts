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

const router = Router();

// Public routes (read-only)
router.get('/', listAdrs);
router.get('/:id', getAdr);
router.get('/search', searchAdrs);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAdr);
router.patch('/:id', updateAdr);
router.delete('/:id', deleteAdr);

export const adrRoutes = router;

export default router;
