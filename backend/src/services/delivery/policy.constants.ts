// ============================================================
// WMPC Delivery Service — policy values that are NOT invented here
//
// WMPC's published returns page states: "Most products: 7–30 days from
// delivery, as shown on the product page." The delivery service therefore
// uses the CONSERVATIVE end of the published range as its default window and
// lets operations raise it (`DELIVERY_RETURN_WINDOW_DAYS`) only where the
// product page says so. It never extends a window on its own.
//
// Everything else in the delivery policy (deadlines, COD, pickup, warehouse,
// subsidy minimums) lives in the `delivery_policies` table so an authorised
// administrator changes it without a deploy.
// ============================================================

const DEFAULT_RETURN_WINDOW_DAYS = 7;

function envDays(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw) || raw <= 0) return fallback;
  return Math.min(Math.floor(raw), 30); // never beyond the published range
}

/** Days after verified delivery during which a return may be requested. */
export const RETURN_WINDOW_DAYS = envDays('DELIVERY_RETURN_WINDOW_DAYS', DEFAULT_RETURN_WINDOW_DAYS);

/** Copy used wherever a return timeline is described to a customer. */
export const RETURN_POLICY_NOTE =
  'Returns follow WMPC’s published policy: most products can be returned 7–30 days from delivery as shown on the product page, and refunds follow the published refund timelines after inspection.';
