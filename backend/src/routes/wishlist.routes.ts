import { Router } from 'express';
import * as wishlistController from '../controllers/wishlist.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public: a shared Christmas/occasion wishlist is readable by its token
// (the unguessable token is the credential) — mounted BEFORE `authenticate`.
router.get('/shared/:token', wishlistController.getSharedList);

router.use(authenticate);

router.get('/', wishlistController.getMyWishlist);
router.post('/', wishlistController.addToWishlist);

// ---- Seasonal / named wishlists (§47) ----
// Literal paths are registered BEFORE the `/:productId` params so they are
// never shadowed by the numeric product routes below.
router.get('/lists/mine', wishlistController.myLists);
router.post('/lists', wishlistController.createList);
router.patch('/lists/:listId', wishlistController.renameList);
router.delete('/lists/:listId', wishlistController.deleteList);
router.post('/lists/:listId/share', wishlistController.shareList);
router.post('/items/move', wishlistController.moveItem);
router.get('/price-drops', wishlistController.priceDrops);
router.post('/alerts', wishlistController.upsertAlert);
router.get('/alerts/:productId', wishlistController.getAlertStatus);
router.delete('/alerts/:productId', wishlistController.disableAlert);

router.delete('/:productId', wishlistController.removeFromWishlist);
router.get('/:productId/status', wishlistController.isInWishlist);

export { router as wishlistRoutes };
