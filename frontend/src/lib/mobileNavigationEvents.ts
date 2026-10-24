export const MOBILE_MENU_OPEN_EVENT = 'wmpc:mobile-menu-open';
export const AI_ASSISTANT_EVENT = 'wmpc:ai-assist';
export const AI_ASSISTANT_STATE_EVENT = 'wmpc:ai-assist-state';

/** Ask the single shared mobile drawer to open from any storefront header. */
export function openMobileMenu() {
  window.dispatchEvent(new Event(MOBILE_MENU_OPEN_EVENT));
}

/** Toggle the existing global AI Agent without creating another assistant. */
export function toggleMobileAiAssistant() {
  window.dispatchEvent(new CustomEvent(AI_ASSISTANT_EVENT, {
    detail: { action: 'toggle' },
  }));
}
