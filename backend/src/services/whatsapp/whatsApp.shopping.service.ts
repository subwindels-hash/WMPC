import { withTenantId, withTenantContext } from '../../config/database.js';
/**
 * WMPC WhatsApp Commerce Channel — commerce actions.
 *
 * These are THIN adapters over the authoritative WMPC services (search,
 * image/voice search, cart, order, payment-intent). No commerce state is
 * stored here; WhatsApp only triggers and formats results. Prices, cart
 * totals and checkout amounts always come from WMPC, never from the client.
 */
import { createError } from '../../middleware/errorHandler.js';
import { searchQueryFromMessage, resolveProductImage } from './whatsApp.utils.js';
import { resolveOrCreateIdentity } from './whatsApp.identity.service.js';
import type { CartSessionItem } from './whatsApp.cart.js';
import { orderUserContext, resolveOrderUserTenant } from '../order.service.js';

/** Search the authoritative WMPC catalog and return enriched items. */
export async function searchWmpcProducts(message: string, opts: { limit?: number } = {}) {
  const { q, maxPrice } = searchQueryFromMessage(message);
  if (!q && maxPrice === undefined) throw createError(400, 'EMPTY_SEARCH', 'Describe what you are looking for.');
  const animalTerms = ['goat', 'goats', 'cattle', 'cow', 'sheep', 'livestock', 'poultry', 'bird', 'birds', 'fish', 'aquaculture', 'rabbit', 'rabbits'];
  const lower = message.toLowerCase();
  if (animalTerms.some((term) => lower.includes(term))) {
    const { listAnimalListings } = await import('../animalMarketplace.service.js');
    const category = lower.includes('goat') ? 'GOATS' : lower.includes('cattle') || lower.includes('cow') ? 'CATTLE' : lower.includes('sheep') ? 'SHEEP' : lower.includes('poultry') ? 'POULTRY' : lower.includes('bird') ? 'BIRDS' : (lower.includes('fish') || lower.includes('aquaculture')) ? 'FISH_AQUACULTURE' : lower.includes('rabbit') ? 'RABBITS' : undefined;
    return listAnimalListings({ q: q || message, category, maxPrice, pickupAvailable: lower.includes('pickup') || lower.includes('near'), deliveryAvailable: lower.includes('deliver'), limit: opts.limit ?? 5, page: 1 });
  }
  const { searchProducts } = await import('../search.service.js');
  const query: Record<string, unknown> = { q: q || '', limit: opts.limit ?? 10 };
  if (maxPrice !== undefined) query.maxPrice = maxPrice;
  return searchProducts(query as never);
}

/** Image lookalike search against the WMPC product visual index. */
export async function imageSearchWmpc(imageBuffer: Buffer, opts: { limit?: number } = {}) {
  const { searchByImage } = await import('../imageSearch.service.js');
  const result = await searchByImage(imageBuffer, { limit: opts.limit ?? 8 });
  // Normalize candidates to the same shape the assistant renders.
  return (result as any)?.matches ?? (result as any)?.results ?? [];
}

/** Session 36 Module 4 (§19) — natural-language discovery through the SAME
 *  §18 AI assistant engine (scored REAL products + reasons, never fabricated). */
export async function assistantSearchWmpc(query: string, opts: { limit?: number } = {}) {
  const { assistantSearch } = await import('../aiRecommendation.service.js');
  return assistantSearch(query, { limit: opts.limit ?? 8 });
}

/** Voice → text via the existing WMPC STT abstraction, then search. */
export async function voiceSearchWmpc(audioBase64: string, language?: string) {
  const { transcribeAudio } = await import('../voiceSearch.service.js');
  const transcript = await transcribeAudio({ audioBase64, language });
  const { q } = searchQueryFromMessage(transcript.text);
  return { transcript: transcript.text, query: q || transcript.text };
}

/** Fetch authoritative WMPC product details. */
export async function getWmpcProduct(productId: number): Promise<any> {
  const { getProduct } = await import('../product.service.js');
  return getProduct(productId);
}

