import { getData, postData } from "../api/client";

/**
 * Other services, including market-specific airtime, data, bills, identity, business,
 * messaging). Backed by `GET /ng/services`, `POST /ng/services/quote` and
 * `POST /ng/services/purchase` — the same catalog and pricing engine the web
 * `/services` page uses, so a quote here matches the web quote exactly.
 */

export interface NigerianCatalogConfig {
  destinationLabel?: string;
  productCodeLabel?: string;
  productCodeRequired?: boolean;
  strictProductCodes?: boolean;
  minAmount?: number;
  maxAmount?: number;
  fixedAmount?: number;
  products?: { code: string; amount?: number; label?: string }[];
  billingCurrency?: string;
  [key: string]: unknown;
}

export interface NigerianCatalogEntry {
  id: number;
  service_type: string;
  provider: string;
  label: string;
  category?: string | null;
  price_markup?: string | number | null;
  is_enabled?: boolean;
  config?: NigerianCatalogConfig | null;
}

export interface ServiceQuote {
  serviceType: string;
  productCode: string | null;
  faceValue: number;
  markupPercent: number;
  markupAmount: number;
  chargeAmount: number;
  currency: string;
  providerAmount?: number;
  providerCurrency?: string;
  exchangeRate?: number;
}

export interface QuoteResult {
  catalogId: number;
  provider: string;
  label: string;
  quote: ServiceQuote;
  providerDetails?: Record<string, unknown>;
}

export interface PurchaseResult {
  orderId?: number;
  id?: number;
  status?: string;
  quote?: ServiceQuote;
  chargeAmount?: number;
  [key: string]: unknown;
}

/** Public catalog of enabled services. */
export async function listServiceCatalog(): Promise<NigerianCatalogEntry[]> {
  const data = await getData<
    NigerianCatalogEntry[] | { items?: NigerianCatalogEntry[] }
  >("/ng/services");
  const entries = Array.isArray(data) ? data : (data?.items ?? []);
  return entries.filter((entry) => entry.is_enabled !== false);
}

/** Public, authoritative price quote (no account required). */
export async function quoteService(input: {
  catalogId?: number;
  serviceType: string;
  productCode?: string;
  destination?: string;
  amount?: number;
}): Promise<QuoteResult> {
  return postData<QuoteResult>("/ng/services/quote", input);
}

/** Wallet purchase. Requires a signed-in shopper. */
export async function purchaseService(
  input: {
    catalogId?: number;
    serviceType: string;
    productCode?: string;
    destination: string;
    amount?: number;
    units?: string;
    metadata?: Record<string, unknown>;
  },
  idempotencyKey: string,
): Promise<PurchaseResult> {
  return postData<PurchaseResult>(
    "/ng/services/purchase",
    { ...input, paymentMethod: "WALLET" },
    { headers: { "Idempotency-Key": idempotencyKey } },
  );
}

/** Group label used by the services screen ("telecom", "utilities", …). */
export function serviceCategory(entry: NigerianCatalogEntry): string {
  const category = (entry.category ?? "").trim();
  if (category) return category;
  return entry.service_type.toLowerCase().replace(/_/g, " ");
}

/** Human label for a catalog product code (falls back to the code itself). */
export function productLabel(
  entry: NigerianCatalogEntry,
  code: string,
): string {
  const product = entry.config?.products?.find((item) => item.code === code);
  return product?.label ?? code;
}

// ---- Service marketplace checkout (parity with /services on web) ----

export interface ServiceOrderRecord {
  id: number;
  status?: string;
  service_type?: string;
  serviceType?: string;
  label?: string;
  charge_amount?: number;
  chargeAmount?: number;
  currency?: string;
  created_at?: string;
  createdAt?: string;
  [key: string]: unknown;
}

/** My service orders (the fulfilment list under the marketplace). */
export async function listMyServiceOrders(): Promise<ServiceOrderRecord[]> {
  const data = await getData<ServiceOrderRecord[] | { items?: ServiceOrderRecord[] }>("/ng/orders");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

/** Gateway-funded checkout (card/bank) instead of an instant wallet purchase. */
export async function gatewayCheckoutService(
  input: {
    catalogId?: number;
    serviceType: string;
    productCode?: string;
    destination: string;
    amount?: number;
    units?: string;
    metadata?: Record<string, unknown>;
  },
  idempotencyKey: string,
): Promise<PurchaseResult> {
  return postData<PurchaseResult>(
    "/ng/services/gateway-checkout",
    { ...input, paymentMethod: "GATEWAY" },
    { headers: { "Idempotency-Key": idempotencyKey } },
  );
}

/** Ask the provider for the live status of an order. */
export async function pollServiceOrder(orderId: number): Promise<unknown> {
  return postData<unknown>(`/ng/orders/${orderId}/poll`);
}

/** Check a pending gateway payment and continue fulfilment if settled. */
export async function confirmServiceOrderPayment(orderId: number): Promise<unknown> {
  return postData<unknown>(`/ng/orders/${orderId}/payment/confirm`);
}

/** Resume fulfilment of an order whose payment already settled. */
export async function resumeServiceOrderFulfilment(orderId: number): Promise<unknown> {
  return postData<unknown>(`/ng/orders/${orderId}/payment/resume`);
}
