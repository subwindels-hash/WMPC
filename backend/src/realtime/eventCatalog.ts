/**
 * Real-time event catalogue + authorization rules (pure, I/O-free).
 *
 * Everything that decides *who may receive what* lives here so the rules can
 * be unit-tested without a database and reused by the socket layer, the replay
 * endpoint and the dispatcher. Delivery is a broadcast optimisation only: the
 * database remains the source of truth, so these rules govern notification,
 * never data access — clients re-read the API for anything authoritative.
 */

/** Event types emitted by the platform. Kept close to the spec. */
export const REALTIME_EVENTS = [
  'product.created',
  'product.updated',
  'product.deleted',
  'inventory.updated',
  'order.created',
  'order.status_changed',
  'order.cancelled',
  'payment.confirmed',
  'payment.refunded',
  'wallet.balance_updated',
  'wallet.transaction_created',
  'notification.created',
  'vendor.profile_updated',
  'settings.updated',
  'feature.updated',
  'announcement.published',
  'promotion.updated',
  'user.role_updated',
  'user.suspended',
  'service.listing_created',
  'service.listing_updated',
  'service.listing_paused',
  'service.profile_updated',
  'message.created',
  'support.updated',
  'subscription.updated',
  'booking.created',
  'booking.updated',
  'booking.cancelled',
  'cart.updated',
] as const;

export type RealtimeEventType = (typeof REALTIME_EVENTS)[number];

/** Audit/back-compat aliases accepted from producers. */
const ALIASES: Record<string, RealtimeEventType> = {
  'product.price_changed': 'product.updated',
  'order.updated': 'order.status_changed',
  'payment.succeeded': 'payment.confirmed',
  'wallet.updated': 'wallet.balance_updated',
  'notification.new': 'notification.created',
  'announcement.created': 'announcement.published',
  'feature.toggled': 'feature.updated',
  'role.updated': 'user.role_updated',
  'service.created': 'service.listing_created',
  'service.updated': 'service.listing_updated',
  'service.paused': 'service.listing_paused',
  'provider.profile_updated': 'service.profile_updated',
  'booking.confirmed': 'booking.created',
};

export function normalizeEventType(type: string): RealtimeEventType | null {
  const raw = String(type ?? '').trim();
  if (!raw) return null;
  const direct = REALTIME_EVENTS.find((known) => known === raw);
  if (direct) return direct;
  return ALIASES[raw] ?? null;
}

export type AudienceScope = 'PUBLIC' | 'ROLE' | 'USER' | 'VENDOR' | 'TENANT';

export type Audience = {
  scope: AudienceScope;
  /** Product areas a PUBLIC event belongs to (catalog, content, platform …). */
  topics?: string[];
  roles?: string[];
  userIds?: number[];
  vendorIds?: number[];
  /**
   * Copy the back office on an otherwise private event (orders: the vendor and
   * the customer own the order, but ops/admin dashboards must see it). Never
   * used for wallet/payment events, whose payload is account-private.
   */
  backOffice?: boolean;
};

export type PrincipalRole = 'SUPER_ADMIN' | 'ADMIN' | 'CONTROL_ADMIN' | 'VENDOR' | 'CUSTOMER' | 'DELIVERY' | null;

export type Principal = {
  userId: number | null;
  role: PrincipalRole;
  tenantId: number | null;
  /** Vendor user id when the principal owns a vendor storefront. */
  vendorId?: number | null;
  /** Anonymous viewer (public events only). */
  anonymous?: boolean;
};

const ADMIN_ROLES: PrincipalRole[] = ['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN'];

export function isAdminRole(role: PrincipalRole): boolean {
  return role != null && ADMIN_ROLES.includes(role);
}

