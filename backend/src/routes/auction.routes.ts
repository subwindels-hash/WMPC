import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import * as auctionController from '../controllers/auction.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// ------------------------------------------------------------------
// Auction Module routes (Session 37)
// Server-side authorization on every route; RBAC enforced here and
// re-checked in the service (ownership + state guard). Clients can
// never set auction status directly — only discrete actions.
// ------------------------------------------------------------------

// Bid path gets its own tighter limiter (anti bid-spam, spec §13).
const bidRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.AUCTION_BID_RATE_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const u = (req as Request & { user?: { userId?: number } }).user;
    return u?.userId ? `user:${u.userId}` : req.ip || "unknown";
  },
  message: {
    success: false,
    error: {
      code: 'AUCTION_BID_RATE_LIMITED',
      message: 'Too many bid attempts — please slow down',
    },
  },
});

// ---------------- Public catalogue ----------------
router.get('/', auctionController.listAuctions);

// ---------------- Authenticated "me" surfaces ----------------
// Declared BEFORE /:id so "me" is never parsed as an id.
router.get('/me/bids', authenticate, auctionController.listMyBids);
router.get('/me/auctions', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), auctionController.listMyAuctions);

// ---------------- Vendor management ----------------
router.post('/', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), auctionController.createAuction);
router.patch('/:id', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), auctionController.updateAuction);
router.post('/:id/publish', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), auctionController.publishAuction);
router.post('/:id/cancel', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), auctionController.cancelAuction);
router.get('/:id/vendor-bids', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), auctionController.vendorBidHistory);

// ---------------- Single auction (public, identity-aware) ----------------
router.get('/product/:productId', optionalAuthenticate, auctionController.getAuctionForProduct);
router.get('/:id', optionalAuthenticate, auctionController.getAuction);
router.get('/:id/bids', auctionController.listAuctionBids);

// ---------------- Bidding + Buy Now ----------------
router.post('/:id/bids', authenticate, bidRateLimiter, auctionController.placeBid);
router.post('/:id/buy-now', authenticate, bidRateLimiter, auctionController.buyNow);
router.post('/:id/pay', authenticate, auctionController.finalizeWinnerPurchase);
router.post('/:id/accept-fallback', authenticate, auctionController.acceptFallbackOffer);
router.post('/:id/watch', authenticate, auctionController.watchAuction);
router.delete('/:id/watch', authenticate, auctionController.unwatchAuction);

export { router as auctionRoutes };
