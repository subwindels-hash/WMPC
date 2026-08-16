import { activateScheduledCampaigns } from '../services/campaign.service.js';
import { activateScheduledPromotions } from '../services/promotion.service.js';

let timer: NodeJS.Timeout | null = null;

/**
 * Activate due scheduled campaigns and promotions.
 *
 * Scheduling lives in `sweeps.job.ts` (the single scheduler entry point, which
 * `queue.ts` starts); this module owns the *work*. `startCampaignDispatcher`
 * below is a standalone alternative that nothing currently calls — the sweep
 * invokes `runCampaignDispatcher` directly. Both paths share this one body so
 * the two cannot drift.
 */
export async function runCampaignDispatcher() {
  const campaigns = await activateScheduledCampaigns();
  const promotions = await activateScheduledPromotions();
  return { campaigns, promotions };
}

export function startCampaignDispatcher(intervalMs = 5 * 60 * 1000): void {
  if (timer) return;
  timer = setInterval(() => {
    runCampaignDispatcher().catch((err: Error) =>
      console.error('[campaign-dispatcher] tick failed:', err.message)
    );
  }, intervalMs);
  timer.unref();
  console.log(`[CampaignDispatcher] scheduled campaigns/promotions every ${Math.round(intervalMs / 1000)}s`);
}
