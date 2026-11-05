import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 18 Step 164 — Logistics Network
// ============================================================


// ------------------------------------------------------------------
// Module 19 — courier integrations are a PLATFORM-wide catalog (admin
// console). Post-FORCE an unscoped base read returns zero rows; this
// runs under the explicit SUPER_ADMIN context (constructed directly).
// ------------------------------------------------------------------
export function logisticsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'logisticsNetwork.admin',
    requestId: undefined,
  };
}

export function optimizeRoute(waypoints: Array<{ lat: number; lng: number; order_id?: number }>): { optimized: Array<{ lat: number; lng: number; order_id?: number; eta?: string }>; distanceKm: number; durationMin: number } {
  // Simple nearest-neighbor TSP heuristic
  if (waypoints.length <= 1) return { optimized: waypoints, distanceKm: 0, durationMin: 0 };
  const visited = new Set<number>();
  const optimized: Array<{ lat: number; lng: number; order_id?: number; eta?: string }> = [];
  visited.add(0);
  optimized.push({ ...waypoints[0], eta: new Date().toISOString() });
  let totalDist = 0;
  while (visited.size < waypoints.length) {
    let nearestIdx = -1;
    let nearestDist = Infinity;
    for (let i = 0; i < waypoints.length; i++) {
      if (visited.has(i)) continue;
      const curr = optimized[optimized.length - 1];
      const cand = waypoints[i];
      const dist = Math.sqrt(Math.pow(curr.lat - cand.lat, 2) + Math.pow(curr.lng - cand.lng, 2)) * 111; // approx km per degree
      if (dist < nearestDist) { nearestDist = dist; nearestIdx = i; }
    }
    if (nearestIdx !== -1) {
      totalDist += nearestDist;
      visited.add(nearestIdx);
      optimized.push({ ...waypoints[nearestIdx], eta: new Date(Date.now() + totalDist * 3 * 60 * 1000).toISOString() });
    }
  }
  return { optimized, distanceKm: Math.round(totalDist * 100) / 100, durationMin: Math.round(totalDist * 3) };
}

export function etaCalculation(distanceKm: number, avgSpeedKmh = 40): { durationMin: number; eta: Date } {
  const durationMin = Math.round((distanceKm / avgSpeedKmh) * 60);
  return { durationMin, eta: new Date(Date.now() + durationMin * 60 * 1000) };
}

export function coldChainAlert(temperatureC: number, minTemp: number, maxTemp: number): { alert: boolean; severity: 'LOW' | 'MEDIUM' | 'HIGH' } {
  if (temperatureC < minTemp) {
    const diff = minTemp - temperatureC;
    return { alert: true, severity: diff > 5 ? 'HIGH' : diff > 2 ? 'MEDIUM' : 'LOW' };
  }
  if (temperatureC > maxTemp) {
    const diff = temperatureC - maxTemp;
    return { alert: true, severity: diff > 5 ? 'HIGH' : diff > 2 ? 'MEDIUM' : 'LOW' };
  }
  return { alert: false, severity: 'LOW' };
}

export async function createCourier(name: string, actorId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('logisticsNetwork.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.courierIntegration.findUnique({ where: { name } });
  if (existing) throw createError(409, 'EXISTS', 'Courier exists');
  const courier = await prisma.courierIntegration.create({ data: withTenantId({ name, config: {}, is_active: true }), select: { id: true, name: true, is_active: true } });
  await prisma.auditLog.create({ data: withTenantId({ user_id: actorId, action_type: 'logistics.courier.created', entity_type: 'courier_integration', entity_id: courier.id }) });
  return courier;
  });}

export async function listCouriers() {
  // Module 19 — platform-wide courier catalog read.
  return withTenantContext(logisticsPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.courierIntegration.findMany({ where: { is_active: true }, select: { id: true, name: true, is_active: true } });
  });
}

export async function createFleet(name: string, vehicleType: string, capacityKg = 1000) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('logisticsNetwork.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.fleet.create({ data: withTenantId({ name, vehicle_type: vehicleType, capacity_kg: capacityKg, status: 'ACTIVE' }) });
  });}

export async function createRoute(fleetId: number | undefined, waypoints: Array<{ lat: number; lng: number; order_id?: number }>, actorId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('logisticsNetwork.service'), async (dbtx) => {
  const prisma = dbtx;

  const optimized = optimizeRoute(waypoints);
  const route = await prisma.deliveryRoute.create({ data: withTenantId({ fleet_id: fleetId, name: `Route ${Date.now()}`, waypoints: optimized.optimized as any, distance_km: optimized.distanceKm, duration_min: optimized.durationMin, optimized: true }) });
  await prisma.auditLog.create({ data: withTenantId({ user_id: actorId, action_type: 'logistics.route.created', entity_type: 'delivery_route', entity_id: route.id }) });
  return route;
  });}

export async function trackDelivery(orderId: number, lat: number, lng: number, status?: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('logisticsNetwork.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.deliveryTracking.create({ data: withTenantId({ order_id: orderId, lat, lng, status, timestamp: new Date() }) });
  });}

export async function logColdChain(shipmentId: number, temperatureC: number, humidity?: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('logisticsNetwork.service'), async (dbtx) => {
  const prisma = dbtx;

  const alert = coldChainAlert(temperatureC, 2, 8); // default cold chain 2-8C
  return prisma.coldChainLog.create({ data: withTenantId({ shipment_id: shipmentId, temperature_c: temperatureC, humidity, is_alert: alert.alert }) });
  });}
