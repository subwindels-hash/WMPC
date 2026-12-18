/**
 * Vendor workspace services — products, inventory, orders, store settings,
 * analytics, settlements, promotions, live studio and kitchen operations.
 *
 * Every call is the same endpoint the web vendor dashboard uses, so the same
 * permissions and business rules apply (the backend re-checks ownership on
 * every write; the app never trusts a locally-cached vendor id).
 */
import api, { getData, postData, putData } from "../api/client";
import type {
  Coupon,
  Order,
  Product,
  ProductType,
  VariantOptions,
} from "../types";

/* ---------------- Overview ---------------- */

export interface VendorDashboard {
  revenue?: number;
  orders?: number;
  units_sold?: number;
  average_order_value?: number;
  conversion_rate?: number;
  product_views?: number;
  low_stock?: { id: number; name: string; stock: number }[];
  top_products?: { id: number; name: string; units: number; revenue: number }[];
  revenue_series?: { date: string; revenue: number }[];
  [key: string]: unknown;
}

export async function getVendorDashboard(
  days = 30,
): Promise<VendorDashboard | null> {
  try {
    return await getData<VendorDashboard>("/analytics/vendor/dashboard", {
      params: { days },
    });
  } catch {
    return null;
  }
}

/* ---------------- Products ---------------- */

