import { Router } from 'express';
import * as c from '../controllers/visitorIntelligence.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { visitorTrackLimiter } from '../middleware/rateLimit.middleware.js';

// ============================================================
// WMPC — Visitor Intelligence routes.
//
// PUBLIC   POST   /track                  register / heartbeat / page view
//          POST   /session/end            beacon close (best effort)
// ADMIN    GET    /online                 Who's Online
//          GET    /map                    live visitor map
//          GET    /analytics              Visitor Analytics dashboard
//          GET    /traffic-sources        traffic sources
//          GET    /reports                visitor reports (+ CSV export)
//          GET    /realtime/stream        SSE live updates
// SUPER    GET    /config                 analytics configuration
//          PUT    /config                 analytics configuration write
//
// Public writes carry their own tight rate budget and are excluded
// from the blanket page-traffic limiter (see rateLimit.middleware.ts)
// so a 30-second heartbeat cannot starve ordinary browsing.
// Server-side authorization sits on EVERY admin endpoint: public
// visitors can never reach the monitoring surface, and configuration
// writes are Super Admin only.
// ============================================================

const router = Router();

// ---- Public tracking (anonymous visitors allowed) ----
router.post('/track', visitorTrackLimiter, optionalAuthenticate, c.track);
router.post('/session/end', visitorTrackLimiter, c.endSession);

// ---- Admin monitoring surface (ADMIN + SUPER_ADMIN) ----
const monitor = [authenticate, requireRoles('ADMIN', 'SUPER_ADMIN')] as const;

router.get('/online', ...monitor, c.online);
router.get('/map', ...monitor, c.liveMap);
router.get('/analytics', ...monitor, c.analyticsSummary);
router.get('/traffic-sources', ...monitor, c.trafficSources);
router.get('/reports', ...monitor, c.reports);
router.get('/realtime/stream', ...monitor, c.realtimeStream);

// ---- Super Admin configuration ----
router.get('/config', authenticate, requireRoles('SUPER_ADMIN'), c.getConfig);
router.put('/config', authenticate, requireRoles('SUPER_ADMIN'), c.updateConfig);

export { router as visitorIntelligenceRoutes };
