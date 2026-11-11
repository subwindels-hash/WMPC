/**
 * Version of the analytics consent notice shown to visitors: the prompt in
 * components/analytics/GoogleAnalytics.tsx and the "Analytics" section of the
 * Privacy page.
 *
 * Raise it — together with GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION in
 * backend/src/services/googleAnalytics.service.ts — whenever that wording
 * changes in substance. Everyone is then asked again: a choice made under an
 * older notice stops counting, on the device and on the server.
 */
export const ANALYTICS_CONSENT_NOTICE_VERSION = 1;