export async function listMyProducts(input: {
  vendorId: number;
  search?: string;
  productType?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: Product[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> {
  const res = await api.get("/products", {
    params: {
      vendorId: input.vendorId,
      search: input.search || undefined,
      productType: input.productType || undefined,
      page: input.page ?? 1,
      limit: input.limit ?? 20,
    },
  });
  const items = Array.isArray(res.data?.data)
    ? (res.data.data as Product[])
    : [];
  return {
    items,
    pagination: res.data?.meta?.pagination ?? {
      page: input.page ?? 1,
      limit: input.limit ?? 20,
      total: items.length,
      totalPages: 1,
    },
  };
}

/** Full product payload for the edit form (includes non-active statuses). */
export async function getMyProduct(id: number): Promise<Product> {
  return getData<Product>(`/products/${id}`);
}

export interface ProductTypeField {
  key: string;
  label: string;
  kind:
    | "text"
    | "number"
    | "boolean"
    | "list"
    | "json"
    | "select"
    | "date"
    | string;
  group?: "core" | "type" | string;
  required?: boolean;
  help?: string;
  options?: { value: string; label?: string }[] | string[];
  placeholder?: string;
}

export interface ProductTypeSchema {
  type: string;
  label?: string;
  description?: string;
  fields: ProductTypeField[];
}

export async function getProductTypeSchema(
  type: ProductType | string,
): Promise<ProductTypeSchema> {
  return getData<ProductTypeSchema>(
    `/product-types/${encodeURIComponent(String(type))}`,
  );
}

export async function createTypedProduct(
  type: string,
  payload: Record<string, unknown>,
  publish: boolean,
): Promise<{ product: Product }> {
  return postData<{ product: Product }>(`/product-types/${type}/products`, {
    ...payload,
    publish,
  });
}

export async function updateProduct(
  id: number,
  payload: Record<string, unknown>,
): Promise<Product> {
  return putData<Product>(`/products/${id}`, payload);
}

export async function setProductStatus(
  id: number,
  status: string,
): Promise<Product> {
  return updateProduct(id, { status });
}

export async function deleteProduct(id: number): Promise<void> {
  await api.delete(`/products/${id}`);
}

export async function setProductVariants(
  id: number,
  variantOptions: VariantOptions | null,
): Promise<Product> {
  return updateProduct(id, { variantOptions });
}

/** Uploads a product photo/video and returns the stored URL. */
export async function uploadProductMedia(file: {
  uri: string;
  name: string;
  type: string;
}): Promise<{ url: string; kind: "image" | "video" }> {
  const form = new FormData();
  form.append("file", file as unknown as Blob);
  const res = await api.post("/products/media-upload", form);
  return res.data.data as { url: string; kind: "image" | "video" };
}

/* ---------------- Inventory ---------------- */

export interface InventoryRecord {
  product_id?: number;
  quantity?: number;
  reserved?: number;
  available?: number;
  low_stock_threshold?: number;
  [key: string]: unknown;
}

export async function getInventory(
  productId: number,
): Promise<InventoryRecord | null> {
  try {
    return await getData<InventoryRecord>(`/catalog/inventory/${productId}`);
  } catch {
    return null;
  }
}

export async function adjustInventory(
  productId: number,
  delta: number,
  reason?: string,
): Promise<InventoryRecord> {
  return postData<InventoryRecord>(`/catalog/inventory/${productId}/adjust`, {
    delta,
    reason: reason || "Mobile inventory adjustment",
  });
}

/* ---------------- Orders ---------------- */

export interface VendorOrderResult {
  orders: Order[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function listVendorOrders(
  page = 1,
  status?: string,
): Promise<VendorOrderResult> {
  const res = await api.get("/orders", {
    params: { page, limit: 20, ...(status ? { status } : {}) },
  });
  const orders = Array.isArray(res.data?.data)
    ? (res.data.data as Order[])
    : [];
  return {
    orders,
    pagination: res.data?.meta?.pagination ?? {
      page,
      limit: 20,
      total: orders.length,
      totalPages: 1,
    },
  };
}

export const ORDER_STATUSES = [
  "PENDING",
  "PAID",
  "PROCESSING",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
  "REFUNDED",
] as const;

export async function updateOrderStatus(
  id: number,
  status: string,
  note?: string,
): Promise<Order> {
  return putData<Order>(`/orders/${id}/status`, {
    status,
    ...(note ? { note } : {}),
  });
}

/* ---------------- Store settings ---------------- */

export interface StoreSetting {
  id?: number;
  category: string;
  key?: string;
  value: unknown;
  updated_at?: string;
}

export async function getStoreSettings(): Promise<StoreSetting[]> {
  const data = await getData<StoreSetting[] | { items?: StoreSetting[] }>(
    "/store/settings",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function updateStoreSetting(
  category: string,
  value: unknown,
): Promise<StoreSetting> {
  return putData<StoreSetting>("/store/settings", { category, value });
}

/* ---------------- Analytics & money ---------------- */

export interface CommissionSummary {
  total_sales?: number;
  commission_earned?: number;
  pending?: number;
  paid?: number;
  rate?: number;
  [key: string]: unknown;
}

export async function getCommissionSummary(): Promise<CommissionSummary | null> {
  try {
    return await getData<CommissionSummary>("/commissions/vendor/summary");
  } catch {
    return null;
  }
}

export interface SettlementAccount {
  id: number;
  bank_name?: string;
  masked_account_number?: string;
  account_holder_name?: string;
  currency?: string;
  status?: string;
  verification_status?: string;
  payout_status?: string;
  is_active?: boolean;
}

export interface Settlement {
  id: number;
  amount: string | number;
  status: string;
  period_start?: string;
  period_end?: string;
  created_at?: string;
  released_at?: string | null;
}

export interface SettlementDashboard {
  available_balance?: number;
  pending_balance?: number;
  lifetime_paid?: number;
  settlements?: Settlement[];
  accounts?: SettlementAccount[];
  [key: string]: unknown;
}

export async function getSettlementDashboard(): Promise<SettlementDashboard | null> {
  try {
    return await getData<SettlementDashboard>("/vendor-settlements/dashboard");
  } catch {
    return null;
  }
}

export async function listSettlements(): Promise<Settlement[]> {
  const data = await getData<
    Settlement[] | { items?: Settlement[]; settlements?: Settlement[] }
  >("/vendor-settlements/settlements");
  if (Array.isArray(data)) return data;
  return data?.settlements ?? data?.items ?? [];
}

export async function listSettlementAccounts(): Promise<SettlementAccount[]> {
  const data = await getData<
    SettlementAccount[] | { items?: SettlementAccount[] }
  >("/vendor-settlements/accounts");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function listPendingSettlementAccounts(): Promise<SettlementAccount[]> {
  const data = await getData<
    SettlementAccount[] | { items?: SettlementAccount[] }
  >("/vendor-settlements/accounts/pending");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function createSettlementAccount(input: {
  vendorId: number;
  legalBusinessName: string;
  bankName: string;
  bankCode: string;
  bankAccountIdentifier: string;
  accountHolderName: string;
  gateway: "PAYSTACK" | "FLUTTERWAVE";
  settlementCurrency?: string;
  previousAccountVerificationToken?: string;
  stepUpToken?: string;
}): Promise<SettlementAccount> {
  return postData<SettlementAccount>("/vendor-settlements/accounts", input);
}

/* ---------------- Promotions ---------------- */

export async function listCoupons(): Promise<Coupon[]> {
  const data = await getData<Coupon[] | { items?: Coupon[] }>("/coupons");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function createCoupon(input: {
  code: string;
  type: "PERCENTAGE" | "FIXED";
  value: number;
  minOrderAmount?: number;
  usageLimit?: number;
  expiresAt?: string;
}): Promise<Coupon> {
  return postData<Coupon>("/coupons", input);
}

export interface FlashSale {
  id?: number;
  product_id: number;
  sale_price: string | number;
  starts_at?: string;
  ends_at: string;
  status?: string;
  product?: {
    id: number;
    name: string;
    price?: string | number;
    images?: { images?: string[] } | string[] | null;
  };
}

export async function listFlashSales(): Promise<FlashSale[]> {
  const data = await getData<FlashSale[] | { items?: FlashSale[] }>(
    "/flash-sales",
    {
      params: { mine: true },
    },
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function createFlashSale(input: {
  productId: number;
  salePrice: number;
  startsAt?: string;
  endsAt: string;
}): Promise<FlashSale> {
  return postData<FlashSale>("/flash-sales", input);
}

export async function stopFlashSale(productId: number): Promise<void> {
  await api.delete(`/flash-sales/${productId}`);
}

/* ---------------- Live studio ---------------- */

export interface VendorLiveStream {
  id: number;
  title: string;
  status: string;
  viewer_count?: number;
  playback_url?: string | null;
  ingest_url?: string | null;
  scheduled_for?: string | null;
  thumbnail_url?: string | null;
}

export async function listVendorStreams(): Promise<VendorLiveStream[]> {
  const data = await getData<
    VendorLiveStream[] | { items?: VendorLiveStream[] }
  >("/livestreams/vendor/my");
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function createStream(input: {
  title: string;
  description?: string;
  scheduledFor?: string;
}): Promise<VendorLiveStream> {
  return postData<VendorLiveStream>("/livestreams", input);
}

export async function startStream(id: number): Promise<VendorLiveStream> {
  return postData<VendorLiveStream>(`/livestreams/${id}/start`, {});
}

export async function endStream(id: number): Promise<VendorLiveStream> {
  return postData<VendorLiveStream>(`/livestreams/${id}/end`, {});
}

/* ---------------- Onboarding ---------------- */

export interface VendorOnboardingState {
  status?: "IN_PROGRESS" | "COMPLETED";
  current_step?: string;
  completed_steps?: string[];
  progress_pct?: number;
  steps?: {
    id: string;
    label: string;
    complete: boolean;
    href: string;
  }[];
  storeName?: string;
  vendorType?: string;
  [key: string]: unknown;
}

export async function getVendorOnboarding(): Promise<VendorOnboardingState | null> {
  try {
    return await getData<VendorOnboardingState>("/creator/onboarding");
  } catch {
    return null;
  }
}

export async function saveOnboardingPayment(input: {
  legalBusinessName: string;
  bankName: string;
  bankCode: string;
  bankAccountIdentifier: string;
  accountHolderName: string;
  gateway: "PAYSTACK" | "FLUTTERWAVE";
  previousAccountVerificationToken?: string;
  stepUpToken?: string;
}): Promise<VendorOnboardingState> {
  return putData<VendorOnboardingState>("/creator/onboarding/payment", input);
}

/* ---------------- Kitchen (food vendors) ---------------- */

export interface KitchenOrder {
  id: number;
  order_number?: string;
  status: string;
  kitchen_status?: string;
  created_at?: string;
  items?: { name?: string; product_name?: string; quantity: number }[];
  customer?: { first_name?: string; last_name?: string } | null;
}

export async function getKitchenQueue(): Promise<KitchenOrder[]> {
  const data = await getData<KitchenOrder[] | { items?: KitchenOrder[] }>(
    "/food/kitchen",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function advanceKitchenOrder(
  orderId: number,
): Promise<KitchenOrder> {
  return putData<KitchenOrder>(`/food/kitchen/${orderId}/advance`, {});
}

/* ---------------- Menu (food vendors) ---------------- */

export interface VendorMenu {
  id: number;
  name: string;
  description?: string | null;
  categories?: { id: number; name: string; dishes?: unknown[] }[];
}

export async function getMyMenus(): Promise<VendorMenu[]> {
  const data = await getData<VendorMenu[] | { items?: VendorMenu[] }>(
    "/food/menus",
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

/* ---------------- Commissions / payouts ---------------- */

export async function getVendorCommissions(): Promise<
  Record<string, unknown>[]
> {
  try {
    const data = await getData<
      Record<string, unknown>[] | { items?: Record<string, unknown>[] }
    >("/commissions/vendor/summary");
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/** Public vendor profile for the signed-in vendor (storefront preview). */
export async function getVendorStoreProfile(
  userId: number,
): Promise<Record<string, unknown> | null> {
  try {
    return await getData<Record<string, unknown>>(
      `/food/vendors/${userId}/profile`,
    );
  } catch {
    return null;
  }
}