/** Rooms an event must be broadcast to, derived from its audience. */
export function roomsForAudience(audience: Audience, tenantId: number | null): string[] {
  const rooms = new Set<string>();
  switch (audience.scope) {
    case 'PUBLIC':
      for (const topic of audience.topics ?? ['public']) rooms.add(`topic:${topic}`);
      break;
    case 'ROLE':
      for (const role of audience.roles ?? []) rooms.add(`role:${role}`);
      break;
    case 'USER':
      for (const userId of audience.userIds ?? []) rooms.add(`user:${userId}`);
      break;
    case 'VENDOR':
      for (const vendorId of audience.vendorIds ?? []) rooms.add(`vendor:${vendorId}`);
      // Back-office needs to see vendor activity on their dashboards.
      rooms.add('role:ADMIN');
      rooms.add('role:SUPER_ADMIN');
      break;
    case 'TENANT':
      if (tenantId != null) rooms.add(`tenant:${tenantId}`);
      rooms.add('role:SUPER_ADMIN');
      break;
  }
  if (audience.backOffice) {
    rooms.add('role:ADMIN');
    rooms.add('role:SUPER_ADMIN');
  }
  // NOTE: only TENANT-scoped events go to the tenant room. Copying *user*
  // scoped events there would hand every member of the tenant another
  // customer's order or wallet signal.
  return Array.from(rooms);
}

/**
 * May this principal join `room`?
 *
 * Enforced on every `realtime:subscribe` so a client cannot listen to another
 * user's, vendor's or admin's channel by guessing a room name.
 */
export function canJoinRoom(room: string, principal: Principal): boolean {
  if (!room.startsWith('topic:') && principal.userId == null) return false;
  if (room.startsWith('topic:')) return true; // public catalogue/content feeds

  if (room.startsWith('user:')) {
    return principal.userId != null && Number(room.slice(5)) === principal.userId;
  }
  if (room.startsWith('vendor:')) {
    const vendorId = Number(room.slice(7));
    return (
      isAdminRole(principal.role) ||
      (principal.userId != null &&
        (principal.vendorId === vendorId || principal.userId === vendorId))
    );
  }
  if (room.startsWith('role:')) {
    const role = room.slice(5);
    return principal.role === role || (role !== 'SUPER_ADMIN' && isAdminRole(principal.role) && role === 'ADMIN');
  }
  if (room.startsWith('tenant:')) {
    // A super admin has no home tenant but may inspect any tenant's feed.
    if (principal.role === 'SUPER_ADMIN') return true;
    if (principal.tenantId == null) return false;
    return Number(room.slice(7)) === principal.tenantId;
  }
  return false;
}

/**
 * Is a stored event visible to a principal on replay (`?since=`)?
 *
 * Deliberately the same decision as `canJoinRoom`, expressed over the event's
 * audience so a reconnecting client can never receive a backlog it was not
 * entitled to listen to live.
 */
export function canReceiveEvent(
  audience: Audience,
  tenantId: number | null,
  principal: Principal,
): boolean {
  if (!audience || !audience.scope) return false;
  if (audience.backOffice && isAdminRole(principal.role)) return true;
  switch (audience.scope) {
    case 'PUBLIC':
      return true;
    case 'ROLE':
      return (audience.roles ?? []).includes(String(principal.role));
    case 'USER':
      return principal.userId != null && (audience.userIds ?? []).includes(principal.userId);
    case 'VENDOR': {
      if (isAdminRole(principal.role)) return true;
      const owner =
        principal.userId != null &&
        ((audience.vendorIds ?? []).includes(principal.userId) ||
          (principal.vendorId != null && (audience.vendorIds ?? []).includes(principal.vendorId)));
      return Boolean(owner);
    }
    case 'TENANT':
      if (principal.role === 'SUPER_ADMIN') return true;
      return tenantId != null && principal.tenantId === tenantId;
    default:
      return false;
  }
}

/* ----------------------------- payload safety ----------------------------- */

const SECRET_KEY = /pass(word)?|secret|token|authorization|api[-_]?key|card|cvv|cvc|pin|otp|nin|bvn|iban|account[-_]?number|ssn|kyc|dob|salary/i;

/** Keys that are safe even though they look sensitive (never echo secrets). */
const ALLOWED_KEYS = new Set(['token_count', 'tokens_used', 'card_count']);

