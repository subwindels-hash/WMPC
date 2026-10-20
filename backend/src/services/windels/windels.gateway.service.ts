import { createError } from '../../middleware/errorHandler.js';
import { prisma, withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { authIdentityContext } from '../auth.service.js';
import { resolveProductImage } from '../whatsapp/whatsApp.utils.js';
import { WINDELS_ERROR_CODES } from './windels.constants.js';

// ---------------------------------------------------------------------------
// Module 16 (2026-08-12) — Gateway read posture.
// The gateway is service-to-service (WINDELS machine JWT): it has no
// browser tenant header, and its reads span tenants (a user in tenant A
// querying a product/gift card in tenant B). Post-FORCE, unscoped base
// reads return zero rows. Cross-tenant/platform reads run under this
// explicit SUPER_ADMIN context; identity reads use authIdentityContext();
// user-owned rows are resolved under the user's OWN tenant (record-
// derived in windelsTenantUserGuard — module 12 doctrine).
// ---------------------------------------------------------------------------
export function gatewayPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'windels.gateway',
    requestId: undefined,
  };
}

export function gatewayScopedContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'windels.gateway.scoped',
    requestId: undefined,
  };
}

// ---------------------------------------------------------------------------
// Catalog / Search (read-only)
// ---------------------------------------------------------------------------

export async function searchCatalog(query: Record<string, any>) {
  const { searchProducts } = await import('../search.service.js');
  const result = await searchProducts({
    q: query.q,
    categoryId: query.categoryId,
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
    vendorId: query.vendorId,
    country: query.country,
    tags: query.tags,
    sort: query.sort,
    page: query.page,
    limit: Math.min(query.limit ?? 20, 50),
  } as never);
  return {
    items: result.items.map((p: any) => toProductDto(p)),
    meta: result.meta,
  };
}

export async function getProductDto(productId: number) {
  const { getProduct } = await import('../product.service.js');
  const p = (await getProduct(productId)) as any;
  if (!p) throw createError(404, WINDELS_ERROR_CODES.RESOURCE_NOT_FOUND, 'Product not found');
  return toProductDto(p);
}

/**
 * READ inventory availability (authoritative). WINDELS can NEVER modify
 * inventory through this gateway — stock changes happen only through existing
 * WMPC commerce/order workflows.
 */
export async function getInventory(productId: number) {
  const { getProduct } = await import('../product.service.js');
  const p = (await getProduct(productId)) as any;
  if (!p) throw createError(404, WINDELS_ERROR_CODES.RESOURCE_NOT_FOUND, 'Product not found');
  return {
    productId: p.id,
    status: p.status,
    stock: Number(p.stock ?? 0),
    available: Number(p.stock ?? 0) > 0 && p.status === 'ACTIVE',
    reserved: Number(p.reserved_stock ?? 0),
    updatedAt: p.updated_at ?? null,
  };
}

