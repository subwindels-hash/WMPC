/** Pure dispatch policy. The caller must atomically re-check and reserve capacity. */
export type DeliveryLevel = 'LOCAL' | 'NATIONAL' | 'CROSS_BORDER' | 'INTERNATIONAL';

export interface DispatchRequest {
  country: string; // ISO 3166-1 alpha-2, canonical uppercase
  regionId: string; // canonical service-area identifier, not a display name
  level: DeliveryLevel;
  weightGrams: number;
}

export interface AgentCandidate {
  id: number;
  country: string;
  regionIds: readonly string[];
  supportedLevels: readonly DeliveryLevel[];
  verified: boolean;
  available: boolean;
  vehicleVerified: boolean;
  paymentAccountVerified: boolean;
  capacityGrams: number;
  reservedGrams: number;
  maxActiveDeliveries: number;
  activeDeliveries: number;
  performanceScore: number; // 0–100, derived by the caller from verified history
}

const isCount = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** Returns the best eligible agent or null; this does not create an assignment. */
export function selectAgent(request: DispatchRequest, candidates: readonly AgentCandidate[]): AgentCandidate | null {
  if (!/^[A-Z]{2}$/.test(request.country) || !request.regionId.trim() || !isCount(request.weightGrams) || request.weightGrams === 0) {
    throw new Error('Invalid dispatch request');
  }
  const eligible = candidates.filter((agent) =>
    Number.isSafeInteger(agent.id) && agent.id > 0 &&
    agent.country === request.country && agent.regionIds.includes(request.regionId) &&
    agent.supportedLevels.includes(request.level) && agent.verified && agent.available &&
    agent.vehicleVerified && agent.paymentAccountVerified &&
    isCount(agent.capacityGrams) && isCount(agent.reservedGrams) &&
    isCount(agent.maxActiveDeliveries) && isCount(agent.activeDeliveries) &&
    agent.reservedGrams <= agent.capacityGrams &&
    request.weightGrams <= agent.capacityGrams - agent.reservedGrams &&
    agent.activeDeliveries < agent.maxActiveDeliveries &&
    Number.isFinite(agent.performanceScore) && agent.performanceScore >= 0 && agent.performanceScore <= 100,
  );
  // Performance first, then fewer active jobs, then stable ID for repeatability.
  eligible.sort((a, b) => b.performanceScore - a.performanceScore || a.activeDeliveries - b.activeDeliveries || a.id - b.id);
  return eligible[0] ?? null;
}
