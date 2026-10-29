import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 15 Step 143 — Localization & Global Commerce
// Unlimited languages + RTL, multi-currency, FX management, regional pricing/catalogs, tax jurisdictions, time zones, local holidays, localization AI, country restrictions, international shipping, local payment methods.
// Reuses ProductRegionPricing, ShippingZoneRate, Country/State/City.
// ============================================================

export function isRtlLanguage(code: string): boolean {
  const rtl = ['ar', 'he', 'fa', 'ur', 'ps', 'sd'];
  return rtl.includes(code.toLowerCase());
}

export function convertCurrency(amount: number, rate: number): number {
  return Math.round(amount * rate * 100) / 100;
}

export function formatCurrency(amount: number, currencyCode: string, locale = 'en-NG'): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

export function resolveTaxJurisdiction(jurisdictions: Array<{ country_code: string; state_code?: string | null; city?: string | null; rate: number; tax_type: string; is_active: boolean }>, location: { country_code: string; state_code?: string; city?: string }, taxType = 'VAT'): { rate: number; jurisdiction: any } | null {
  const active = jurisdictions.filter(j => j.is_active && j.tax_type === taxType);
  // city > state > country
  const cityMatch = active.find(j => j.city && j.city.toLowerCase() === location.city?.toLowerCase() && j.country_code === location.country_code);
  if (cityMatch) return { rate: Number(cityMatch.rate), jurisdiction: cityMatch };
  const stateMatch = active.find(j => j.state_code && j.state_code === location.state_code && j.country_code === location.country_code);
  if (stateMatch) return { rate: Number(stateMatch.rate), jurisdiction: stateMatch };
  const countryMatch = active.find(j => j.country_code === location.country_code && !j.state_code && !j.city);
  if (countryMatch) return { rate: Number(countryMatch.rate), jurisdiction: countryMatch };
  return null;
}

export function isHoliday(date: Date, holidays: Array<{ date: Date; country_code: string }>, countryCode: string): boolean {
  const dStr = date.toISOString().slice(0, 10);
  return holidays.some(h => h.country_code === countryCode && new Date(h.date).toISOString().slice(0, 10) === dStr);
}

export function isCountryBlocked(countryCode: string, restrictions: Array<{ country_code: string; restriction_type: string; is_blocked: boolean }>, type: string): boolean {
  return restrictions.some(r => r.country_code === countryCode && r.restriction_type === type && r.is_blocked);
}

export async function listLanguages(activeOnly = true) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.language.findMany({ where: activeOnly ? { is_active: true } : {}, orderBy: { name: 'asc' } }));
}

export async function createLanguage(input: { code: string; name: string; nativeName?: string; isRtl?: boolean }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('localization.service'), async (dbtx) => {
  const prisma = dbtx;

  const code = input.code.toLowerCase();
  const existing = await prisma.language.findUnique({ where: { code } });
  if (existing) throw createError(409, 'EXISTS', 'Language already exists');
  return prisma.language.create({ data: withTenantId({ code, name: input.name, native_name: input.nativeName, is_rtl: input.isRtl ?? isRtlLanguage(code) }) });
  });}

export async function listCurrencies(activeOnly = true) {
  return prisma.currency.findMany({ where: activeOnly ? { is_active: true } : {}, orderBy: { code: 'asc' } });
}

export async function upsertFxRate(from: string, to: string, rate: number, source = 'manual') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('localization.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.fxRate.upsert({
    where: { from_currency_to_currency: { from_currency: from.toUpperCase() as any, to_currency: to.toUpperCase() as any } },
    create: { from_currency: from.toUpperCase() as any, to_currency: to.toUpperCase() as any, rate, source },
    update: { rate, source },
  });
  });}

export async function getFxRate(from: string, to: string): Promise<number> {
  if (from.toUpperCase() === to.toUpperCase()) return 1;
  const rate = await prisma.fxRate.findUnique({ where: { from_currency_to_currency: { from_currency: from.toUpperCase() as any, to_currency: to.toUpperCase() as any } } });
  if (rate) return Number(rate.rate);
  // Fallback static rates (indicative) — same as frontend lib/i18n.ts
  const staticRates: Record<string, Record<string, number>> = {
    NGN: { USD: 0.00062, EUR: 0.00057, GBP: 0.00049, GHS: 0.0095, KES: 0.08, ZAR: 0.011 },
    USD: { NGN: 1600, EUR: 0.92, GBP: 0.79 },
    EUR: { NGN: 1754.39, USD: 1.09, GBP: 0.86 },
    GBP: { NGN: 2040.82, USD: 1.27, EUR: 1.16 },
  };
  return staticRates[from.toUpperCase()]?.[to.toUpperCase()] ?? 1;
}

export async function convertWithFx(amount: number, from: string, to: string): Promise<number> {
  const rate = await getFxRate(from, to);
  return convertCurrency(amount, rate);
}

export async function listHolidays(countryCode?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.localHoliday.findMany({ where: countryCode ? { country_code: countryCode.toUpperCase() as any } : {}, orderBy: { date: 'asc' }, take: 100 }));
}

export async function checkRestriction(countryCode: string, type: string) {
  const r = await withTenantContext(resolveAdminReadContext(), (tx) => tx.countryRestriction.findUnique({ where: { country_code_restriction_type: { country_code: countryCode.toUpperCase() as any, restriction_type: type } } }));
  return r?.is_blocked ? { blocked: true, reason: r.reason } : { blocked: false };
}
