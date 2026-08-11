import { Router } from 'express';
import {
  createCartSession,
  listCartSessions,
  getCartSession,
  getActiveCartSession,
  addItemToCart,
  removeItemFromCart,
  clearCart,
  checkoutCart,
  abandonCart,
  getAbandonedCartsNeedingReminders,
  updateCartSession,
  deleteCartSession,
} from '../controllers/cartSession.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listCartSessions);
router.get('/:id', getCartSession);
router.get('/user/:userId/active', getActiveCartSession);
router.get('/abandoned/reminders', getAbandonedCartsNeedingReminders);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createCartSession);
router.post('/:id/items', addItemToCart);
router.delete('/:id/items/:productId', removeItemFromCart);
router.post('/:id/clear', clearCart);
router.post('/:id/checkout', checkoutCart);
router.post('/:id/abandon', abandonCart);
router.patch('/:id', updateCartSession);
router.delete('/:id', deleteCartSession);

export default router;
