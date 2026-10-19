import { describe, it, expect } from 'vitest';
import {
  assertDeletionCounts,
  confirmationMatches,
  describeSmmImpact,
  EMPTY_SMM_DELETION_IMPACT,
  isSmmActiveOrderStatus,
  normalizeConfirmation,
  resolveBulkServiceDeletion,
  resolveProviderDeletion,
  SMM_ACTIVE_ORDER_STATUSES,
  SMM_BULK_SERVICE_CONFIRMATION,
  type SmmDeletionImpact,
} from '../src/services/smm/smmDeletionRules.js';
import { isTerminalSmmStatus } from '../src/services/smm/smmRules.js';

// ---------------------------------------------------------------------------
// SMM provider / catalog deletion rules — the guardrails behind
// "Delete provider" and "Delete all services" in the Social Media Services
// admin screens. Pure arithmetic over counted impact: no database, no money,
// and (importantly) no path through which a delete can be approved that the
// rules module does not itself state.
// ---------------------------------------------------------------------------

function impact(overrides: Partial<SmmDeletionImpact> = {}): SmmDeletionImpact {
  return { ...EMPTY_SMM_DELETION_IMPACT, ...overrides };
}

describe('smm deletion: confirmation phrase handling', () => {
  it('compares case- and whitespace-insensitively, so pasting works', () => {
    expect(confirmationMatches(SMM_BULK_SERVICE_CONFIRMATION, '  delete   all services ')).toBe(true);
    expect(confirmationMatches('PEAK_SMM', 'peak_smm')).toBe(true);
  });

  it('refuses an empty, missing or merely similar phrase', () => {
    expect(confirmationMatches(SMM_BULK_SERVICE_CONFIRMATION, '')).toBe(false);
    expect(confirmationMatches(SMM_BULK_SERVICE_CONFIRMATION, undefined)).toBe(false);
    expect(confirmationMatches(SMM_BULK_SERVICE_CONFIRMATION, 'DELETE')).toBe(false);
    expect(confirmationMatches(SMM_BULK_SERVICE_CONFIRMATION, 'DELETE ALL')).toBe(false);
    // A different provider's code is not a confirmation for this one.
    expect(confirmationMatches('PEAK_SMM', 'OTHER_SMM')).toBe(false);
  });

  it('normalizes without inventing a phrase out of punctuation', () => {
    expect(normalizeConfirmation('  Delete all   services ')).toBe('DELETE ALL SERVICES');
    expect(normalizeConfirmation(null)).toBe('');
  });
});

describe('smm deletion: what counts as an order still needing a row', () => {
  it('mirrors the status machine: every non-terminal status is active', () => {
    for (const status of ['PENDING', 'CHARGED', 'PROCESSING', 'IN_PROGRESS', 'PARTIAL', 'COMPLETED', 'CANCELED', 'REFUNDED', 'FAILED']) {
      expect(isSmmActiveOrderStatus(status)).toBe(!isTerminalSmmStatus(status));
    }
    expect(SMM_ACTIVE_ORDER_STATUSES).toEqual(['PENDING', 'CHARGED', 'PROCESSING', 'IN_PROGRESS', 'PARTIAL']);
  });

  it('treats a partially delivered order as still in flight', () => {
    // A PARTIAL order can still earn a pro-rata refund from the sweep, so it
    // must be able to block a catalog delete.
    expect(isSmmActiveOrderStatus('PARTIAL')).toBe(true);
  });
});

describe('smm deletion: provider delete decisions', () => {
  it('allows archiving a provider that still has live orders', () => {
    const decision = resolveProviderDeletion(impact({
      services: 12, enabledServices: 10, ordersTotal: 4, ordersActive: 2, activeSubscriptions: 1,
    }), 'archive');
    expect(decision.allowed).toBe(true);
    expect(decision.servicesToDisable).toBe(10);
    expect(decision.subscriptionsToPause).toBe(1);
    expect(decision.ordersPreserved).toBe(4);
    expect(decision.message).toMatch(/wallet history remain untouched/i);
    expect(decision.message).toMatch(/in-flight order/i);
    expect(decision.message).toMatch(/swept to a terminal state/i);
  });

  it('refuses a hard delete while an order is in flight', () => {
    const decision = resolveProviderDeletion(impact({ services: 12, ordersTotal: 4, ordersActive: 1 }), 'hard');
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('SMM_PROVIDER_HAS_ACTIVE_ORDERS');
    expect(decision.message).toMatch(/in flight/i);
    expect(decision.message).toMatch(/nothing can be deleted yet/i);
    // Refusal must never propose deleting a single row.
    expect(decision.servicesToDelete).toBe(0);
    expect(decision.servicesToDisable).toBe(0);
  });

  it('refuses a hard delete when only historical orders exist — history is not disposable', () => {
    const decision = resolveProviderDeletion(impact({
      services: 5, ordersTotal: 9, ordersActive: 0, customersAffected: 3, billedVolume: 12_500.5,
    }), 'hard');
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('SMM_PROVIDER_HAS_ORDER_HISTORY');
    expect(decision.message).toMatch(/9 completed orders/);
    expect(decision.message).toMatch(/3 customer\(s\)/);
    expect(decision.message).toMatch(/12500\.50 billed/);
    expect(decision.message).toMatch(/never\s*\n?\s*deleted|never deleted/i);
  });

  it('refuses a hard delete while a subscription is still active', () => {
    const decision = resolveProviderDeletion(impact({ services: 5, activeSubscriptions: 2 }), 'hard');
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('SMM_PROVIDER_HAS_ACTIVE_SUBSCRIPTIONS');
    expect(decision.message).toMatch(/Cancel or pause them first/i);
  });

  it('permits a hard delete only for a provider with no orders and no live plan', () => {
    const decision = resolveProviderDeletion(impact({
      services: 12, favorites: 3, userPrices: 1, ordersTotal: 0, ordersActive: 0, activeSubscriptions: 0,
    }), 'hard');
    expect(decision.allowed).toBe(true);
    expect(decision.servicesToDelete).toBe(12);
    expect(decision.servicesToDisable).toBe(0);
    expect(decision.message).toMatch(/12 services/);
    expect(decision.message).toMatch(/3 favourite\(s\) and 1 custom rate\(s\)/);
    expect(decision.message).toMatch(/No order or wallet history existed/);
  });

  it('allows a hard delete of a brand-new, empty provider', () => {
    const decision = resolveProviderDeletion(impact(), 'hard');
    expect(decision.allowed).toBe(true);
    expect(decision.servicesToDelete).toBe(0);
    expect(decision.message).toMatch(/No order or wallet history existed/);
  });
});

