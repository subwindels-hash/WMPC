// ============================================================
// SMM panel — provider / catalog deletion rules (pure)
//
// Deleting a provider or its services is the one admin action in this module
// that can take money history with it: `smm_services.provider_id` is a CASCADE
// relation, so a naive provider delete would silently remove the whole synced
// catalog, and every `smm_orders` row hangs off a service. Postgres would
// finally reject it (RESTRICT on orders), but only after the cascade had been
// planned — and an admin deserves to be told *why* before the button is
// pressed, not to be shown a raw FK violation afterwards.
//
// So the decision lives here, as pure arithmetic over a counted impact:
//
//   • financial history (smm_orders + wallet_ledger) is NEVER deleted — not in
//     any mode. A row that an order points at is disabled instead of deleted.
//   • `archive`  — reversible: provider deactivated, catalog disabled, live
//     subscriptions paused. Nothing is destroyed, in-flight orders keep their
//     FKs and keep being swept to a terminal state.
//   • `hard`     — irreversible: only ever permitted for rows with zero order
//     history and zero live dependants; refused with an explanation otherwise.
//   • both modes require an echoed confirmation phrase, so a replayed or
//     scripted request cannot wipe a catalog by accident.
//
// Money doctrine unchanged: no deletion path here touches a wallet, the ledger
// or an order status, and no refund is ever implied by a delete.
// ============================================================

import { isTerminalSmmStatus, type SmmOrderStatusName } from './smmRules.js';

/** Irreversible or reversible? */
export type SmmDeletionMode = 'archive' | 'hard';

/** What an admin must echo back for the bulk catalog wipe. */
export const SMM_BULK_SERVICE_CONFIRMATION = 'DELETE ALL SERVICES';

/**
 * Statuses that still have work — or money — in flight. Derived from the very
 * `isTerminalSmmStatus` the status machine and the sweeps use, so "still
 * needed by an order" can never drift from what the engine considers settled.
 */
export const SMM_ALL_ORDER_STATUSES: SmmOrderStatusName[] = [
  'PENDING', 'CHARGED', 'PROCESSING', 'IN_PROGRESS', 'PARTIAL',
  'COMPLETED', 'CANCELED', 'REFUNDED', 'FAILED',
];

export const SMM_ACTIVE_ORDER_STATUSES: SmmOrderStatusName[] = SMM_ALL_ORDER_STATUSES.filter(
  (status) => !isTerminalSmmStatus(status)
);

export function isSmmActiveOrderStatus(status: string): boolean {
  return SMM_ACTIVE_ORDER_STATUSES.includes(status as SmmOrderStatusName);
}

