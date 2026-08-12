import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Session 18 Step 163 — Supply Chain Management
// ============================================================

export function leadTimeForecast(supplierLeadTimes: number[]): { avg: number; min: number; max: number; p95: number } {
  if (supplierLeadTimes.length === 0) return { avg: 0, min: 0, max: 0, p95: 0 };
  const sorted = [...supplierLeadTimes].sort((a, b) => a - b);
  const avg = Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const p95Idx = Math.ceil(sorted.length * 0.95) - 1;
  const p95 = sorted[p95Idx] ?? max;
  return { avg, min, max, p95 };
}

export function inventoryOptimization(currentStock: number, avgDailyDemand: number, leadTimeDays: number, safetyFactor = 1.5): { reorderPoint: number; optimalStock: number; suggestedOrderQty: number } {
  const reorderPoint = Math.ceil(avgDailyDemand * leadTimeDays * safetyFactor);
  const optimalStock = Math.ceil(avgDailyDemand * (leadTimeDays * 2) * safetyFactor);
  const suggestedOrderQty = Math.max(0, optimalStock - currentStock);
  return { reorderPoint, optimalStock, suggestedOrderQty };
}

export function vendorScorecard(quality: number, delivery: number, cost: number, responsiveness = 80): { quality: number; delivery: number; cost: number; responsiveness: number; overall: number } {
  const overall = Math.round((quality * 0.3 + delivery * 0.3 + cost * 0.2 + responsiveness * 0.2));
  return { quality, delivery, cost, responsiveness, overall };
}

export async function createSupplyForecast(productId: number, period: string, predictedDemand: number, confidence = 75, factors?: Record<string, unknown>) {
  return prisma.supplyForecast.create({ data: { product_id: productId, period, predicted_demand: predictedDemand, confidence, factors: factors as any } });
}

export async function createOptimization(productId: number, currentStock: number, avgDailyDemand: number, leadTimeDays: number) {
  const opt = inventoryOptimization(currentStock, avgDailyDemand, leadTimeDays);
  return prisma.inventoryOptimization.create({ data: { product_id: productId, current_stock: currentStock, optimal_stock: opt.optimalStock, reorder_point: opt.reorderPoint, suggested_order_qty: opt.suggestedOrderQty } });
}

export async function recordScorecard(supplierId: number, period: string, quality: number, delivery: number, cost: number, responsiveness = 80) {
  const card = vendorScorecard(quality, delivery, cost, responsiveness);
  return prisma.vendorScorecard.create({ data: { supplier_id: supplierId, period, quality_score: card.quality, delivery_score: card.delivery, cost_score: card.cost, overall_score: card.overall } });
}
