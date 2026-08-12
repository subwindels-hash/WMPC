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
  deleteAuditLog,
} from '../controllers/auditLog.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public routes (read-only)
router.get('/', listAuditLogs);
router.get('/:id', getAuditLog);
router.get('/entity/:entityType/:entityId', getAuditLogsByEntity);
router.get('/user/:userId', getAuditLogsByUser);
router.get('/recent', getRecentAuditLogs);
router.get('/summary/action', getAuditSummaryByAction);
router.get('/summary/entity', getAuditSummaryByEntity);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAuditLog);
router.delete('/:id', deleteAuditLog);

export const auditLogRoutes = router;

export default router;
