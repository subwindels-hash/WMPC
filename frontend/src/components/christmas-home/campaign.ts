import type {
  ChristmasAnnouncement, ChristmasAnnouncementConfig, ChristmasCampaignConfig,
  ChristmasHeroSlide, ChristmasHomepageConfig,
} from './types';

/**
 * Christmas campaign scheduling helpers.
 *
 * Every date here is admin-controlled through the Homepage Manager
 * (`config.campaign`, `config.announcement`, `config.hero.slides[]`), so no
 * countdown, banner or slide is ever hard-coded to a fixed date in the UI.
 */

export function withinWindow(startAt?: string, endAt?: string, now = Date.now()): boolean {
  if (startAt) {
    const start = new Date(startAt).getTime();
    if (Number.isFinite(start) && start > now) return false;
  }
  if (endAt) {
    const end = new Date(endAt).getTime();
    if (Number.isFinite(end) && end < now) return false;
  }
  return true;
}

/** True when the admin-scheduled Christmas campaign is currently running. */
export function campaignIsLive(campaign?: ChristmasCampaignConfig, now = Date.now()): boolean {
  if (!campaign) return true;
  if (campaign.active === false) return false;
  return withinWindow(campaign.startAt, campaign.endAt, now);
}

/**
 * Template the storefront should fall back to when the Christmas campaign
 * window has closed (§49 — auto-deactivate / switch to another template).
 */
export function fallbackTemplate(config?: ChristmasHomepageConfig): string {
  return config?.campaign?.fallbackTemplate || 'MARKETPLACE';
}

/** Hero slides that are active AND inside their own schedule window. */
export function liveSlides(slides: ChristmasHeroSlide[] | undefined, now = Date.now()): ChristmasHeroSlide[] {
  if (!Array.isArray(slides)) return [];
  return slides.filter(slide => slide.active !== false && withinWindow(slide.startAt, slide.endAt, now));
}

/** Announcement messages that are enabled, scheduled and audience-matched. */
export function liveAnnouncements(
  announcement: ChristmasAnnouncementConfig | undefined,
  audience: 'GUESTS' | 'CUSTOMERS' | 'VENDORS',
  now = Date.now(),
): ChristmasAnnouncement[] {
  if (!announcement || announcement.enabled === false) return [];
  if (!withinWindow(announcement.startAt, announcement.endAt, now)) return [];
  const target = String(announcement.audience ?? 'ALL').toUpperCase();
  if (target !== 'ALL' && target !== audience) return [];
  return (announcement.messages ?? []).filter(message => {
    if (message.active === false) return false;
    if (!withinWindow(message.startAt, message.endAt, now)) return false;
    const own = message.audience ? String(message.audience).toUpperCase() : 'ALL';
    return own === 'ALL' || own === audience;
  });
}

/**
 * Countdown target: the admin campaign countdown date, else the campaign end
 * date. When neither is configured yet (fresh install / preview) the target is
 * *derived at runtime* from the current date — the upcoming 25 December — so
 * the timer is always live and never a hard-coded literal.
 */
export function countdownTarget(campaign?: ChristmasCampaignConfig, now = Date.now()): string | null {
  const configured = campaign?.countdownTo || campaign?.endAt;
  if (configured) {
    const time = new Date(configured).getTime();
    if (Number.isFinite(time)) return new Date(time).toISOString();
  }
  const today = new Date(now);
  const year = today.getUTCMonth() === 11 && today.getUTCDate() > 25 ? today.getUTCFullYear() + 1 : today.getUTCFullYear();
  return new Date(Date.UTC(year, 11, 25, 0, 0, 0)).toISOString();
}

export function decorationsEnabled(campaign?: ChristmasCampaignConfig) {
  const decorations = campaign?.decorations ?? {};
  const off = String(decorations.intensity ?? 'subtle').toLowerCase() === 'off';
  return {
    snow: !off && decorations.snow !== false,
    lights: !off && decorations.lights !== false,
    sparkles: !off && decorations.sparkles !== false,
    intensity: String(decorations.intensity ?? 'subtle').toLowerCase(),
  };
}
