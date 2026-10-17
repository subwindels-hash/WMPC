import { Router } from 'express';
import {
  createAiAuditLog,
  listAiAuditLogs,
  getAiAuditLog,
  deleteAiAuditLog,
  getAiAuditLogsByDate,
  getHighRiskAiAuditLogs,
} from '../controllers/aiAuditLog.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Audit records carry actor identity, model decisions and risk signals. They
// were previously world-readable (and any logged-in user could create or
// delete them), which leaked cross-tenant AI decisions and let a caller erase
// evidence. Every route is now authenticated AND role-gated; the row scope is
// the caller's tenant (service reads resolve the ambient request context).
router.use(authenticate);
router.use(requireRoles('ADMIN', 'SUPER_ADMIN'));

// Literal paths must be registered BEFORE '/:id'. When '/:id' came first,
// Express matched '/by-date' and '/high-risk' as ids and the numeric
// coercion rejected them with a 400 — those two endpoints were unreachable.
router.get('/', listAiAuditLogs);
router.get('/by-date', getAiAuditLogsByDate);
router.get('/high-risk', getHighRiskAiAuditLogs);
router.get('/:id', getAiAuditLog);

router.post('/', createAiAuditLog);
// Deleting an audit record is a platform-authority operation: an ADMIN could
// otherwise erase the trail of their own actions.
router.delete('/:id', requireRoles('SUPER_ADMIN'), deleteAiAuditLog);

export const aiAuditLogRoutes = router;

export default router;
