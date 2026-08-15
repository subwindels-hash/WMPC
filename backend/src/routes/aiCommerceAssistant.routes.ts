import { Router } from 'express';
import {
  createSession,
  getSession,
  getSessionByKey,
  listMySessions,
  closeSession,
  sendMessage,
  listMessages,
  submitFeedback,
  adminListSessions,
  adminGetSession,
} from '../controllers/aiCommerceAssistant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Session routes
router.post('/sessions', createSession);
router.get('/sessions', listMySessions);
router.get('/sessions/:id', getSession);
router.get('/sessions/key/:sessionKey', getSessionByKey);
router.patch('/sessions/:id/close', closeSession);

// Message routes
router.post('/sessions/:id/messages', sendMessage);
router.get('/sessions/:id/messages', listMessages);

// Feedback
router.post('/sessions/:id/feedback', submitFeedback);

// Admin routes (require ADMIN or SUPER_ADMIN)
const adminRouter = Router();
adminRouter.use(authenticate);
adminRouter.use(rbac(['ADMIN', 'SUPER_ADMIN']));
adminRouter.get('/admin/sessions', adminListSessions);
adminRouter.get('/admin/sessions/:id', adminGetSession);

export const aiCommerceAssistantRoutes = router;
export const aiCommerceAssistantAdminRoutes = adminRouter;

export default router;