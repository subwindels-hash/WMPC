/**
 * Orders, checkout, payments, shipments and returns.
 *
 * The server is the authority on price, stock, coupons, escrow and wallet
 * debits. The app sends cart content + identifiers, mirrors the web checkout
 * (one order per vendor group) and reuses per-order keys. Complete attempt
 * recovery and duplicate-payment prevention are not yet guaranteed.
 */
import api, { getData, postData } from "../api/client";
import {
  clearCheckoutKeyStorage,
  loadCheckoutKey,
  saveCheckoutKey,
} from "../api/storage";
import type { CartItem, Order, SelectedOptions, Shipment } from "../types";

export type PaymentMethod = "WALLET" | "PAYSTACK" | "FLUTTERWAVE" | "GIFT_CARD";

export interface ShippingAddress {
  fullName: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
}

export interface OrderListResult {
  orders: Order[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function listOrders(
  page = 1,
  limit = 20,
  status?: string,
): Promise<OrderListResult> {
  const res = await api.get("/orders", {
    params: { page, limit, ...(status ? { status } : {}) },
  });
  const data = res.data?.data;
  const orders = Array.isArray(data) ? (data as Order[]) : (data?.items ?? []);
  return {
    orders,
    pagination: res.data?.meta?.pagination ?? {
      page,
      limit,
      total: orders.length,
      totalPages: 1,
    },
  };
}

export async function getOrder(id: number): Promise<Order> {
  return getData<Order>(`/orders/${id}`);
}

export async function getShipmentForOrder(
  orderId: number,
): Promise<Shipment | null> {
  try {
    return await getData<Shipment>(`/shipments/order/${orderId}`);
  } catch {
    return null;
  }
}

/** Public tracking lookup by tracking number (no sign-in required). */
export async function trackShipment(
  trackingNumber: string,
): Promise<Shipment | null> {
  try {
    return await getData<Shipment>(
      `/shipments/track/${encodeURIComponent(trackingNumber)}`,
    );
  } catch {
    return null;
  }
}

/* ---------------- Coupons / gift cards ---------------- */

export async function validateCoupon(
  code: string,
  subtotal: number,
): Promise<{
  ok: boolean;
  discountAmount: number;
  reason?: string;
}> {
  try {
    const res = await api.post("/coupons/validate", {
      code: code.trim(),
      subtotal,
    });
    const data = res.data?.data ?? {};
    return {
      ok: Boolean(data.ok),
      discountAmount: Number(data.discountAmount ?? 0),
      reason: data.reason,
    };
  } catch (error) {
    const message = (
      error as { response?: { data?: { error?: { message?: string } } } }
    )?.response?.data?.error?.message;
    return {
      ok: false,
      discountAmount: 0,
      reason: message ?? "Coupon not valid",
    };
  }
}

/* ---------------- Checkout idempotency (mirrors web lib/checkout.ts) ---------------- */

export interface CheckoutGroup {
  vendorId: number;
  vendorName: string;
  items: CartItem[];
  subtotal: number;
}

export function groupCartByVendor(items: CartItem[]): CheckoutGroup[] {
  const map = new Map<number, CheckoutGroup>();
  for (const item of items) {
    const group =
      map.get(item.vendorId) ??
      ({
        vendorId: item.vendorId,
        vendorName: item.vendorName,
        items: [],
        subtotal: 0,
      } as CheckoutGroup);
    group.items.push(item);
    group.subtotal += item.price * item.quantity;
    map.set(item.vendorId, group);
  }
  return Array.from(map.values());
}

export function checkoutSignature(
  groups: {
    vendorId: number;
    items: { productId: number; quantity: number; options?: SelectedOptions }[];
  }[],
  couponCode: string,
  paymentMethod: string,
): string {
  const groupSig = groups
    .map((group) => {
      const items = group.items
        .map(
          (item) =>
            `${item.productId}${item.options?.variationId != null ? `#v${item.options.variationId}` : ""}${
              item.options
                ? `[${[item.options.color, item.options.size, item.options.weight].join("|")}]`
                : ""
            }x${item.quantity}`,
        )
        .sort()
        .join("+");
      return `${group.vendorId}[${items}]`;
    })
    .sort()
    .join("|");
  return `${paymentMethod}::${couponCode.trim().toUpperCase()}::${groupSig}`;
}

export function groupOrderKey(checkoutKey: string, vendorId: number): string {
  return `${checkoutKey}-v${vendorId}`;
}

function newCheckoutKey(): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `CO-${rand}`;
}

/** Retain an existing attempt; never silently replace it for a changed cart. */
export async function resolveCheckoutKey(signature: string): Promise<string> {
  const stored = await loadCheckoutKey();
  if (stored) {
    if (stored.signature === signature) return stored.key;
    throw new Error("This checkout differs from a pending attempt. Review your order history before retrying or contact support.");
  }
  const key = newCheckoutKey();
  await saveCheckoutKey({ signature, key });
  return key;
}

export async function clearCheckoutKey(): Promise<void> {
  await clearCheckoutKeyStorage();
}

export interface PlaceOrderResult {
  orderNumber: string;
  orderId?: number;
  orders: Order[];
}

/**
 * Places one order per vendor group, exactly like the web checkout.
 * Coupons apply to the first group only (server re-validates everything).
 */
export async function placeOrders(input: {
  groups: CheckoutGroup[];
  paymentMethod: PaymentMethod;
  shipping: ShippingAddress;
  couponCode?: string;
  giftCardCode?: string;
  notes?: string;
  onProgress?: (completed: number, total: number) => void;
}): Promise<PlaceOrderResult> {
  const {
    groups,
    paymentMethod,
    shipping,
    couponCode,
    giftCardCode,
    notes,
    onProgress,
  } = input;
  if (groups.length === 0) throw new Error("Your cart is empty.");
  const coupon = couponCode?.trim() ?? "";
  const signature = checkoutSignature(groups, coupon, paymentMethod);
  const key = await resolveCheckoutKey(signature);
  const created: Order[] = [];

  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index];
    const res = await api.post("/orders", {
      vendorId: group.vendorId,
      items: group.items.map((item) => ({
        productId: item.productId,
        productName: item.name,
        quantity: item.quantity,
        unitPrice: item.price,
        ...(item.options ? { options: item.options } : {}),
      })),
      paymentMethod,
      shippingAddress: shipping,
      giftCardCode: giftCardCode?.trim() || undefined,
      customerLocation: `${shipping.city}, ${shipping.country}`,
      notes: [
        shipping.fullName ? `Customer: ${shipping.fullName}` : "",
        notes?.trim() ?? "",
        coupon ? `coupon=${coupon}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
      couponCode: coupon && index === 0 ? coupon : undefined,
      idempotencyKey: groupOrderKey(key, group.vendorId),
    });
    const order = res.data?.data as Order | undefined;
    if (!order || !Number.isSafeInteger(order.id) || order.id < 1) {
      throw new Error("The order response was incomplete. Review your order history before retrying or contact support.");
    }
    created.push(order);
    onProgress?.(index + 1, groups.length);
  }

  await clearCheckoutKey();
  return {
    orderNumber: created[0]?.order_number ?? "",
    orderId: created[0]?.id,
    orders: created,
  };
}

/* ---------------- Returns ---------------- */

export interface ReturnRequest {
  id: number;
  order_id: number;
  status: string;
  reason?: string;
  created_at: string;
  items?: { product_id: number; quantity: number; reason?: string }[];
}

export async function createReturnRequest(input: {
  orderId: number;
  reason: string;
  items: {
    productId: number;
    quantity: number;
    orderItemId?: number;
    reason?: string;
  }[];
  type?: string;
}): Promise<ReturnRequest> {
  return postData<ReturnRequest>("/returns", input);
}

export async function listReturns(): Promise<ReturnRequest[]> {
  try {
    const data = await getData<ReturnRequest[] | { items?: ReturnRequest[] }>(
      "/returns",
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/** Payment gateway initialization for non-wallet checkout (secure redirect). */
export async function initializeOrderPayment(
  orderId: number,
  gateway: string,
): Promise<{
  authorizationUrl?: string;
  reference?: string;
}> {
  return postData("/payments/initialize", {
    gateway,
    orderId,
    currency: "NGN",
  });
}

/* ---------------- Refunds (customer-initiated) ---------------- */

export interface RefundRow {
  id: number;
  order_id: number;
  amount?: string | number;
  reason?: string;
  status: string;
  created_at: string;
}

export async function requestRefund(
  orderId: number,
  reason: string,
): Promise<RefundRow> {
  return postData<RefundRow>("/refunds", { orderId, reason });
}

export async function listMyRefunds(): Promise<RefundRow[]> {
  try {
    const data = await getData<RefundRow[] | { items?: RefundRow[] }>(
      "/refunds",
    );
    return Array.isArray(data) ? data : (data?.items ?? []);
  } catch {
    return [];
  }
}

/* ---------------- Post-purchase self-service ---------------- */

export async function cancelOrder(
  orderId: number,
  reason?: string,
): Promise<Order> {
  return postData<Order>(`/orders/${orderId}/cancel`, {
    ...(reason ? { reason } : {}),
  });
}

export async function confirmOrderDelivery(
  orderId: number,
  note?: string,
): Promise<Order> {
  return postData<Order>(`/orders/${orderId}/confirm-delivery`, {
    ...(note ? { note } : {}),
  });
}

export interface ReorderResult {
  orderId: number;
  currency: string;
  items: {
    productId: number;
    vendorId: number;
    vendorName: string;
    name: string;
    slug?: string;
    price: number;
    image?: string | null;
    quantity: number;
    maxStock?: number;
    selectedOptions?: SelectedOptions | null;
  }[];
  unavailableItems: { productId: number; name: string; reason: string }[];
}

export async function reorderOrder(orderId: number): Promise<ReorderResult> {
  return postData<ReorderResult>(`/orders/${orderId}/reorder`, {});
}

