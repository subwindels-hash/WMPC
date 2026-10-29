// ============================================================
// WMPC Delivery Service — normalized shipment status vocabulary
//
// ONE vocabulary for the whole delivery chain. Couriers speak their own
// status codes; those are mapped onto this list and never stored as WMPC
// statuses. Everything customer-facing (timeline, labels, promises), every
// transition rule, and every settlement decision reads from here.
//
// Pure module: no DB, no clock, no env. Unit-tested directly.
// ============================================================

import { ShipmentStatus } from '@prisma/client';

/** Human labels shown in the customer timeline and vendor dashboard. */
export const STATUS_LABELS: Record<ShipmentStatus, string> = {
  PENDING: 'Awaiting vendor acceptance',
  AWAITING_VENDOR_ACCEPTANCE: 'Awaiting vendor acceptance',
  ASSIGNED: 'Courier assigned',
  PREPARING: 'Preparing order',
  READY_FOR_DISPATCH: 'Ready for dispatch',
  AWAITING_COURIER_PICKUP: 'Awaiting courier pickup',
  PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit',
  AT_SORTING_FACILITY: 'Arrived at sorting facility',
  OUT_FOR_DELIVERY: 'Out for delivery',
  READY_FOR_PICKUP: 'Ready for pickup',
  DELIVERED: 'Delivered',
  COLLECTED: 'Collected',
  DELIVERY_ATTEMPT_FAILED: 'Delivery attempt failed',
  DELIVERY_EXCEPTION: 'Delivery exception',
  RETURNING_TO_SENDER: 'Returning to sender',
  RETURNED_TO_VENDOR: 'Returned to vendor',
  FAILED: 'Delivery failed',
  CANCELLED: 'Cancelled',
};

/**
 * The happy path, in order. Used to render a timeline and to decide whether a
 * status is "progress" (never move the customer backwards in the timeline).
 * Statuses not in this list (exceptions, failure paths) are rendered as
 * branches, not steps.
 */
