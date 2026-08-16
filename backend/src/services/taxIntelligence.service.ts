import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { getSetting } from './platformSetting.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 50 (2026-08-12) — Tax / AML / Financial Crime read posture.
// listTaxRules + checkout tax resolution + AI rate suggestion are
// PLATFORM surfaces (jurisdiction+type is unique; checkout must see
// the catalog regardless of who created the rule). Constructed
// directly (ambient ALS always wins inside getServiceContext).
// Nested resolveCheckoutTax from createOrder reuses the outer tx.
// ------------------------------------------------------------------
export function taxPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'taxIntelligence.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 18 Step 161 — Tax Intelligence & Compliance Engine
// VAT/GST/sales/digital-services/excise/customs/import/export/withholding/marketplace-facilitator tax; multi-country rules, jurisdictions, exemptions, reverse charge, inclusive/exclusive pricing, auto-calculation, tax invoices/credit notes, reporting, audit history, e-invoicing, AI tax recommendations.
// ============================================================

export function isInclusivePricing(price: number, taxRate: number, isInclusive: boolean): { net: number; tax: number; gross: number } {
  if (isInclusive) {
    const net = Math.round((price / (1 + taxRate / 100)) * 100) / 100;
    const tax = Math.round((price - net) * 100) / 100;
    return { net, tax, gross: price };
  }
  const tax = Math.round((price * taxRate / 100) * 100) / 100;
  return { net: price, tax, gross: Math.round((price + tax) * 100) / 100 };
}

export function reverseChargeApplicable(sellerCountry: string, buyerCountry: string, buyerHasVatId: boolean, taxType: string): boolean {
  if (taxType !== 'VAT' && taxType !== 'GST') return false;
  if (sellerCountry === buyerCountry) return false;
  return buyerHasVatId;
}

export function calculateTaxAmount(base: number, rate: number, isInclusive: boolean, exemptionRate = 0): number {
  const effectiveRate = Math.max(0, rate - exemptionRate);
  const calc = isInclusivePricing(base, effectiveRate, isInclusive);
  return calc.tax;
}

export function taxExemptionCheck(exemptions: Array<{ user_id?: number; vendor_id?: number; exemption_type: string; is_active: boolean; valid_from: Date; valid_until?: Date | null }>, userId?: number, vendorId?: number, now = new Date()): { exempt: boolean; exemptionRate: number; exemption?: any } {
  for (const ex of exemptions) {
    if (!ex.is_active) continue;
    if (userId && ex.user_id && ex.user_id !== userId) continue;
    if (vendorId && ex.vendor_id && ex.vendor_id !== vendorId) continue;
    if (new Date(ex.valid_from) > now) continue;
    if (ex.valid_until && new Date(ex.valid_until) < now) continue;
    return { exempt: true, exemptionRate: 100, exemption: ex };
  }
  return { exempt: false, exemptionRate: 0 };
}

export function validateTaxJurisdiction(jurisdiction: string, taxType: string, rate: number): { ok: boolean; error?: string } {
  if (!jurisdiction) return { ok: false, error: 'Jurisdiction required' };
  if (rate < 0 || rate > 100) return { ok: false, error: 'Rate must be 0-100' };
  const validTypes = ['VAT','GST','SALES','DIGITAL','EXCISE','CUSTOMS','IMPORT','EXPORT','WITHHOLDING','MARKETPLACE_FACILITATOR'];
  if (!validTypes.includes(taxType)) return { ok: false, error: `Tax type must be ${validTypes.join(', ')}` };
  return { ok: true };
}

export function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * Canonical checkout tax calculation used by the order engine. Reuses TaxRule,
 * TaxJurisdiction, TaxExemption and platform settings; no duplicate tax engine.
 *
 * Rules:
 *  - discounts are applied before tax
 *  - shipping is taxable unless jurisdiction/tax type is non-shipping
 *  - inclusive pricing extracts embedded tax and does not add tax on top
 *  - missing jurisdiction = zero tax (fail-open; tax reporting remains separate)
 */
