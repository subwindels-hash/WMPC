import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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

export async function createTaxRule(jurisdiction: string, taxType: string, rate: number, isInclusive = false) {
  const validation = validateTaxJurisdiction(jurisdiction, taxType, rate);
  if (!validation.ok) throw createError(400, 'INVALID_TAX', validation.error!);
  return prisma.taxRule.create({ data: { jurisdiction, tax_type: taxType, rate, is_inclusive: isInclusive, min_amount: 0, is_active: true } });
}

export async function listTaxRules(jurisdiction?: string) {
  return prisma.taxRule.findMany({ where: jurisdiction ? { jurisdiction, is_active: true } : { is_active: true }, orderBy: { jurisdiction: 'asc' } });
}

export async function createTaxInvoice(orderId: number, taxType: string, amount: number, rate: number, jurisdictionId?: number) {
  const invoiceNumber = `TAX-${orderId}-${Date.now().toString(36).toUpperCase()}`;
  return prisma.taxInvoice.create({ data: { order_id: orderId, invoice_number: invoiceNumber, tax_type: taxType, amount, rate, jurisdiction_id: jurisdictionId, status: 'ISSUED', issued_at: new Date() } });
}

export async function createExemption(userId: number | undefined, vendorId: number | undefined, exemptionType: string, certificateNumber: string, validFrom: Date, validUntil?: Date) {
  return prisma.taxExemption.create({ data: { user_id: userId, vendor_id: vendorId, exemption_type: exemptionType, certificate_number: certificateNumber, valid_from: validFrom, valid_until: validUntil, is_active: true } });
}

export async function aiTaxRecommendation(jurisdiction: string, currentRate: number): Promise<{ suggested_rate: number; reason: string; confidence: number }> {
  // Stub AI: suggest rate based on jurisdiction average
  const rules = await prisma.taxRule.findMany({ where: { jurisdiction, is_active: true } });
  const avg = rules.length ? rules.reduce((a, b) => a + Number(b.rate), 0) / rules.length : currentRate;
  const suggested = Math.round(avg * 100) / 100;
  const confidence = rules.length >= 3 ? 85 : 60;
  return { suggested_rate: suggested, reason: `Based on ${rules.length} rules in ${jurisdiction}, avg rate ${avg.toFixed(2)}%`, confidence };
}
