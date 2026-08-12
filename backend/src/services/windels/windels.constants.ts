/**
 * WMPC WINDELS AI OS Integration Gateway — constants.
 *
 * WINDELS is the intelligence/orchestration layer; WMPC is the commerce and
 * financial execution layer. WINDELS only gets a scoped, audited machine
 * identity — it never has direct DB access and never mutates authoritative
 * financial state.
 */

export const WINDELS_SERVICE_NAME = 'WINDELS_AI_OS';
export const WINDELS_SERVICE_TYPE = 'FIRST_PARTY_SERVICE';
export const WINDELS_SERVICE_STATUS = 'ACTIVE';

/** Key under which the WINDELS service profile (non-secret) is stored. */
export const WINDELS_PLATFORM_SETTING_KEY = 'windels.integration';
/** Secret key for the WINDELS machine credential (encrypted via SecretEntry). */
export const WINDELS_CLIENT_SECRET_KEY = 'windels.client_secret';

/**
 * Capabilities WINDELS may be granted. Financial mutators and admin are NEVER
 * grantable through this integration (see PROTECTED_CAPABILITIES).
 */
export const WINDELS_CAPABILITIES = [
  'catalog:read',
  'search:read',
  'cart:read',
  'cart:write',
  'checkout:create',
  'checkout:read',
  'payment_methods:read',
  'payment_status:read',
  'giftcard:validate',
  'giftcard:apply',
  'orders:read',
  'tracking:read',
  'customer_context:read',
  'refund:request',
  'orders:cancel_request',
  'events:receive',
] as const;
export type WindelsCapability = (typeof WINDELS_CAPABILITIES)[number];

/** Operations WINDELS must NEVER be granted — protected WMPC operations. */
export const WINDELS_PROTECTED_CAPABILITIES = [
  'ledger:write',
  'wallet:write',
  'settlement:write',
  'payment_verification:override',
  'admin:*',
  'inventory:write',
  'orders:create_paid',
  'refund:execute',
] as const;

/** Default capabilities granted to the WINDELS service on registration. */
export const WINDELS_DEFAULT_CAPABILITIES: readonly WindelsCapability[] = [
  'catalog:read',
  'search:read',
  'cart:read',
  'cart:write',
  'checkout:create',
  'checkout:read',
  'payment_methods:read',
  'payment_status:read',
  'giftcard:validate',
  'giftcard:apply',
  'orders:read',
  'tracking:read',
  'customer_context:read',
  'refund:request',
  'orders:cancel_request',
  'events:receive',
];

/** Commerce events WINDELS may subscribe to (published from authoritative WMPC state). */
export const WINDELS_EVENT_TYPES = [
  'payment.created',
  'payment.pending',
  'payment.completed',
  'payment.failed',
  'payment.refunded',
  'checkout.created',
  'checkout.completed',
  'order.created',
  'order.updated',
  'order.shipped',
  'order.delivered',
  'order.cancelled',
  'giftcard.applied',
  'refund.completed',
  'inventory.updated',
  'shipment.updated',
  'settlement.updated',
] as const;
export type WindelsEventType = (typeof WINDELS_EVENT_TYPES)[number];

/** Standardized WINDELS integration error codes. */
export const WINDELS_ERROR_CODES = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  PRODUCT_UNAVAILABLE: 'PRODUCT_UNAVAILABLE',
  OUT_OF_STOCK: 'OUT_OF_STOCK',
  INVALID_CART: 'INVALID_CART',
  CHECKOUT_EXPIRED: 'CHECKOUT_EXPIRED',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  PAYMENT_NOT_VERIFIED: 'PAYMENT_NOT_VERIFIED',
  ORDER_NOT_FOUND: 'ORDER_NOT_FOUND',
  GIFT_CARD_INVALID: 'GIFT_CARD_INVALID',
  GIFT_CARD_INSUFFICIENT_BALANCE: 'GIFT_CARD_INSUFFICIENT_BALANCE',
  RATE_LIMITED: 'RATE_LIMITED',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  WMPC_INTERNAL_ERROR: 'WMPC_INTERNAL_ERROR',
  INVALID_REQUEST: 'INVALID_REQUEST',
} as const;
export type WindelsErrorCode = (typeof WINDELS_ERROR_CODES)[keyof typeof WINDELS_ERROR_CODES];

/** Delivery status for WINDELS outbound events (audit via WebhookInboundEvent). */
export const WINDELS_EVENT_PROVIDER = 'windels';

/** Header names for correlation across WMPC and WINDELS. */
export const WINDELS_HEADERS = {
  requestId: 'x-windels-request-id',
  correlationId: 'x-windels-correlation-id',
  tenantId: 'x-tenant-id',
  userId: 'x-windels-user-id',
} as const;
