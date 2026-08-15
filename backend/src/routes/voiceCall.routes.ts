import { Router } from 'express';
import * as c from '../controllers/voiceCall.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

// ============================================================
// WMPC in-app WebRTC voice calls (session 35)
// Mounted at /api/v1/voice — REST for call records + initiation;
// live SDP/ICE signaling flows over the authenticated socket layer
// (call:offer / call:answer / call:ice / call:end).
// ============================================================

const router = Router();
router.use(authenticate);
router.post('/calls', c.initiateCall);
router.post('/calls/:id/accept', c.acceptCall);
router.post('/calls/:id/reject', c.rejectCall);
router.post('/calls/:id/end', c.endCall);
// REST signal relay for native clients (socket is the primary transport).
router.post('/calls/:id/offer', c.relaySignal);
router.post('/calls/:id/answer', c.relaySignal);
router.post('/calls/:id/ice', c.relaySignal);
router.get('/calls/:id', c.getCall);
router.get('/calls', c.listMyCalls);

export { router as voiceCallRoutes };