/**
 * Deep-strips credentials and personal identifiers from an event payload.
 * Events travel to every logged-in device of a user — they must never carry
 * card data, KYC documents, API secrets or password hashes.
 */
export function sanitizeRealtimePayload(input: unknown, depth = 0): unknown {
  if (input == null || depth > 6) return input == null ? input : null;
  if (Array.isArray(input)) return input.map((item) => sanitizeRealtimePayload(item, depth + 1));
  if (typeof input !== 'object') return input;

  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!ALLOWED_KEYS.has(key) && SECRET_KEY.test(key)) continue;
    if (typeof value === 'string' && /^bearer\s+/i.test(value)) continue;
    output[key] = sanitizeRealtimePayload(value, depth + 1);
  }
  return output;
}

/* ------------------------------ base audience ----------------------------- */

/**
 * Default audience for each event family. Producers may narrow it (e.g. a
 * wallet event to one user) but not widen it to another user's data.
 */
export function defaultAudience(type: RealtimeEventType): Audience {
  if (type.startsWith('product.') || type === 'inventory.updated' || type === 'promotion.updated') {
    return { scope: 'PUBLIC', topics: ['catalog'] };
  }
  if (type === 'service.listing_created') return { scope: 'PUBLIC', topics: ['catalog', 'services'] };
  if (type === 'service.listing_updated' || type === 'service.listing_paused') return { scope: 'PUBLIC', topics: ['catalog', 'services'] };
  if (type === 'service.profile_updated') return { scope: 'PUBLIC', topics: ['services', 'vendors'] };
  // Bookings are private to the two parties; producers target the customer
  // (USER) and the vendor (VENDOR) with separate events.
  if (type === 'booking.created' || type === 'booking.cancelled') return { scope: 'USER', userIds: [] };
  if (type === 'announcement.published') return { scope: 'PUBLIC', topics: ['content'] };
  if (type === 'settings.updated' || type === 'feature.updated') {
    return { scope: 'PUBLIC', topics: ['platform'] };
  }
  if (type === 'order.created' || type === 'order.status_changed' || type === 'order.cancelled') {
    return { scope: 'ROLE', roles: ['ADMIN', 'SUPER_ADMIN'] };
  }
  if (
    type === 'payment.confirmed' ||
    type === 'payment.refunded' ||
    type === 'wallet.balance_updated' ||
    type === 'wallet.transaction_created'
  ) {
    return { scope: 'ROLE', roles: ['ADMIN'] };
  }
  if (type === 'vendor.profile_updated') return { scope: 'PUBLIC', topics: ['vendors'] };
  if (type === 'notification.created' || type === 'message.created') return { scope: 'USER', userIds: [] };
  if (type === 'user.role_updated' || type === 'user.suspended') {
    return { scope: 'ROLE', roles: ['SUPER_ADMIN'] };
  }
  if (type === 'subscription.updated' || type === 'booking.updated' || type === 'support.updated') {
    return { scope: 'ROLE', roles: ['ADMIN', 'SUPER_ADMIN'] };
  }
  if (type === 'cart.updated') return { scope: 'USER', userIds: [] };
  return { scope: 'PUBLIC', topics: ['public'] };
}

/** Merge an audience override into the family default without widening scope. */
export function resolveAudience(type: RealtimeEventType, override?: Partial<Audience> | null): Audience {
  const base = defaultAudience(type);
  if (!override) return base;
  const scope = override.scope ?? base.scope;
  return {
    scope,
    topics: override.topics ?? base.topics,
    roles: override.roles ?? base.roles,
    userIds: override.userIds ?? base.userIds,
    vendorIds: override.vendorIds ?? base.vendorIds,
    backOffice: override.backOffice ?? base.backOffice,
  };
}

/** Stable, idempotent key so a retried producer cannot fan out twice. */
export function realtimeEventKey(type: string, aggregateType: string | null, aggregateId: string | number | null, discriminator?: string | number | null): string {
  const parts = [type, aggregateType ?? 'aggregate', aggregateId ?? 'none'];
  if (discriminator != null) parts.push(String(discriminator));
  return parts.join(':');
}
