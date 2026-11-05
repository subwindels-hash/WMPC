import { Router } from 'express';
import {
  createB2BQuote,
  listB2BQuotes,
  getB2BQuote,
  getB2BQuoteByNumber,
  getB2BQuotesByAccount,
  getB2BQuotesByVendor,
  sendB2BQuote,
  acceptB2BQuote,
  rejectB2BQuote,
  getQuotesNeedingFollowUp,
  getExpiredQuotes,
  updateB2BQuote,
  deleteB2BQuote,
} from '../controllers/b2bQuote.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listB2BQuotes);
router.get('/:id', getB2BQuote);
router.get('/number/:quoteNumber', getB2BQuoteByNumber);
router.get('/account/:accountId', getB2BQuotesByAccount);
router.get('/vendor/:vendorId', getB2BQuotesByVendor);
router.get('/needing-follow-up', getQuotesNeedingFollowUp);
router.get('/expired', getExpiredQuotes);

router.post('/', createB2BQuote);
router.post('/:id/send', sendB2BQuote);
router.post('/:id/accept', acceptB2BQuote);
router.post('/:id/reject', rejectB2BQuote);
router.patch('/:id', updateB2BQuote);
router.delete('/:id', deleteB2BQuote);

export const b2bQuoteRoutes = router;

export default router;
