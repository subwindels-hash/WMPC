import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { REFERENCE_CURRENCY_RATES } from './currencyRates.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Customer Marketplace Experience §20 / §30 / §35
//
// ONE preferences row per customer, read by checkout (wallet auto-deduct),
// the storefront (currency, language) and the mobile app. This is NOT a
// second settings system: platform-wide switches stay in the Super Admin
// feature control registry, notification channel opt-ins stay in
// NotificationPreference. This row holds only per-customer choices.
// ============================================================

/**
 * Currencies the platform supports. Sourced from the existing WMPC currency
 * table — deliberately NOT a hard-coded single currency (§35: "do not limit
 * the architecture to INR"; WMPC's base is NGN but every configured
 * currency is selectable).
 */
export function supportedCurrencies(): string[] {
  return REFERENCE_CURRENCY_RATES.map((rate) => rate.code);
}

/**
 * Languages a customer may select. English is always available; additional
 * locales are enabled through configuration (§35) via WMPC_ENABLED_LOCALES.
 */
export function supportedLanguages(): string[] {
  const configured = (process.env.WMPC_ENABLED_LOCALES || '')
    .split(',')
    .map((code) => code.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(['en', ...configured]));
}

/** Validate a currency choice against platform configuration. Pure (unit-tested). */
export function assertSupportedCurrency(code: string): string {
  const normalized = String(code || '').trim().toUpperCase();
  if (!supportedCurrencies().includes(normalized)) {
    throw createError(400, 'CURRENCY_NOT_SUPPORTED', `Currency ${normalized} is not enabled on this platform`);
  }
  return normalized;
}

/** Validate a language choice against platform configuration. Pure (unit-tested). */
export function assertSupportedLanguage(code: string): string {
  const normalized = String(code || '').trim().toLowerCase();
  if (!supportedLanguages().includes(normalized)) {
    throw createError(400, 'LANGUAGE_NOT_SUPPORTED', `Language ${normalized} is not enabled on this platform`);
  }
  return normalized;
}

async function resolveUserTenant(userId: number): Promise<number | null> {
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } })
  );
  return user?.tenant_id ?? null;
}

function preferenceUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'customerPreference.user',
    requestId: undefined,
  };
}

/**
 * The customer's own preferences, lazily created on first read with
 * platform defaults. Upsert (not find-then-create) so two concurrent first
 * reads cannot race into a P2002.
 */
export async function getPreferences(userId: number) {
  const tenantId = await resolveUserTenant(userId);
  return withTenantContext(preferenceUserContext(tenantId), async (dbtx) =>
    dbtx.customerPreference.upsert({
      where: { user_id: userId },
      update: {},
      create: withTenantId({ user_id: userId, tenant_id: tenantId }),
    })
  );
}

export interface PreferenceUpdate {
  currency?: string;
  language?: string;
  walletAutoDeduct?: boolean;
  locationSharing?: boolean;
  marketingOptIn?: boolean;
}

/**
 * Update the caller's OWN preferences. The userId comes from the
 * authenticated session, never the request body — a customer can never
 * write another customer's settings (§42 customer isolation).
 */
export async function updatePreferences(userId: number, input: PreferenceUpdate) {
  await getPreferences(userId); // ensure the row exists
  const tenantId = await resolveUserTenant(userId);

  const data: Record<string, unknown> = {};
  if (input.currency !== undefined) data.currency = assertSupportedCurrency(input.currency);
  if (input.language !== undefined) data.language = assertSupportedLanguage(input.language);
  if (input.walletAutoDeduct !== undefined) data.wallet_auto_deduct = input.walletAutoDeduct;
  if (input.locationSharing !== undefined) data.location_sharing = input.locationSharing;
  if (input.marketingOptIn !== undefined) data.marketing_opt_in = input.marketingOptIn;

  if (Object.keys(data).length === 0) {
    throw createError(400, 'NO_CHANGES', 'No supported preference fields were supplied');
  }

  return withTenantContext(getServiceContext('customerPreference.service'), async (dbtx) =>
    dbtx.customerPreference.update({ where: { user_id: userId }, data })
  );
}

/** Options payload for the settings screen (§35). */
export async function preferenceOptions() {
  return {
    currencies: REFERENCE_CURRENCY_RATES.map((rate) => ({ code: rate.code, symbol: rate.symbol, label: rate.label })),
    languages: supportedLanguages(),
  };
}

export { prisma as customerPreferencePrisma };
