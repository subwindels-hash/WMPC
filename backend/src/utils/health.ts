import { env } from '../config/env.js';

// ---- Step 1.1 health-check payload (single builder, tested) ----
// The live `GET /health` route serves this exact payload; tests assert the
// builder so the test can never drift into a tautology. Deeper dependency
// pings (DB/Redis/queues) live at /admin/system-health (Session 6) — correct
// ownership, intentionally not duplicated here.

export function healthPayload() {
  return {
    status: 'healthy' as const,
    timestamp: new Date().toISOString(),
    environment: env.NODE_ENV,
    version: '1.0.0',
  };
}
