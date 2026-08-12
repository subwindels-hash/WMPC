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

const router = Router();

// Public routes (read-only)
router.get('/', listAiAuditLogs);
router.get('/:id', getAiAuditLog);
router.get('/by-date', getAiAuditLogsByDate);
router.get('/high-risk', getHighRiskAiAuditLogs);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAiAuditLog);
router.delete('/:id', deleteAiAuditLog);

export const aiAuditLogRoutes = router;

export default router;
