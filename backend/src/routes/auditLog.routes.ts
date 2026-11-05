import { Router } from 'express';
import {
  createAuditLog,
  listAuditLogs,
  getAuditLog,
  getAuditLogsByEntity,
  getAuditLogsByUser,
  getRecentAuditLogs,
  getAuditSummaryByAction,
  getAuditSummaryByEntity,
} from '../controllers/auditLog.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Audit logs hold actor, entity and financial metadata. They were previously
// readable without authentication and deletable by any logged-in user. Now every
// route requires an ADMIN or SUPER_ADMIN, and no route deletes audit entries.
const operator = requireRoles('ADMIN', 'SUPER_ADMIN');

router.use(authenticate, operator);
router.get('/', listAuditLogs);
router.get('/recent', getRecentAuditLogs);
router.get('/summary/action', getAuditSummaryByAction);
router.get('/summary/entity', getAuditSummaryByEntity);
router.get('/entity/:entityType/:entityId', getAuditLogsByEntity);
router.get('/user/:userId', getAuditLogsByUser);
router.get('/:id', getAuditLog);
router.post('/', createAuditLog);

export const auditLogRoutes = router;

export default router;