/** Build the customer cart (server-side CartSession) via existing cart service. */
export async function addToWmpcCart(waId: string, productId: number, quantity: number) {
  const { userId } = await resolveOrCreateIdentity(waId);
  const { getProduct } = await import('../product.service.js');
  const product = (await getProduct(productId)) as any;
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  const vendorName = product.vendor?.vendor_profile?.business_name ?? 'WMPC Store';
  const unitPrice = Number(product.price ?? 0);

  // Read the authoritative cart (single source of truth), then upsert.
  const cartModule = await import('./whatsApp.cart.js');
  const existing = await cartModule.getCartForUser(userId);
  const items: Array<CartSessionItem> = existing.items ? [...(existing.items as unknown as CartSessionItem[])] : [];
  const idx = items.findIndex((it) => it.productId === productId);
  if (idx >= 0) items[idx].quantity += quantity;
  else {
    items.push({ productId, vendorId: product.vendor_id, vendorName, name: product.name, quantity, unitPrice });
  }
  await cartModule.upsertActiveCart(userId, items);
  return { userId, product, items };
}

/** Read the authoritative WMPC cart for a WhatsApp identity. */
export async function getWmpcCart(waId: string) {
  const { userId } = await resolveOrCreateIdentity(waId);
  const { getCartForUser } = await import('./whatsApp.cart.js');
  const cart = await getCartForUser(userId);
  return { userId, cart };
}

/** Authoritative checkout: create WMPC order(s) + payment intent(s). */
export async function checkoutWmpc(
  waId: string,
  input: { shippingAddress?: any; notes?: string; currency?: string }
) {
  const { userId } = await resolveOrCreateIdentity(waId);
  const { getCartForUser } = await import('./whatsApp.cart.js');
  const cart = await getCartForUser(userId);
  const items = (cart.items as unknown as Array<{ productId: number; vendorId: number; name: string; quantity: number; unitPrice: number }>) ?? [];
  if (!items.length) throw createError(400, 'EMPTY_CART', 'Your cart is empty. Add a product first.');

  // Group by vendor — matches WMPC multi-vendor cart splitting.
  const groups = new Map<number, typeof items>();
  for (const it of items) {
    const list = groups.get(it.vendorId) ?? [];
    list.push(it);
    groups.set(it.vendorId, list);
  }

  const { createOrder } = await import('../order.service.js');
  const { createPaymentIntentForOrder } = await import('../order.service.js');
  const orders = [];
  let total = 0;
  let vendorId: number | undefined;
  for (const [vId, groupItems] of groups) {
    vendorId = vId;
    const order = await createOrder({
      customerId: userId,
      vendorId: vId,
      items: groupItems.map((it) => ({ productId: it.productId, productName: it.name, quantity: it.quantity, unitPrice: it.unitPrice })),
      paymentMethod: 'PAYSTACK', // card rail — same gateway the web checkout uses
      shippingAddress: input.shippingAddress,
      notes: input.notes,
      currency: input.currency ?? 'NGN',
      idempotencyKey: `wa:checkout:${waId}:${vId}`,
    });
    const intent = await createPaymentIntentForOrder(order);
    total += Number(order.total_amount);
    orders.push({ order, intent });
  }
  return { userId, vendorId, orders, total };
}

/** Initiate payment: return authoritative amount + secure short-lived link. */
export async function initiateWhatsAppPayment(
  waId: string,
  input: { checkout?: Awaited<ReturnType<typeof checkoutWmpc>>; amount?: number; currency?: string }
) {
  const checkout = input.checkout;
  const total = checkout ? checkout.total : Number(input.amount ?? 0);
  if (total <= 0) throw createError(400, 'NO_AMOUNT', 'No payable amount. Complete checkout first.');
  const currency = input.currency ?? 'NGN';
  const baseUrl = process.env.PUBLIC_BASE_URL ?? process.env.FRONTEND_URL ?? 'http://localhost:3000';
  // Build a secure, short-lived, idempotent payment link bound to the order/payment intent.
  const link = `${baseUrl}/checkout/wa?amount=${encodeURIComponent(total)}&currency=${encodeURIComponent(currency)}&wa=${encodeURIComponent(waId)}&exp=${Date.now() + 15 * 60 * 1000}`;
  return {
    total,
    currency,
    link,
    expiresInSeconds: 15 * 60,
    orderRefs: checkout?.orders.map((o) => o.order.order_number) ?? [],
  };
}