export function calculateCheckoutTax(input: {
  taxableAmount: number;
  shippingAmount?: number;
  taxRate: number;
  isInclusive: boolean;
  exemptionRate?: number;
  shippingTaxable?: boolean;
}): { taxAmount: number; taxableAmount: number; taxRate: number; inclusive: boolean; breakdown: { lineTax: number; shippingTax: number } } {
  const exemptionRate = Math.max(0, Math.min(100, input.exemptionRate ?? 0));
  const rate = Math.max(0, Number(input.taxRate) - exemptionRate);
  const lineBase = Math.max(0, roundMoney(input.taxableAmount));
  const shippingBase = input.shippingTaxable === false ? 0 : Math.max(0, roundMoney(input.shippingAmount ?? 0));
  const taxableBase = roundMoney(lineBase + shippingBase);
  if (input.isInclusive) {
    const lineTax = calculateTaxAmount(lineBase, rate, true);
    const shippingTax = shippingBase > 0 ? calculateTaxAmount(shippingBase, rate, false) : 0;
    return { taxAmount: roundMoney(lineTax + shippingTax), taxableAmount: lineBase, taxRate: rate, inclusive: true, breakdown: { lineTax, shippingTax } };
  }
  const lineTax = calculateTaxAmount(lineBase, rate, false);
  const shippingTax = shippingBase > 0 ? calculateTaxAmount(shippingBase, rate, false) : 0;
  return { taxAmount: roundMoney(lineTax + shippingTax), taxableAmount: taxableBase, taxRate: rate, inclusive: false, breakdown: { lineTax, shippingTax } };
}

export async function resolveAddressTaxLocation(address?: { country?: string; state?: string; city?: string } | null): Promise<{ countryCode: string | null; stateCode: string | null; city: string | null }> {
  // Intentionally NOT wrapped in withTenantContext: countries / states /
  // cities are platform-global (no tenant_id) — same as module-14 geo.
  if (!address?.country) return { countryCode: null, stateCode: null, city: null };
  const country = await prisma.country.findFirst({
    where: { OR: [{ iso2: address.country.toUpperCase() }, { name: { contains: address.country, mode: 'insensitive' as const } }] },
    select: { id: true, iso2: true },
  });
  if (!country) return { countryCode: address.country.toUpperCase(), stateCode: null, city: address.city ?? null };
  let stateCode: string | null = null;
  if (address.state) {
    const state = await prisma.state.findFirst({
      where: { country_id: country.id, OR: [{ code: address.state.toUpperCase() }, { name: { contains: address.state, mode: 'insensitive' as const } }] },
      select: { code: true },
    });
    stateCode = state?.code ?? address.state.toUpperCase();
  }
  return { countryCode: country.iso2, stateCode, city: address.city ?? null };
}

export async function resolveCheckoutTax(input: {
  customerId?: number;
  vendorId?: number;
  taxableAmount: number;
  shippingAmount?: number;
  address?: { country?: string; state?: string; city?: string } | null;
}): Promise<{ taxAmount: number; taxRate: number; taxType: string; jurisdiction: string; inclusive: boolean; exemptionRate: number; taxableAmount: number; breakdown: { lineTax: number; shippingTax: number } }> {
  // Geo lookup stays OUTSIDE the tenant tx (countries/states/cities are
  // platform-global). Nested from createOrder reuses the outer tenant tx.
  const location = await resolveAddressTaxLocation(input.address);
  return withTenantContext(taxPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const candidates: string[] = [];
  if (location.countryCode && location.stateCode && location.city) candidates.push(`${location.countryCode}:${location.stateCode}:${location.city}`);
  if (location.countryCode && location.stateCode) candidates.push(`${location.countryCode}:${location.stateCode}`);
  if (location.countryCode) candidates.push(location.countryCode);
  candidates.push('DEFAULT');

  const taxRule = await prisma.taxRule.findFirst({
    where: { is_active: true, jurisdiction: { in: candidates } },
    orderBy: [{ jurisdiction: 'desc' }, { updated_at: 'desc' }],
  });
  let rule = taxRule;
  let jurisdictionId: number | undefined;
  if (!rule && location.countryCode) {
    const jurisdiction = await prisma.taxJurisdiction.findFirst({
      where: { is_active: true, country_code: location.countryCode, ...(location.stateCode ? { OR: [{ state_code: location.stateCode }, { state_code: null }] } : {}), ...(location.city ? { OR: [{ city: location.city }, { city: null }] } : {}) },
      orderBy: [{ state_code: 'desc' }, { city: 'desc' }],
    });
    if (jurisdiction) {
      rule = { jurisdiction: jurisdiction.country_code, tax_type: jurisdiction.tax_type, rate: jurisdiction.rate, is_inclusive: false } as never;
      jurisdictionId = jurisdiction.id;
    }
  }

  const rate = rule ? Number(rule.rate) : 0;
  const taxType = rule?.tax_type ?? 'VAT';
  const jurisdiction = rule?.jurisdiction ?? 'UNRESOLVED';

  const inclusiveSetting = await getSetting('tax_inclusive_pricing').catch(() => null);
  const platformInclusive = Boolean((inclusiveSetting?.value as { enabled?: boolean } | undefined)?.enabled);
  const isInclusive = Boolean(rule?.is_inclusive ?? platformInclusive);

  const exemptions = input.customerId || input.vendorId
    ? await prisma.taxExemption.findMany({ where: { is_active: true, OR: [{ user_id: input.customerId }, { vendor_id: input.vendorId }] } })
    : [];
  const exemption = taxExemptionCheck(exemptions as never, input.customerId, input.vendorId);

  const calculated = calculateCheckoutTax({
    taxableAmount: input.taxableAmount,
    shippingAmount: input.shippingAmount,
    taxRate: rate,
    isInclusive,
    exemptionRate: exemption.exemptionRate,
    shippingTaxable: taxType !== 'CUSTOMS' && taxType !== 'IMPORT' && taxType !== 'EXPORT',
  });

  return { ...calculated, taxRate: rate, taxType, jurisdiction, inclusive: isInclusive, exemptionRate: exemption.exemptionRate } as typeof calculated & {
    taxRate: number; taxType: string; jurisdiction: string; inclusive: boolean; exemptionRate: number; jurisdictionId?: number;
  };
  });
}

