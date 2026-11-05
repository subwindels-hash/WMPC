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

// Audit records are sensitive administrative evidence. Every route requires
// an authenticated platform administrator; there is deliberately no DELETE
// route — audit entries must not be removable through the API. Database-level
// refusal is enforced by migration 20261105104000_audit_logs_immutability.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));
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
