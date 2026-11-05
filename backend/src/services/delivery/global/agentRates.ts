import type { DeliveryLevel } from './dispatch.js';

export interface AgentRate {
  id: string;
  country: string; // canonical ISO alpha-2
  cityId: string | null; // null covers the whole country
  level: DeliveryLevel;
  currency: string; // ISO 4217; all amounts in that currency's minor unit
  minDistanceMeters: number; // inclusive
  maxDistanceMeters: number | null; // exclusive; null is unbounded
  amountMinor: number;
  priority: number; // lower wins within the same geographic specificity
  active: boolean;
  effectiveFrom: Date;
  effectiveTo: Date | null; // exclusive
}

export interface AgentRateRequest {
  country: string;
  cityId: string;
  level: DeliveryLevel;
  currency: string;
  distanceMeters: number;
  at: Date;
}

export type AgentRateResult =
  | { status: 'matched'; rateId: string; currency: string; amountMinor: number }
  | { status: 'unconfigured' | 'ambiguous' };

const validCount = (n: number) => Number.isSafeInteger(n) && n >= 0;
const validDate = (d: Date) => d instanceof Date && Number.isFinite(d.getTime());

/**
 * Find a configured agent payment, never a customer quote. City-specific rules
 * override country-wide rules; priority resolves rules at the same specificity.
 * Ties fail closed rather than picking an arbitrary amount.
 */
export function resolveAgentRate(request: AgentRateRequest, rates: readonly AgentRate[]): AgentRateResult {
  if (!/^[A-Z]{2}$/.test(request.country) || !/^[A-Z]{3}$/.test(request.currency) ||
      !request.cityId.trim() || !validCount(request.distanceMeters) || !validDate(request.at)) {
    throw new Error('Invalid agent rate request');
  }
  const matches = rates.filter((r) =>
    r.active && r.id.trim().length > 0 && r.country === request.country && r.level === request.level &&
    r.currency === request.currency && (r.cityId === null || r.cityId === request.cityId) &&
    validCount(r.minDistanceMeters) && (r.maxDistanceMeters === null ||
      (validCount(r.maxDistanceMeters) && r.maxDistanceMeters > r.minDistanceMeters)) &&
    validCount(r.amountMinor) && Number.isSafeInteger(r.priority) &&
    validDate(r.effectiveFrom) && (r.effectiveTo === null ||
      (validDate(r.effectiveTo) && r.effectiveTo.getTime() > r.effectiveFrom.getTime())) &&
    request.distanceMeters >= r.minDistanceMeters && (r.maxDistanceMeters === null || request.distanceMeters < r.maxDistanceMeters) &&
    request.at.getTime() >= r.effectiveFrom.getTime() && (r.effectiveTo === null || request.at.getTime() < r.effectiveTo.getTime()),
  );
  matches.sort((a, b) => Number(b.cityId !== null) - Number(a.cityId !== null) || a.priority - b.priority);
  if (!matches.length) return { status: 'unconfigured' };
  const best = matches[0];
  if (matches.length > 1 && (best.cityId === null) === (matches[1].cityId === null) && best.priority === matches[1].priority) {
    return { status: 'ambiguous' };
  }
  return { status: 'matched', rateId: best.id, currency: best.currency, amountMinor: best.amountMinor };
}