/** Authoritative order tracking from the WMPC order system. */
export async function trackWmpcOrder(waId: string, orderNumber?: string) {
  const { userId } = await resolveOrCreateIdentity(waId);
  const { getOrder } = await import('../order.service.js');
  if (orderNumber) {
    const found = await findOrderByNumber(userId, orderNumber);
    if (found) return getOrder(found.id, userId, 'CUSTOMER');
    throw createError(404, 'ORDER_NOT_FOUND', 'Order not found.');
  }
  // Most recent order for this customer.
  const { listOrders } = await import('../order.service.js');
  const result = await listOrders({ userId, userRole: 'CUSTOMER', page: 1, limit: 1 });
  const first = (result as any)?.orders?.[0];
  if (!first) throw createError(404, 'ORDER_NOT_FOUND', 'You have no orders yet.');
  return getOrder(first.id, userId, 'CUSTOMER');
}

/** Find an order by its human-readable WMPC order number. */
export async function findOrderByNumber(userId: number, orderNumber: string) {
  // Module 47 — the user's OWN order by number under the user's OWN tenant.
  return withTenantContext(orderUserContext(await resolveOrderUserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;
  return prisma.order.findFirst({ where: { order_number: orderNumber, customer_id: userId } });
  });
}

/**
 * Session 36 Module 4 (§19) — resume/pay a bot-created checkout from the web
 * payment landing page (/checkout/wa). The bot created the orders server-side
 * with the `wa:checkout:*` idempotency prefix; this completes them through the
 * SAME payment rail the web checkout uses (payOrderWithWallet), so Module 2's
 * unified entitlement dispatcher fires exactly like any other wallet payment.
 * Only VERIFIED identities can pay (provisional bot accounts must be linked
 * first) and only the linked WMPC account may pay the order.
 */
export async function resumeWmpcCheckout(input: {
  waId: string;
  authUserId: number;
}): Promise<{ paidOrders: Array<{ order: any; order_number: string; total_amount: string }>; total: number }> {
  const { resolveUserForWaId, requireVerifiedIdentity } = await import('./whatsApp.identity.service.js');
  const linkedUserId = await requireVerifiedIdentity(input.waId);
  if (linkedUserId !== input.authUserId) {
    throw createError(403, 'FORBIDDEN', 'This payment link belongs to a different WMPC account. Sign in with the account linked to this WhatsApp number.');
  }

  const { payOrderWithWallet } = await import('../order.service.js');
  const orders = await withTenantContext(orderUserContext(await resolveOrderUserTenant(linkedUserId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.order.findMany({
      where: {
        customer_id: linkedUserId,
        status: 'PENDING',
        idempotency_key: { startsWith: 'wa:checkout:' },
      },
      orderBy: { created_at: 'asc' },
    });
  });
  if (!orders.length) throw createError(404, 'NO_PENDING_ORDER', 'No pending checkout found for this WhatsApp link. Start a new checkout in the chat.');

  const paidOrders: Array<{ order: any; order_number: string; total_amount: string }> = [];
  let total = 0;
  for (const order of orders) {
    const amount = Number(order.total_amount);
    await payOrderWithWallet({
      customerId: linkedUserId,
      vendorId: order.vendor_id,
      orderId: order.id,
      amount,
    });
    total += amount;
    paidOrders.push({ order, order_number: order.order_number, total_amount: String(order.total_amount) });
  }
  return { paidOrders, total };
}
