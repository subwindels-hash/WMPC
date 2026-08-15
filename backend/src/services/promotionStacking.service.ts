import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 193 — Promotion Stacking Rules Engine
// Controls which promotions can be combined at checkout.
// Rules: ALLOW_STACK | BLOCK_STACK | BLOCK_WITH
// ============================================================

export function stackingPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'promotionStacking.service',
    requestId: undefined,
  };
}

export interface StackingRule {
  id: number;
  promotionId: number;
  ruleType: 'ALLOW_STACK' | 'BLOCK_STACK' | 'BLOCK_WITH';
  blockWithPromotionId?: number;
  priority: number; // lower = applied first
}

export interface ApplicablePromotion {
  id: number;
  name: string;
  type: string;
  discountType: string;
  discountValue: number;
  scope: string;
  scopeId: number | null;
  conditions: any;
  stackingGroup: string;
}

// ---- Global stacking config ----

const DEFAULT_STACKING_CONFIG = {
  maxPromotionsPerOrder: 3,
  defaultStacking: 'ALLOW_STACK' as const,
  preventSameType: true, // prevent stacking two PERCENTAGE promotions
  preventSameScope: true, // prevent stacking two VENDOR promotions for same vendor
};

// ---- Check if two promotions can stack ----

export async function canStack(promotionIdA: number, promotionIdB: number): Promise<boolean> {
  return withTenantContext(stackingPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const [ruleA, ruleB] = await Promise.all([
      p.promotion.findUnique({ where: { id: promotionIdA } }),
      p.promotion.findUnique({ where: { id: promotionIdB } }),
    ]);
    if (!ruleA || !ruleB) return false;

    // Same type stacking prevention
    if (DEFAULT_STACKING_CONFIG.preventSameType && ruleA.type === ruleB.type) return false;

    // Same scope stacking prevention
    if (DEFAULT_STACKING_CONFIG.preventSameScope && ruleA.scope === ruleB.scope && ruleA.scope_id && ruleA.scope_id === ruleB.scope_id) return false;

    return true;
  });
}

// ---- Validate a set of promotion IDs can stack together ----

export async function validateStacking(promotionIds: number[]): Promise<{
  valid: boolean;
  applied: number[];
  rejected: { id: number; reason: string }[];
  totalDiscount: number;
}> {
  if (promotionIds.length === 0) {
    return { valid: true, applied: [], rejected: [], totalDiscount: 0 };
  }

  if (promotionIds.length > DEFAULT_STACKING_CONFIG.maxPromotionsPerOrder) {
    return {
      valid: false,
      applied: [],
      rejected: promotionIds.slice(DEFAULT_STACKING_CONFIG.maxPromotionsPerOrder).map((id) => ({ id, reason: `Max ${DEFAULT_STACKING_CONFIG.maxPromotionsPerOrder} promotions per order` })),
      totalDiscount: 0,
    };
  }

  return withTenantContext(stackingPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const promotions = await p.promotion.findMany({
      where: { id: { in: promotionIds }, is_active: true },
    });

    const validMap = new Map(promotions.map((promo) => [promo.id, promo]));
    const applied: number[] = [];
    const rejected: { id: number; reason: string }[] = [];
    let totalDiscount = 0;

    for (const id of promotionIds) {
      const promo = validMap.get(id);
      if (!promo) {
        rejected.push({ id, reason: 'Promotion not found or inactive' });
        continue;
      }

      // Check stacking with already-applied promotions
      let canApply = true;
      for (const appliedId of applied) {
        const canStackResult = await canStack(id, appliedId);
        if (!canStackResult) {
          canApply = false;
          rejected.push({ id, reason: `Cannot stack with promotion #${appliedId}` });
          break;
        }
      }

      if (canApply) {
        applied.push(id);
      }
    }

    return {
      valid: rejected.length === 0,
      applied,
      rejected,
      totalDiscount,
    };
  });
}

// ---- Create a stacking rule ----

export async function createStackingRule(input: {
  promotionId: number;
  ruleType: 'ALLOW_STACK' | 'BLOCK_STACK' | 'BLOCK_WITH';
  blockWithPromotionId?: number;
  priority?: number;
}) {
  return withTenantContext(getServiceContext('promotionStacking.service'), async (dbtx) => {
    const p = dbtx;
    const promotion = await p.promotion.findUnique({ where: { id: input.promotionId } });
    if (!promotion) throw createError(404, 'PROMOTION_NOT_FOUND', 'Promotion not found');

    // Store stacking rules in the promotion's conditions JSON
    const conditions = (promotion.conditions as any) || {};
    const stackingRules = conditions.stackingRules || [];
    stackingRules.push({
      ruleType: input.ruleType,
      blockWithPromotionId: input.blockWithPromotionId,
      priority: input.priority ?? 100,
    });

    await p.promotion.update({
      where: { id: input.promotionId },
      data: { conditions: { ...conditions, stackingRules } as any },
    });

    return { success: true, stackingRules };
  });
}

// ---- Get stacking configuration for a promotion ----

export async function getStackingConfig(promotionId: number): Promise<StackingRule[]> {
  return withTenantContext(stackingPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const promo = await p.promotion.findUnique({ where: { id: promotionId } });
    if (!promo) return [];

    const conditions = (promo.conditions as any) || {};
    return (conditions.stackingRules || []) as StackingRule[];
  });
}