/** Strip internal fields; return authoritative public product data. */
function toProductDto(p: any): Record<string, unknown> {
  return {
    productId: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    images: Array.isArray(p.images) ? p.images : (p.images?.images ?? []),
    coverImage: resolveProductImage(p.images),
    price: Number(p.price),
    salePrice: p.sale_price != null ? Number(p.sale_price) : undefined,
    currency: p.currency ?? 'NGN',
    status: p.status,
    stock: p.stock ?? 0,
    available: (p.stock ?? 0) > 0,
    category: p.category?.name,
    vendor: {
      vendorId: p.vendor_id,
      name: p.vendor?.vendor_profile?.business_name ?? p.vendor?.vendor_profile?.name ?? 'WMPC Store',
      rating: p.vendor?.vendor_profile?.rating ?? null,
      verified: p.vendor?.vendor_profile?.is_verified ?? false,
    },
    attributes: p.attributes ?? undefined,
    deliveryOptions: p.delivery_options ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// Cart (ONE authoritative WMPC cart via CartSession)
// ---------------------------------------------------------------------------

export interface WindelsCartItem {
  productId: number;
  vendorId: number;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal?: number;
}

export async function getCart(userId: number) {
  const cart = await withTenantContext(gatewayScopedContext(), (dbtx) =>
    dbtx.cartSession.findFirst({ where: { user_id: userId, status: 'ACTIVE' }, orderBy: { updated_at: 'desc' } }),
  );
  const items = (cart?.items as unknown as Array<Record<string, any>>) ?? [];
  return {
    cartId: cart?.id ?? 0,
    items: items.map((it): WindelsCartItem => ({
      productId: it.productId,
      vendorId: it.vendorId,
      name: it.name,
      quantity: it.quantity,
      unitPrice: Number(it.unitPrice),
      lineTotal: Number(it.unitPrice) * Number(it.quantity),
    })),
    total: Number(cart?.total ?? 0),
  };
}

export async function addCartItem(userId: number, productId: number, quantity: number) {
  if (!quantity || quantity < 1) throw createError(400, 'INVALID_REQUEST', 'quantity must be >= 1');
  const product = await withTenantContext(gatewayScopedContext(), (dbtx) =>
    dbtx.product.findUnique({ where: { id: productId } }),
  );
  if (!product || product.status !== 'ACTIVE') throw createError(404, WINDELS_ERROR_CODES.PRODUCT_UNAVAILABLE, 'Product not found');
  if ((product.stock ?? 0) < quantity) throw createError(409, WINDELS_ERROR_CODES.OUT_OF_STOCK, 'Insufficient stock');

  const cart = await getCart(userId);
  const items = cart.items.map((it) => ({ ...it }));
  const idx = items.findIndex((it) => it.productId === productId);
  if (idx >= 0) items[idx].quantity += quantity;
  else {
    items.push({
      productId,
      vendorId: product.vendor_id,
      name: product.name,
      quantity,
      unitPrice: Number(product.price),
    });
  }
  const { upsertActiveCart } = await import('../cartRecovery.service.js');
  const total = items.reduce((s, i) => s + i.quantity * Number(i.unitPrice), 0);
  await upsertActiveCart(userId, items as never);
  return { cartId: (await getCart(userId)).cartId, items, total: Math.round(total * 100) / 100 };
}

export async function updateCartItem(userId: number, productId: number, quantity: number) {
  if (quantity < 0) throw createError(400, 'INVALID_REQUEST', 'quantity must be >= 0');
  const cart = await getCart(userId);
  const items = cart.items.map((it) => ({ ...it }));
  const idx = items.findIndex((it) => it.productId === productId);
  if (idx < 0) throw createError(400, WINDELS_ERROR_CODES.INVALID_CART, 'Item not in cart');
  if (quantity === 0) items.splice(idx, 1);
  else items[idx].quantity = quantity;
  const { upsertActiveCart } = await import('../cartRecovery.service.js');
  const total = items.reduce((s, i) => s + i.quantity * Number(i.unitPrice), 0);
  await upsertActiveCart(userId, items as never);
  return { items, total: Math.round(total * 100) / 100 };
}

export async function removeCartItem(userId: number, productId: number) {
  const cart = await getCart(userId);
  const items = cart.items.filter((it) => it.productId !== productId);
  const { upsertActiveCart } = await import('../cartRecovery.service.js');
  const total = items.reduce((s, i) => s + i.quantity * Number(i.unitPrice), 0);
  await upsertActiveCart(userId, items as never);
  return { items, total: Math.round(total * 100) / 100 };
}

export async function clearCart(userId: number) {
  const { upsertActiveCart } = await import('../cartRecovery.service.js');
  await upsertActiveCart(userId, []);
  return { items: [], total: 0 };
}

// ---------------------------------------------------------------------------
// Checkout (authoritative WMPC checkout engine)
// ---------------------------------------------------------------------------

export async function createCheckout(
  userId: number,
  input: { shippingAddress?: any; notes?: string; currency?: string; couponCode?: string; idempotencyKey?: string }
) {
  const cart = await getCart(userId);
  if (!cart.items.length) throw createError(400, WINDELS_ERROR_CODES.INVALID_CART, 'Cart is empty');
  const key = input.idempotencyKey || `windels:checkout:${userId}:${Date.now()}`;

  // Group by vendor (multi-vendor cart splitting) — same as WMPC checkout.
  const groups = new Map<number, Array<Record<string, any>>>();
  for (const it of cart.items) {
    const list = groups.get(it.vendorId) ?? [];
    list.push(it);
    groups.set(it.vendorId, list);
  }

  const { createOrder, createPaymentIntentForOrder } = await import('../order.service.js');
  const orders = [];
  let total = 0;
  for (const [vendorId, items] of groups) {
    const order = await createOrder({
      customerId: userId,
      vendorId,
      items: items.map((it) => ({ productId: it.productId, productName: it.name, quantity: it.quantity, unitPrice: it.unitPrice })),
      paymentMethod: 'PAYSTACK', // card rail — 'CARD' is not a PaymentMethod enum value (session 36 module 4)
      shippingAddress: input.shippingAddress,
      notes: input.notes,
      currency: input.currency ?? 'NGN',
      couponCode: input.couponCode,
      idempotencyKey: `${key}:${vendorId}`,
    });
    const intent = await createPaymentIntentForOrder(order);
    total += Number(order.total_amount);
    orders.push({ order: toOrderDto(order), paymentIntent: intent ? toIntentDto(intent) : null });
    await publishEventSafe('order.created', { orderId: order.id, orderNumber: order.order_number, status: order.status }, userId);
  }
  await publishEventSafe('checkout.created', { checkoutId: key, orderIds: orders.map((o) => (o.order as any).id) }, userId);

  return {
    checkoutId: key,
    cartId: cart.cartId,
    currency: input.currency ?? 'NGN',
    items: cart.items.map((it) => ({ productId: it.productId, quantity: it.quantity, unitPrice: Number(it.unitPrice) })),
    orders,
    total: Math.round(total * 100) / 100,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
}

export async function getCheckout(userId: number, orderId: number) {
  const { getOrder } = await import('../order.service.js');
  const order = await getOrder(orderId, userId, 'CUSTOMER');
  return { order: toOrderDto(order) };
}

/**
 * Refresh a checkout session: returns the authoritative WMPC snapshot (items,
 * totals, payment state) with a renewed expiry. WINDELS can display this but
 * never alters the authoritative calculation — totals come from the order.
 */
export async function refreshCheckout(userId: number, orderId: number) {
  const { getOrder } = await import('../order.service.js');
  const order = await getOrder(orderId, userId, 'CUSTOMER');
  return {
    checkoutId: `windels:checkout:${userId}:${orderId}`,
    order: toOrderDto(order),
    items: order.items.map((it: any) => ({
      productId: it.product_id,
      productName: it.product_name,
      quantity: it.quantity,
      unitPrice: Number(it.unit_price),
      totalPrice: Number(it.total_price),
    })),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    requiredActions: order.status === 'PENDING' ? ['payment'] : [],
  };
}

// ---------------------------------------------------------------------------
// Payment methods (authoritative Geo-Billing / provider accounts)
// ---------------------------------------------------------------------------

export async function getPaymentMethods(country?: string, currency?: string) {
  const { listProviderAccounts } = await import('../paymentIntentEngine.service.js');
  const accounts = await listProviderAccounts();
  const providers = (accounts ?? []).filter((a: any) => a.is_active !== false);
  const methods = providers.map((a: any) => ({
    provider: a.provider,
    countries: a.countries ?? [],
    currencies: a.currencies ?? [],
    methods: a.methods ?? [],
    feePercent: Number(a.fee_percent ?? 0),
    fixedFee: Number(a.fixed_fee ?? 0),
  }));
  // Always include WMPC gift card + wallet as payment options where applicable.
  return {
    methods,
    supportedCountries: country ? [country] : undefined,
    supportedCurrency: currency,
    // WMPC always makes these available through its checkout.
    alwaysAvailable: ['GIFT_CARD', 'WALLET'],
  };
}

// ---------------------------------------------------------------------------
// Payment initiation + status (authoritative; NEVER trusts client claims)
// ---------------------------------------------------------------------------

export async function initiatePayment(
  userId: number,
  input: { orderId: number; idempotencyKey?: string; country?: string }
) {
  const { getOrder } = await import('../order.service.js');
  const order = await getOrder(input.orderId, userId, 'CUSTOMER');
  const { createPaymentIntent } = await import('../paymentIntentEngine.service.js');
  const intentKey = `WINDELS-${input.orderId}-${order.order_number}`;
  let intent: any;
  try {
    intent = await createPaymentIntent({
      intentKey,
      ...((order as { tenant_id?: number | null }).tenant_id != null
        ? { tenantId: (order as { tenant_id?: number | null }).tenant_id! }
        : {}),
      customerId: userId,
      merchantId: order.vendor_id,
      orderId: order.id,
      productType: 'MARKETPLACE',
      amount: Number(order.total_amount),
      currency: order.currency || 'NGN',
      paymentMethod: 'card',
      customerCountry: input.country,
    });
  } catch (e: any) {
    if (e?.statusCode === 409) {
      // Idempotent replay: fetch existing.
      const { listIntents } = await import('../paymentIntentEngine.service.js');
      const intents = await listIntents();
      const existing = (intents as any[]).find((i) => i.intent_key === intentKey);
      intent = existing;
    } else throw e;
  }
  const baseUrl = process.env.PUBLIC_BASE_URL ?? process.env.FRONTEND_URL ?? 'http://localhost:3000';
  const link = `${baseUrl}/checkout/secure?intent=${intent?.intent_key ?? intentKey}`;
  await publishEventSafe('payment.created', { orderId: order.id, intentKey, amount: Number(order.total_amount), currency: order.currency || 'NGN' }, userId);
  return {
    paymentIntent: intent ? toIntentDto(intent) : { intent_key: intentKey },
    amount: Number(order.total_amount),
    currency: order.currency || 'NGN',
    paymentLink: link,
    expiresInSeconds: 30 * 60,
  };
}

/**
 * Payment status is READ from authoritative WMPC state. There is intentionally
 * NO endpoint that accepts "I paid" / a screenshot / a client confirmation —
 * payment becomes successful only via the provider webhook → verification →
 * ledger → order pipeline. A fake success is rejected.
 */
export async function getPaymentStatus(userId: number, input: { orderId?: number; intentKey?: string }) {
  const { listIntents } = await import('../paymentIntentEngine.service.js');
  let intent: any;
  if (input.intentKey) {
    const intents = await listIntents();
    intent = (intents as any[]).find((i) => i.intent_key === input.intentKey);
  } else if (input.orderId) {
    const intents = await listIntents();
    intent = (intents as any[]).find((i) => i.order_id === input.orderId);
  }
  if (!intent) throw createError(404, WINDELS_ERROR_CODES.PAYMENT_NOT_VERIFIED, 'Payment intent not found');

  // Bind all caller-supplied selectors to the same intent. Without this check,
  // a caller could combine another user's intent key with an order they own.
  if (input.orderId !== undefined && intent.order_id !== input.orderId) {
    throw createError(403, 'FORBIDDEN', 'Not your payment');
  }
  // Intent keys identify records; they are not authorization credentials. Check
  // the persisted customer association even for standalone intents with no
  // linked order, and also reject inconsistent customer/order associations.
  if (intent.customer_id != null && intent.customer_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'Not your payment');
  }

  const order = intent.order_id
    ? await withTenantContext(gatewayScopedContext(), (dbtx) =>
        dbtx.order.findUnique({ where: { id: intent.order_id }, select: { id: true, customer_id: true, status: true, paid_at: true } }),
      )
    : null;

  if (order && order.customer_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your payment');
  if (!order && intent.customer_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your payment');

  const intentStatus = intent.status ?? 'CREATED';
  const verified = intentStatus === 'SUCCEEDED' || order?.status === 'PAID';
  return {
    intentKey: intent.intent_key,
    status: intentStatus,
    verified,
    paidAt: order?.paid_at ?? null,
    orderStatus: order?.status ?? null,
  };
}

// ---------------------------------------------------------------------------
// Gift cards (authoritative WMPC gift-card ledger)
// ---------------------------------------------------------------------------

export async function validateGiftCard(code: string) {
  // Module 16 — gift-card codes are platform-issued and redeemed across
  // tenants: cross-tenant read under the platform context.
  return withTenantContext(gatewayPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findFirst({ where: { code } });
    if (!card || card.status !== 'ACTIVE') throw createError(400, WINDELS_ERROR_CODES.GIFT_CARD_INVALID, 'Invalid or inactive gift card');
    const redemptions = (await prisma.giftCardRedemption.findMany({ where: { card_id: card.id } })).map((r) => ({ amount: Number(r.amount), status: r.status }));
    const balance = (card.amount as any) ? Number(card.amount) : 0;
    const redeemed = redemptions.filter((r) => r.status === 'COMPLETED').reduce((s, r) => s + r.amount, 0);
    return {
      valid: true,
      giftCardId: card.id,
      currency: (card as any).currency ?? 'NGN',
      balance: Math.round((balance - redeemed) * 100) / 100,
      expiresAt: card.expires_at,
    };
  });
}

export async function applyGiftCard(userId: number, code: string, orderId: number, amount: number) {
  const { redeemCard } = await import('../giftCardPlatform.service.js');
  const card = await withTenantContext(gatewayScopedContext(), (dbtx) =>
    dbtx.giftCard.findFirst({ where: { code } }),
  );
  if (!card) throw createError(400, WINDELS_ERROR_CODES.GIFT_CARD_INVALID, 'Invalid gift card');
  const { getOrder } = await import('../order.service.js');
  const order = await getOrder(orderId, userId, 'CUSTOMER');
  try {
    const redemption = await redeemCard(card.id, order.id, userId, amount);
    await publishEvent('giftcard.applied', { orderId: order.id, giftCardId: card.id, amount }, userId);
    return { applied: true, redemptionId: redemption.id, amount };
  } catch (e: any) {
    if (e?.code === 'NO_BALANCE' || e?.code === 'INSUFFICIENT_BALANCE') throw createError(400, WINDELS_ERROR_CODES.GIFT_CARD_INSUFFICIENT_BALANCE, e.message);
    throw e;
  }
}

export async function getGiftCardTransactionStatus(code: string, userId: number) {
  // Module 16 — cross-tenant gift-card lookup (platform context), with the
  // same assigned-card ownership rule as redeemCard. Unassigned bearer cards
  // retain code-based access; an assigned card's code alone is not authority.
  return withTenantContext(gatewayPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findFirst({ where: { code }, select: { id: true, owner_id: true } });
    if (!card) throw createError(400, WINDELS_ERROR_CODES.GIFT_CARD_INVALID, 'Invalid gift card');
    if (card.owner_id != null && card.owner_id !== userId) {
      throw createError(403, 'FORBIDDEN', 'This gift card belongs to another account');
    }
    const redemptions = await prisma.giftCardRedemption.findMany({ where: { card_id: card.id }, orderBy: { created_at: 'desc' }, take: 10 });
    return { giftCardId: card.id, redemptions: redemptions.map((r) => ({ id: r.id, amount: Number(r.amount), status: r.status })) };
  });
}

// ---------------------------------------------------------------------------
// Orders (authoritative)
// ---------------------------------------------------------------------------

export async function listCustomerOrders(userId: number, opts: { page?: number; limit?: number; status?: string }) {
  const { listOrders } = await import('../order.service.js');
  const result = await listOrders({ userId, userRole: 'CUSTOMER', page: opts.page ?? 1, limit: opts.limit ?? 20, status: opts.status });
  return {
    orders: result.orders.map((o: any) => toOrderDto(o)),
    pagination: result.pagination,
  };
}

export async function getCustomerOrder(userId: number, orderId: number) {
  const { getOrder } = await import('../order.service.js');
  return toOrderDto(await getOrder(orderId, userId, 'CUSTOMER'));
}

export async function getOrderItems(userId: number, orderId: number) {
  const { getOrder } = await import('../order.service.js');
  const order = await getOrder(orderId, userId, 'CUSTOMER');
  return order.items.map((it: any) => ({
    productId: it.product_id,
    productName: it.product_name,
    quantity: it.quantity,
    unitPrice: Number(it.unit_price),
    totalPrice: Number(it.total_price),
  }));
}

export async function getOrderStatus(userId: number, orderId: number) {
  const { getOrder } = await import('../order.service.js');
  const order = await getOrder(orderId, userId, 'CUSTOMER');
  return { orderId: order.id, status: order.status, orderNumber: order.order_number };
}

// ---------------------------------------------------------------------------
// Tracking (authoritative fulfillment)
// ---------------------------------------------------------------------------

export async function getTracking(userId: number, orderId: number) {
  const { getOrder } = await import('../order.service.js');
  const order = await getOrder(orderId, userId, 'CUSTOMER');
  const shipment = await withTenantContext(gatewayScopedContext(), (dbtx) =>
    dbtx.shipment.findFirst({ where: { order_id: orderId } }),
  );
  return {
    orderId: order.id,
    status: order.status,
    trackingNumber: (shipment as any)?.tracking_number ?? null,
    carrier: (shipment as any)?.carrier ?? null,
    estimatedDelivery: (shipment as any)?.estimated_delivery ?? null,
    events: order.status_history?.slice(0, 20) ?? [],
  };
}

// ---------------------------------------------------------------------------
// Refund requests (WMPC-controlled execution)
// ---------------------------------------------------------------------------

export async function requestRefund(userId: number, orderId: number, reason: string) {
  const { requestRefund } = await import('../refund.service.js');
  const refund = await requestRefund(userId, orderId, reason);
  await publishEvent('refund.completed', { orderId, refundId: refund.id }, userId).catch(() => null);
  return { refundId: refund.id, status: refund.status };
}

export async function getRefundStatus(userId: number, orderId: number) {
  const { listRefunds } = await import('../refund.service.js');
  const refunds = await listRefunds({ userId });
  return { refunds: refunds.filter((r: any) => r.order_id === orderId).map((r: any) => ({ refundId: r.id, status: r.status })) };
}

// ---------------------------------------------------------------------------
// Order cancellation (request only — WMPC controls the state transition)
// ---------------------------------------------------------------------------

export async function cancelOrderRequest(userId: number, orderId: number, reason: string) {
  const { getOrder } = await import('../order.service.js');
  const order = await getOrder(orderId, userId, 'CUSTOMER');
  // Authoritative WMPC state machine validates the transition (PENDING/PAID → CANCELLED).
  const { updateOrderStatus } = await import('../order.service.js');
  const updated = await updateOrderStatus(orderId, 'CANCELLED', userId, reason?.trim() || 'Cancellation requested via WINDELS');
  await publishEventSafe('order.cancelled', { orderId, orderNumber: order.order_number, reason }, userId);
  return { orderId, status: (updated as any)?.status ?? 'CANCELLED', requested: true };
}

// ---------------------------------------------------------------------------
// Gateway idempotency (request-level replay protection)
// ---------------------------------------------------------------------------
// State-changing integration endpoints accept an Idempotency-Key header. The
// same key retried within the TTL returns the cached result WITHOUT repeating
// the side effect. Underlying services add DB-level guards too: orders carry a
// unique idempotency_key, payment intents replay on 409, refund requests
// dedupe on an existing PENDING/APPROVED refund, gift-card redemptions are
// ledgered — so protection survives a gateway restart.

interface IdempotencyEntry {
  result: unknown;
  expiresAt: number;
}

const idempotencyCache = new Map<string, IdempotencyEntry>();
const IDEMPOTENCY_TTL_MS = 30 * 60 * 1000; // 30 minutes, matches checkout expiry

function cachePrune(): void {
  const now = Date.now();
  for (const [key, entry] of idempotencyCache) {
    if (entry.expiresAt <= now) idempotencyCache.delete(key);
  }
}

export async function runIdempotent<T>(
  key: string | undefined,
  producer: () => Promise<T>
): Promise<{ result: T; replayed: boolean }> {
  if (!key) return { result: await producer(), replayed: false };
  cachePrune();
  const cached = idempotencyCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { result: cached.result as T, replayed: true };
  }
  const result = await producer();
  idempotencyCache.set(key, { result, expiresAt: Date.now() + IDEMPOTENCY_TTL_MS });
  return { result, replayed: false };
}

// ---------------------------------------------------------------------------
// Gateway audit (spec §34: actor, service, user, action, resource, request id)
// ---------------------------------------------------------------------------

export interface GatewayAuditInput {
  serviceName: string;
  clientId: string;
  userId?: number;
  action: string;
  entityType: string;
  entityId?: string | number;
  requestId?: string;
  correlationId?: string;
  result?: 'success' | 'failure';
  metadata?: Record<string, unknown>;
}

export async function auditGatewayOperation(input: GatewayAuditInput): Promise<void> {
  // Best-effort: audit failure must never break the commerce flow. Never log secrets.
  try {
    await withTenantContext(getServiceContext('windels.gateway'), async (dbtx) => {
      await dbtx.auditLog.create({
        data: withTenantId({
          user_id: input.userId,
          role: 'SERVICE',
          action_type: input.action,
          entity_type: input.entityType,
          // entity_id is numeric in the audit schema; string refs go to metadata.
          entity_id: typeof input.entityId === 'number' ? input.entityId : undefined,
          metadata: {
            service: input.serviceName,
            clientId: input.clientId,
            requestId: input.requestId,
            correlationId: input.correlationId,
            result: input.result ?? 'success',
            ...(typeof input.entityId === 'string' ? { entityRef: input.entityId } : {}),
            ...(input.metadata ?? {}),
          },
        }),
      });
    });
  } catch {
    /* audit is best-effort */
  }
}

// ---------------------------------------------------------------------------
// Event publication (best-effort inside flows; reliable delivery is the
// queue/audit table's job — see windels.events.service.ts)
// ---------------------------------------------------------------------------

async function publishEventSafe(eventType: string, payload: Record<string, unknown>, userId?: number): Promise<void> {
  await publishEvent(eventType, payload, userId).catch(() => null);
}

// ---------------------------------------------------------------------------
// Customer context (minimal, authorized — no PII beyond identity, no credentials)
// ---------------------------------------------------------------------------

export async function getCustomerContext(userId: number) {
  // Module 16 — identity read (module 12 doctrine).
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, first_name: true, last_name: true },
    }),
  );
  if (!user) throw createError(404, WINDELS_ERROR_CODES.RESOURCE_NOT_FOUND, 'User not found');
  const cart = await getCart(userId);
  const { listOrders } = await import('../order.service.js');
  const recent = await listOrders({ userId, userRole: 'CUSTOMER', page: 1, limit: 5 });
  return {
    customerId: user.id,
    email: user.email,
    name: `${user.first_name} ${user.last_name}`.trim(),
    cart: { itemCount: cart.items.length, total: cart.total },
    recentOrders: recent.orders.map((o: any) => ({ id: o.id, orderNumber: o.order_number, status: o.status, total: Number(o.total_amount) })),
  };
}