export async function createTaxRule(jurisdiction: string, taxType: string, rate: number, isInclusive = false) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('taxIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  const validation = validateTaxJurisdiction(jurisdiction, taxType, rate);
  if (!validation.ok) throw createError(400, 'INVALID_TAX', validation.error!);
  return prisma.taxRule.upsert({
    where: { jurisdiction_tax_type: { jurisdiction, tax_type: taxType } },
    update: { rate, is_inclusive: isInclusive, is_active: true, min_amount: 0 },
    create: { jurisdiction, tax_type: taxType, rate, is_inclusive: isInclusive, min_amount: 0, is_active: true },
  });
  });}

export async function listTaxRules(jurisdiction?: string) {
  // Module 50 — AUTH admin tax-rule catalog (jurisdiction+type unique; spans tenants).
  return withTenantContext(taxPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.taxRule.findMany({ where: jurisdiction ? { jurisdiction, is_active: true } : { is_active: true }, orderBy: { jurisdiction: 'asc' } });
  });
}

export async function createTaxInvoice(orderId: number, taxType: string, amount: number, rate: number, jurisdictionId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('taxIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  const invoiceNumber = `TAX-${orderId}-${Date.now().toString(36).toUpperCase()}`;
  return prisma.taxInvoice.create({ data: withTenantId({ order_id: orderId, invoice_number: invoiceNumber, tax_type: taxType, amount, rate, jurisdiction_id: jurisdictionId, status: 'ISSUED', issued_at: new Date() }) });
  });}

export async function createExemption(userId: number | undefined, vendorId: number | undefined, exemptionType: string, certificateNumber: string, validFrom: Date, validUntil?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('taxIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.taxExemption.create({ data: withTenantId({ user_id: userId, vendor_id: vendorId, exemption_type: exemptionType, certificate_number: certificateNumber, valid_from: validFrom, valid_until: validUntil, is_active: true }) });
  });}

export async function aiTaxRecommendation(jurisdiction: string, currentRate: number): Promise<{ suggested_rate: number; reason: string; confidence: number }> {
  // Module 50 — AUTH admin tax-rate suggestion (reads the platform catalog).
  return withTenantContext(taxPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const rules = await prisma.taxRule.findMany({ where: { jurisdiction, is_active: true } });
  const avg = rules.length ? rules.reduce((a, b) => a + Number(b.rate), 0) / rules.length : currentRate;
  const suggested = Math.round(avg * 100) / 100;
  const confidence = rules.length >= 3 ? 85 : 60;
  return { suggested_rate: suggested, reason: `Based on ${rules.length} rules in ${jurisdiction}, avg rate ${avg.toFixed(2)}%`, confidence };
  });
}