/** Case/whitespace-insensitive comparison of a typed confirmation phrase. */
export function normalizeConfirmation(raw: unknown): string {
  return String(raw ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
}

export function confirmationMatches(expected: string, provided: unknown): boolean {
  const typed = normalizeConfirmation(provided);
  return typed.length > 0 && typed === normalizeConfirmation(expected);
}

/**
 * Everything a delete decision depends on. Counts are taken by the caller from
 * the database; the rules below never guess.
 */
export interface SmmDeletionImpact {
  /** Catalog rows in scope (for a provider: all of its services). */
  services: number;
  enabledServices: number;
  /** Orders hanging off the rows in scope, any status, any tenant. */
  ordersTotal: number;
  /** …of which still in flight (see SMM_ACTIVE_ORDER_STATUSES). */
  ordersActive: number;
  /** Subscriptions that would lose their service or keep ordering. */
  activeSubscriptions: number;
  /** Distinct customers whose history/favourites/per-user rates are affected. */
  customersAffected: number;
  /** Per-customer favourites pointing at the rows in scope. */
  favorites: number;
  /** Per-user rate overrides pointing at the rows in scope. */
  userPrices: number;
  /** Sum of `charge` across the orders in scope — the money already moved. */
  billedVolume: number;
  /**
   * Services pinned by something an admin cannot re-create: an order (any
   * status — history is not disposable) or a subscription, live or paused.
   * `services - servicesPinned` is what a hard delete may physically remove.
   */
  servicesPinned: number;
}

export const EMPTY_SMM_DELETION_IMPACT: SmmDeletionImpact = {
  services: 0, enabledServices: 0, ordersTotal: 0, ordersActive: 0,
  activeSubscriptions: 0, customersAffected: 0, favorites: 0, userPrices: 0,
  billedVolume: 0, servicesPinned: 0,
};

function plural(count: number, singular: string, suffix = 's'): string {
  return `${count} ${singular}${count === 1 ? '' : suffix}`;
}

/** A short, honest summary of what the counted rows mean for a customer. */
export function describeSmmImpact(impact: SmmDeletionImpact): string {
  const parts = [
    plural(impact.services, 'service'),
    plural(impact.ordersTotal, 'order'),
  ];
  if (impact.ordersActive > 0) parts.push(`${impact.ordersActive} still in flight`);
  if (impact.activeSubscriptions > 0) parts.push(plural(impact.activeSubscriptions, 'active subscription'));
  if (impact.userPrices > 0) parts.push(plural(impact.userPrices, 'custom rate'));
  if (impact.favorites > 0) parts.push(plural(impact.favorites, 'favourite'));
  return parts.join(', ');
}

export interface SmmDeletionDecision {
  mode: SmmDeletionMode;
  /** False → the delete must not run; `code` + `message` say why. */
  allowed: boolean;
  code: string;
  message: string;
  /** Rows physically removed. */
  servicesToDelete: number;
  /** Rows kept for order history but switched off instead. */
  servicesToDisable: number;
  /** Live subscriptions paused (archive) or removed (hard, only when none exist). */
  subscriptionsToPause: number;
  /** Orders deliberately left untouched — every one of them. */
  ordersPreserved: number;
}

/**
 * Provider delete. Archive is always available; a permanent delete is only
 * allowed once the provider carries no order history and no live
 * subscription, because those rows are the ones an admin cannot re-create.
 */
export function resolveProviderDeletion(impact: SmmDeletionImpact, mode: SmmDeletionMode): SmmDeletionDecision {
  const base: SmmDeletionDecision = {
    mode,
    allowed: true,
    code: 'SMM_DELETION_APPROVED',
    message: '',
    servicesToDelete: 0,
    servicesToDisable: Math.min(impact.enabledServices, impact.services),
    subscriptionsToPause: impact.activeSubscriptions,
    ordersPreserved: impact.ordersTotal,
  };

  if (mode === 'archive') {
    const tail = impact.ordersActive > 0
      ? ` ${impact.ordersActive} in-flight order(s) keep their service and provider links and continue to be swept to a terminal state — cancelling or refunding them stays a separate, explicit action.`
      : '';
    return {
      ...base,
      message: `Provider deactivated: ${base.servicesToDisable} service(s) hidden from the customer catalog and `
        + `${impact.activeSubscriptions} subscription(s) paused. ${impact.ordersTotal} order(s) and all wallet `
        + `history remain untouched and can be restored by re-activating the provider.${tail}`,
    };
  }

  if (impact.ordersActive > 0) {
    return {
      ...base,
      allowed: false,
      code: 'SMM_PROVIDER_HAS_ACTIVE_ORDERS',
      message: `This provider still has ${plural(impact.ordersActive, 'order')} in flight. Wallet charges, refunds `
        + 'and provider order ids hang off those rows, so nothing can be deleted yet. Let the orders finish, or '
        + 'deactivate the provider instead.',
      servicesToDisable: 0,
      subscriptionsToPause: 0,
    };
  }
  if (impact.activeSubscriptions > 0) {
    return {
      ...base,
      allowed: false,
      code: 'SMM_PROVIDER_HAS_ACTIVE_SUBSCRIPTIONS',
      message: `${plural(impact.activeSubscriptions, 'subscription')} on this provider ${impact.activeSubscriptions === 1 ? 'is' : 'are'} still active. `
        + 'Cancel or pause them first — deleting the catalog underneath a live subscription would leave a customer '
        + 'with a plan that can never run.',
      servicesToDisable: 0,
      subscriptionsToPause: 0,
    };
  }
  if (impact.ordersTotal > 0) {
    return {
      ...base,
      allowed: false,
      code: 'SMM_PROVIDER_HAS_ORDER_HISTORY',
      message: `${plural(impact.ordersTotal, 'completed order')} (${impact.customersAffected} customer(s), `
        + `${impact.billedVolume.toFixed(2)} billed) reference this provider. Orders and ledger rows are never `
        + 'deleted, and they pin the catalog rows they point at — so this provider can only be deactivated. '
        + 'Export the order history first if it must leave the platform.',
      servicesToDisable: 0,
      subscriptionsToPause: 0,
    };
  }

  return {
    ...base,
    message: `Provider permanently removed with ${plural(impact.services, 'service')}`
      + (impact.favorites + impact.userPrices > 0
        ? `, ${impact.favorites} favourite(s) and ${impact.userPrices} custom rate(s)`
        : '')
      + '. No order or wallet history existed for this provider.',
    servicesToDelete: impact.services,
    servicesToDisable: 0,
    subscriptionsToPause: 0,
  };
}

/**
 * Bulk "delete all services". Active orders anywhere in scope refuse the whole
 * batch — a partial wipe under a running order would leave the sweep polling a
 * catalog row that no longer exists. Historical services survive as disabled
 * rows; only the services nobody has ever ordered are physically removed.
 */
export function resolveBulkServiceDeletion(impact: SmmDeletionImpact, mode: SmmDeletionMode): SmmDeletionDecision {
  const protectedServices = Math.min(impact.servicesPinned, impact.services);
  const base: SmmDeletionDecision = {
    mode,
    allowed: true,
    code: 'SMM_DELETION_APPROVED',
    message: '',
    servicesToDelete: Math.max(0, impact.services - protectedServices),
    servicesToDisable: protectedServices,
    subscriptionsToPause: impact.activeSubscriptions,
    ordersPreserved: impact.ordersTotal,
  };

  if (impact.services === 0) {
    return {
      ...base,
      allowed: false,
      code: 'SMM_NO_SERVICES',
      message: 'The social media catalog is already empty — there is nothing to delete.',
      servicesToDelete: 0,
      servicesToDisable: 0,
      subscriptionsToPause: 0,
    };
  }

  if (mode === 'archive') {
    // Archiving is safe *because* nothing is removed: an in-flight order keeps
    // its service row, its provider link and its wallet references, and the
    // sweep carries on polling it to a terminal state.
    return {
      ...base,
      message: `${plural(impact.services, 'service')} hidden from the customer catalog and `
        + `${impact.activeSubscriptions} subscription(s) paused. Orders, wallet history and the synced catalog rows `
        + 'themselves are kept, so re-enabling a service restores it exactly as it was.',
      servicesToDelete: 0,
      servicesToDisable: impact.services,
    };
  }

  if (impact.ordersActive > 0) {
    return {
      ...base,
      allowed: false,
      code: 'SMM_SERVICES_HAVE_ACTIVE_ORDERS',
      message: `${plural(impact.ordersActive, 'order')} ${impact.ordersActive === 1 ? 'is' : 'are'} still in flight `
        + 'against services in this scope. Deleting the catalog now would strand a charged order without a service '
        + 'row. Wait for the sweep to settle them, deactivate the provider instead, or scope the delete to a '
        + 'provider that has no live orders.',
    };
  }

  if (protectedServices > 0 && base.servicesToDelete === 0) {
    return {
      ...base,
      code: 'SMM_SERVICES_ALL_PROTECTED',
      message: `Nothing could be deleted: every service in scope is pinned by an order or a subscription, `
        + 'so they were disabled instead. Order and wallet records are never deleted to make room for a catalog wipe.',
      servicesToDisable: protectedServices,
    };
  }

  return {
    ...base,
    message: `${plural(base.servicesToDelete, 'service')} with no order or subscription history deleted; `
      + `${plural(protectedServices, 'service')} ${protectedServices === 1 ? 'is' : 'are'} pinned by historical `
      + `orders or subscriptions and were disabled instead of deleted. ${impact.ordersTotal} order(s) and all `
      + 'wallet history remain intact.',
  };
}

/**
 * Guards the count an admin was shown against the count the database actually
 * let go. A new order landing between the preview and the delete must abort the
 * transaction rather than wipe a catalog under someone's in-flight purchase —
 * the same "claim and verify the count" discipline the money paths use.
 * Returns a reason string when the counts disagree, `null` when they match.
 */
export function assertDeletionCounts(
  expected: number | null | undefined,
  actual: number
): string | null {
  if (expected === undefined || expected === null) return null;
  if (actual !== expected) {
    return `expected ${expected} row(s) to be removable, ${actual} were`;
  }
  return null;
}