export const HAPPY_PATH: ShipmentStatus[] = [
  'AWAITING_VENDOR_ACCEPTANCE',
  'PREPARING',
  'READY_FOR_DISPATCH',
  'AWAITING_COURIER_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'AT_SORTING_FACILITY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

/** Pickup-point happy path (parcel travels to a WMPC/courier location). */
export const PICKUP_PATH: ShipmentStatus[] = [
  'AWAITING_VENDOR_ACCEPTANCE',
  'PREPARING',
  'READY_FOR_DISPATCH',
  'AWAITING_COURIER_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'AT_SORTING_FACILITY',
  'READY_FOR_PICKUP',
  'COLLECTED',
];

/** Statuses that mean the parcel reached the customer. */
export const DELIVERED_STATUSES: ShipmentStatus[] = ['DELIVERED', 'COLLECTED'];

/** Statuses after which the shipment can no longer move forward. */
export const TERMINAL_STATUSES: ShipmentStatus[] = [
  'DELIVERED',
  'COLLECTED',
  'RETURNED_TO_VENDOR',
  'CANCELLED',
  'FAILED',
];

/** Failure-side statuses requiring an operator action. */
export const EXCEPTION_STATUSES: ShipmentStatus[] = [
  'DELIVERY_ATTEMPT_FAILED',
  'DELIVERY_EXCEPTION',
  'FAILED',
  'RETURNING_TO_SENDER',
];

/**
 * Canonical transition graph. A transition not present here is refused by the
 * service layer — including transitions that a courier webhook asks for.
 *
 * `PENDING` is retained as an alias of `AWAITING_VENDOR_ACCEPTANCE` for
 * shipments created before the Delivery Service existed.
 */
export const SHIPMENT_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  PENDING: ['AWAITING_VENDOR_ACCEPTANCE', 'PREPARING', 'READY_FOR_DISPATCH', 'ASSIGNED', 'CANCELLED'],
  AWAITING_VENDOR_ACCEPTANCE: ['PREPARING', 'READY_FOR_DISPATCH', 'CANCELLED'],
  PREPARING: ['READY_FOR_DISPATCH', 'CANCELLED', 'DELIVERY_EXCEPTION'],
  READY_FOR_DISPATCH: ['AWAITING_COURIER_PICKUP', 'PICKED_UP', 'ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['AWAITING_COURIER_PICKUP', 'PICKED_UP', 'CANCELLED'],
  AWAITING_COURIER_PICKUP: ['PICKED_UP', 'CANCELLED', 'DELIVERY_EXCEPTION'],
  PICKED_UP: ['IN_TRANSIT', 'AT_SORTING_FACILITY', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'DELIVERY_EXCEPTION', 'RETURNING_TO_SENDER'],
  IN_TRANSIT: ['AT_SORTING_FACILITY', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'DELIVERY_ATTEMPT_FAILED', 'DELIVERY_EXCEPTION', 'RETURNING_TO_SENDER'],
  AT_SORTING_FACILITY: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'DELIVERY_EXCEPTION', 'RETURNING_TO_SENDER'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_ATTEMPT_FAILED', 'DELIVERY_EXCEPTION', 'RETURNING_TO_SENDER'],
  READY_FOR_PICKUP: ['COLLECTED', 'RETURNING_TO_SENDER', 'DELIVERY_EXCEPTION'],
  DELIVERY_ATTEMPT_FAILED: ['OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'DELIVERY_EXCEPTION', 'RETURNING_TO_SENDER', 'FAILED'],
  DELIVERY_EXCEPTION: ['OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'DELIVERY_ATTEMPT_FAILED', 'RETURNING_TO_SENDER', 'FAILED', 'CANCELLED'],
  RETURNING_TO_SENDER: ['RETURNED_TO_VENDOR', 'DELIVERY_EXCEPTION'],
  RETURNED_TO_VENDOR: [],
  DELIVERED: [],
  COLLECTED: [],
  FAILED: ['RETURNING_TO_SENDER', 'CANCELLED'],
  CANCELLED: [],
};

export function isTerminal(status: ShipmentStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function isDelivered(status: ShipmentStatus): boolean {
  return DELIVERED_STATUSES.includes(status);
}

export function isException(status: ShipmentStatus): boolean {
  return EXCEPTION_STATUSES.includes(status);
}

/**
 * Can a shipment move from `from` to `to`?
 * Moving to the SAME status is refused (idempotent callers get
 * `already_in_state` from the service layer instead of a fake transition).
 */
export function canTransition(from: ShipmentStatus, to: ShipmentStatus): boolean {
  if (from === to) return false;
  return (SHIPMENT_TRANSITIONS[from] ?? []).includes(to);
}

/** Position of a status in a path, or -1 when it is not on that path. */
export function pathIndex(path: ShipmentStatus[], status: ShipmentStatus): number {
  return path.indexOf(normalizeStatus(status));
}

/** Collapse legacy aliases onto the normalized vocabulary. */
export function normalizeStatus(status: ShipmentStatus | string): ShipmentStatus {
  const value = String(status).toUpperCase() as ShipmentStatus;
  if (value === 'PENDING') return 'AWAITING_VENDOR_ACCEPTANCE';
  return value;
}

/**
 * Provider status code → WMPC status.
 *
 * `mapping` is operator-configured per provider (stored in
 * `delivery_providers.config.statusMap`) because courier code sets differ per
 * account and change without notice. Only a mapping the operator has
 * confirmed is used; an unmapped provider code resolves to `null` and the
 * service records the raw code as an informational event rather than
 * inventing a status.
 */
export function mapProviderStatus(
  providerCode: string | null | undefined,
  mapping: Record<string, string> | null | undefined,
): ShipmentStatus | null {
  if (!providerCode) return null;
  const key = String(providerCode).trim();
  if (!key) return null;
  const map = mapping ?? {};
  const raw = map[key] ?? map[key.toUpperCase()] ?? map[key.toLowerCase()];
  if (!raw) return null;
  const candidate = String(raw).toUpperCase() as ShipmentStatus;
  if (!(candidate in SHIPMENT_TRANSITIONS)) return null;
  return candidate;
}

export interface TimelineEvent {
  status: ShipmentStatus;
  description?: string | null;
  location?: string | null;
  occurredAt: Date | string;
}

export interface TimelineStep {
  status: ShipmentStatus;
  label: string;
  reached: boolean;
  at: string | null;
  current: boolean;
  /** Branch steps (exceptions/failures) are not part of the ordered path. */
  isBranch: boolean;
}

/**
 * Build the customer-visible tracking timeline.
 *
 * Only ordered path steps that the shipment actually reached, plus every
 * branch event (exception/failure), are shown. Dates come from recorded
 * events — nothing is extrapolated, and no step is marked reached without an
 * event that proves it.
 */
export function buildTimeline(
  events: TimelineEvent[],
  options: { path?: ShipmentStatus[]; current?: ShipmentStatus | null } = {},
): TimelineStep[] {
  const path = options.path ?? HAPPY_PATH;
  const ordered = [...events]
    .map((e) => ({ ...e, status: normalizeStatus(e.status), when: new Date(e.occurredAt) }))
    .filter((e) => !Number.isNaN(e.when.getTime()))
    .sort((a, b) => a.when.getTime() - b.when.getTime());

  const firstAt = new Map<ShipmentStatus, Date>();
  for (const event of ordered) {
    if (!firstAt.has(event.status)) firstAt.set(event.status, event.when);
  }

  const steps: TimelineStep[] = path.map((status) => ({
    status,
    label: STATUS_LABELS[status] ?? String(status),
    reached: firstAt.has(status),
    at: firstAt.get(status)?.toISOString() ?? null,
    current: false,
    isBranch: false,
  }));

  // Branch events keep their real order of occurrence.
  for (const event of ordered) {
    if (path.includes(event.status)) continue;
    steps.push({
      status: event.status,
      label: STATUS_LABELS[event.status] ?? String(event.status),
      reached: true,
      at: event.when.toISOString(),
      current: false,
      isBranch: true,
    });
  }

  const current = options.current ? normalizeStatus(options.current) : ordered.length ? ordered[ordered.length - 1].status : null;
  if (current) {
    const match = steps.find((s) => s.status === current && s.reached);
    if (match) match.current = true;
  }
  return steps;
}

/** Delivery estimate copy that never invents a date. */
export function etaLabel(input: {
  etaFrom?: Date | string | null;
  etaTo?: Date | string | null;
  etaMinDays?: number | null;
  etaMaxDays?: number | null;
  isEstimate?: boolean;
}): string | null {
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
  if (input.etaFrom || input.etaTo) {
    const from = input.etaFrom ? new Date(input.etaFrom) : null;
    const to = input.etaTo ? new Date(input.etaTo) : null;
    if (from && to && !Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime())) {
      return `${fmt(from)} – ${fmt(to)}${input.isEstimate ? ' (estimate)' : ''}`;
    }
    const single = from ?? to;
    if (single && !Number.isNaN(single.getTime())) {
      return `${fmt(single)}${input.isEstimate ? ' (estimate)' : ''}`;
    }
  }
  if (input.etaMinDays != null && input.etaMaxDays != null) {
    return input.etaMinDays === input.etaMaxDays
      ? `${input.etaMinDays} working day(s)${input.isEstimate ? ' (estimate)' : ''}`
      : `${input.etaMinDays}–${input.etaMaxDays} working days${input.isEstimate ? ' (estimate)' : ''}`;
  }
  return null;
}
