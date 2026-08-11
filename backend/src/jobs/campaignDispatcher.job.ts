import { activateScheduledCampaigns } from '../services/campaign.service.js';
import { activateScheduledPromotions } from '../services/promotion.service.js';

let timer: NodeJS.Timeout | null = null;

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