describe('smm deletion: bulk "delete all services" decisions', () => {
  it('refuses the whole batch when any order in scope is still running', () => {
    const decision = resolveBulkServiceDeletion(impact({ services: 40, ordersTotal: 9, ordersActive: 3 }), 'hard');
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('SMM_SERVICES_HAVE_ACTIVE_ORDERS');
    expect(decision.message).toMatch(/3 orders are still in flight/);
    expect(decision.message).toMatch(/deactivate the provider instead/i);
  });

  it('deletes what nobody has ever ordered and disables what history pins', () => {
    const decision = resolveBulkServiceDeletion(impact({
      services: 40, enabledServices: 38, servicesPinned: 15, ordersTotal: 30, ordersActive: 0,
    }), 'hard');
    expect(decision.allowed).toBe(true);
    expect(decision.servicesToDelete).toBe(25);
    expect(decision.servicesToDisable).toBe(15);
    expect(decision.message).toMatch(/25 services with no order or subscription history deleted/);
    expect(decision.message).toMatch(/disabled instead of deleted/);
    expect(decision.message).toMatch(/30 order\(s\) and all wallet history remain intact/);
  });

  it('reports a protected-only wipe as "nothing deleted", never as success', () => {
    const decision = resolveBulkServiceDeletion(impact({
      services: 4, servicesPinned: 4, ordersTotal: 12, ordersActive: 0,
    }), 'hard');
    expect(decision.code).toBe('SMM_SERVICES_ALL_PROTECTED');
    expect(decision.allowed).toBe(true);
    expect(decision.servicesToDelete).toBe(0);
    expect(decision.servicesToDisable).toBe(4);
    expect(decision.message).toMatch(/Nothing could be deleted/);
  });

  it('refuses an already-empty catalog instead of pretending to wipe it', () => {
    const decision = resolveBulkServiceDeletion(impact(), 'hard');
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('SMM_NO_SERVICES');
  });

  it('archive mode disables everything and deletes nothing', () => {
    const decision = resolveBulkServiceDeletion(impact({
      services: 40, servicesPinned: 15, ordersTotal: 30, ordersActive: 4, activeSubscriptions: 2,
    }), 'archive');
    expect(decision.allowed).toBe(true);
    expect(decision.servicesToDelete).toBe(0);
    // Archiving is safe under live orders precisely because nothing is removed.
    expect(decision.servicesToDisable).toBe(40);
    expect(decision.subscriptionsToPause).toBe(2);
    expect(decision.message).toMatch(/Orders, wallet history and the synced catalog rows/);
  });
});

describe('smm deletion: removable/protected arithmetic and count guard', () => {
  it('splits the scope into removable and history-pinned, and nothing else', () => {
    // The service layer deletes with exactly this rule (`orders: { none },
    // subscriptions: { none }`), so the two halves must always add up to scope.
    const decision = resolveBulkServiceDeletion(impact({ services: 7, servicesPinned: 3, ordersTotal: 9 }), 'hard');
    expect(decision.servicesToDelete + decision.servicesToDisable).toBe(7);
    expect(decision.servicesToDelete).toBe(4);
    expect(decision.ordersPreserved).toBe(9);
  });

  it('never treats a pinned service as removable, and never invents capacity', () => {
    expect(resolveBulkServiceDeletion(impact({ services: 3, servicesPinned: 9, ordersTotal: 4 }), 'hard').servicesToDelete).toBe(0);
    expect(resolveBulkServiceDeletion(impact({ services: 3, servicesPinned: 0 }), 'hard').servicesToDelete).toBe(3);
  });

  it('flags a count that disagrees with what the database let go', () => {
    expect(assertDeletionCounts(10, 10)).toBeNull();
    expect(assertDeletionCounts(10, 9)).toMatch(/expected 10 row\(s\) to be removable, 9 were/);
    expect(assertDeletionCounts(null, 0)).toBeNull();
    expect(assertDeletionCounts(undefined, 5)).toBeNull();
  });

  it('summarises an impact for the confirmation dialog', () => {
    expect(describeSmmImpact(impact({ services: 1, ordersTotal: 1, ordersActive: 1 })))
      .toBe('1 service, 1 order, 1 still in flight');
    expect(describeSmmImpact(impact({ services: 12, ordersTotal: 0, userPrices: 2, favorites: 5 })))
      .toBe('12 services, 0 orders, 2 custom rates, 5 favourites');
  });
});