// ---------------------------------------------------------------------------
// DTO mappers
// ---------------------------------------------------------------------------

function toOrderDto(o: any): Record<string, unknown> {
  return {
    id: o.id,
    orderNumber: o.order_number,
    status: o.status,
    subtotal: Number(o.subtotal),
    total: Number(o.total_amount),
    shippingFee: Number(o.shipping_fee ?? 0),
    tax: Number(o.tax_amount ?? 0),
    discount: Number(o.discount_amount ?? 0),
    currency: o.currency ?? 'NGN',
    paymentStatus: o.status === 'PAID' ? 'PAID' : null,
    createdAt: o.created_at,
  };
}

function toIntentDto(i: any): Record<string, unknown> {
  return {
    intentKey: i.intent_key,
    status: i.status,
    amount: Number(i.amount),
    currency: i.currency,
    selectedProvider: i.selected_provider,
    orderId: i.order_id,
  };
}

// Lazy import to avoid circular deps.
let publishEventRef:
  | ((eventType: string, payload: Record<string, unknown>, userId?: number) => Promise<{ eventId: string; deliveryId: number; enqueued: boolean }>)
  | null = null;
async function publishEvent(eventType: string, payload: Record<string, unknown>, userId?: number): Promise<void> {
  if (!publishEventRef) {
    const mod = await import('./windels.events.service.js');
    publishEventRef = mod.publishWindelsEvent;
  }
  await (publishEventRef as (eventType: string, payload: Record<string, unknown>, userId?: number) => Promise<unknown>)(eventType, payload, userId);
}
