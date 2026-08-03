import { Router } from 'express';
import * as chatController from '../controllers/chat.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';
import { upload } from '../middleware/upload.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/conversations', chatController.listMyConversations);
router.post('/conversations/direct', chatController.createDirectConversation);
router.post('/conversations/support', chatController.createSupportConversation);
router.get('/conversations/:id', chatController.getConversation);
router.get('/conversations/:id/messages', chatController.listMessages);
router.post('/conversations/:id/messages', chatController.sendMessage);
router.post('/conversations/:id/read', chatController.markRead);
router.post('/messages/:id/flag', chatController.flagMessage);

// File sharing (images/files up to 10MB)
router.post('/upload', upload.single('file'), chatController.uploadAttachment);

// Admin moderation
router.get('/admin/flagged', requirePermission('admin', 'manage'), chatController.adminListFlagged);
router.post('/admin/messages/:id/hide', requirePermission('admin', 'manage'), chatController.adminHideMessage);

export { router as chatRoutes };
