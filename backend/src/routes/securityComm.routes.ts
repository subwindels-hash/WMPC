import { Router } from 'express';
import * as c from '../controllers/securityComm.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);
router.post('/reports', c.report);
router.post('/scan', c.scanContent);
router.get('/reports', requireRoles('ADMIN', 'SUPER_ADMIN'), c.listReports);
router.put('/reports/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.resolveReport);
router.post('/actions', requireRoles('ADMIN', 'SUPER_ADMIN'), c.moderatorAction);
router.post('/investigations', requireRoles('SUPER_ADMIN'), c.createInvestigation);
// Session 13 Deep Batch 2 — voice/video calls + attachments + recordings
router.post('/calls/voice', requireRoles('ADMIN', 'SUPER_ADMIN'), c.startVoice);
router.post('/calls/video', requireRoles('ADMIN', 'SUPER_ADMIN'), c.startVideo);
router.put('/calls/voice/:id/end', c.endVoice);
router.put('/calls/video/:id/end', c.endVideo);
router.post('/calls/:id/recordings', requireRoles('ADMIN', 'SUPER_ADMIN'), c.addRecording);
router.post('/attachments', requireRoles('ADMIN', 'SUPER_ADMIN'), c.addAttachment);
export { router as securityCommRoutes };
