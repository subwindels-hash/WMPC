import crypto from 'node:crypto';
import { legacyServiceTestMode, requireLegacyServiceTestMode } from './nigeria-providers/launchGate.js';
import { PrismaClient, Prisma, ServiceProvider, GatewayName, type NigerianServiceOrder, type PaymentIntent } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { authIdentityContext } from './auth.service.js';
import {
  getProvider, providerCapabilities, providerOperationCapabilities, providerSupportsOperation,
  type ProviderOperation,
} from './nigeria-providers/index.js';
import {
  certificationSummary, certifyPlatform, certifyProvider, healthPeriodKey, healthSeverity,
  rollupProviderHealth, type CertificationCheck,
} from './nigeria-providers/health.js';
import type { Provider, ProviderQuote, ProviderQuoteInput, ProviderResult, PurchaseInput } from './nigeria-providers/types.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 30 (2026-08-12) — Nigerian Services read posture.
// The public catalog + quote page is a marketplace surface (any
// tenant's enabled services must show). listMyOrders / order logs /
// eSIM ownership are the USER's OWN data (record-derived tenant).
// Admin usage + reconciliation dashboards are PLATFORM-wide.
// Webhook lookup by provider ref is by-credential (platform).
// Nested resolveCatalog from purchase writers reuses the outer
// tenant tx (no new SET LOCAL).
// ------------------------------------------------------------------
export function nigerianServicePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'nigerianService.public',
    requestId: undefined,
  };
}

export function nigerianServiceUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'nigerianService.user',
    requestId: undefined,
  };
}

export async function resolveNigerianServiceUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export const NIGERIAN_SERVICE_TYPES = [
  'AIRTIME', 'DATA', 'ELECTRICITY', 'WATER', 'GAS', 'CABLE_TV', 'INTERNET',
  'EDUCATION', 'FLIGHT', 'VTU', 'NIN_BVN', 'CAC', 'TRADEMARK', 'BULK_SMS',
  'SMM', 'BANK_WITHDRAWAL', 'VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP',
  'WHATSAPP', 'EMAIL', 'ESIM', 'USAGE_MONITORING', 'INTERNATIONAL_AIRTIME',
] as const;

export type NigerianServiceTypeName = typeof NIGERIAN_SERVICE_TYPES[number];

export const NIGERIAN_STATES_AND_FCT = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue',
  'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Gombe',
  'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
  'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau',
  'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara', 'FCT',
] as const;

export const NIGERIAN_ELECTRICITY_BILLERS = [
  'AEDC', 'BEDC', 'EKEDC', 'EEDC', 'IBEDC', 'IKEDC', 'JED', 'KAEDCO',
  'KEDCO', 'PHED', 'YEDC', 'APLE',
] as const;

interface CatalogProduct {
  code: string;
  label?: string;
  amount?: number;
}

export interface NigerianCatalogConfig {
  destinationLabel?: string;
  productCodeLabel?: string;
  productCodeRequired?: boolean;
  strictProductCodes?: boolean;
  minAmount?: number;
  maxAmount?: number;
  fixedAmount?: number;
  billingCurrency?: string;
  networks?: string[];
  billers?: string[];
  providers?: string[];
  products?: CatalogProduct[];
  /**
   * Product codes that must never be quoted/ordered even if a legacy catalog row
   * (or a caller) still carries them. Matched case-insensitively.
   */
  blockedProductCodes?: string[];
  countries?: string[];
  coverage?: { states?: readonly string[]; countries?: number | string[] };
  [key: string]: unknown;
}

export interface ServiceQuote {
  serviceType: NigerianServiceTypeName;
  productCode: string | null;
  faceValue: number;
  markupPercent: number;
  markupAmount: number;
  chargeAmount: number;
  currency: string;
  providerAmount?: number;
  providerCurrency?: string;
  exchangeRate?: number;
}

export interface ServicePurchaseInput {
  catalogId?: number;
  serviceType: string;
  destination: string;
  productCode?: string;
  amount?: number;
  units?: string;
  paymentMethod?: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
}

/** Apply the catalog markup to a face value. Pure and deterministic. */
export function applyMarkup(faceValue: number, markupPct: number): number {
  if (!Number.isFinite(faceValue) || faceValue <= 0) return 0;
  const markup = Math.max(0, markupPct || 0);
  return Math.round(faceValue * (1 + markup / 100) * 100) / 100;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function numberConfig(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asConfig(config: unknown): NigerianCatalogConfig {
  return config && typeof config === 'object' && !Array.isArray(config)
    ? config as NigerianCatalogConfig
    : {};
}

export function validateServiceType(serviceType: string): NigerianServiceTypeName {
  const normalized = serviceType.trim().toUpperCase();
  if (!NIGERIAN_SERVICE_TYPES.includes(normalized as NigerianServiceTypeName)) {
    throw createError(400, 'INVALID_SERVICE_TYPE', `Unsupported service type: ${serviceType}`);
  }
  return normalized as NigerianServiceTypeName;
}

export function normalizeIdempotencyKey(key: string): string {
  const normalized = key.trim();
  if (normalized.length < 8 || normalized.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(normalized)) {
    throw createError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency key must be 8–128 URL-safe characters');
  }
  return normalized;
}

export function quoteServicePurchase(input: {
  serviceType: string;
  productCode?: string;
  amount?: number;
  markupPct: number;
  currency?: string;
  config?: NigerianCatalogConfig;
}): ServiceQuote {
  const serviceType = validateServiceType(input.serviceType);
  const config = input.config ?? {};
  const requestedProductCode = input.productCode?.trim() || null;
  const products = Array.isArray(config.products) ? config.products : [];
  const selectedProduct = requestedProductCode
    ? products.find((product) => product.code.toUpperCase() === requestedProductCode.toUpperCase())
    : undefined;
  // Preserve provider variation-code casing while canonicalizing known catalog
  // products to their server-owned code.
  const productCode = selectedProduct?.code ?? requestedProductCode;

  if (config.productCodeRequired && !productCode) {
    throw createError(400, 'PRODUCT_CODE_REQUIRED', `${config.productCodeLabel ?? 'Product code'} is required`);
  }

  // Retired/never-offered actions (e.g. the removed SMM "VERIFY" badge action)
  // fail closed even when a legacy catalog row still advertises them.
  const blockedProductCodes = [
    ...(Array.isArray(config.blockedProductCodes) ? config.blockedProductCodes : []),
    // Fail closed for SMM regardless of what a stored/legacy config says.
    ...(serviceType === 'SMM' ? SMM_RETIRED_ACTIONS : []),
  ];
  if (productCode && blockedProductCodes.some((code) => String(code).toUpperCase() === productCode.toUpperCase())) {
    throw createError(400, 'PRODUCT_CODE_NOT_AVAILABLE', `${productCode} is no longer offered for ${serviceType}`);
  }

  if (productCode && products.length > 0 && config.strictProductCodes !== false && !selectedProduct) {
    throw createError(400, 'INVALID_PRODUCT_CODE', `Unknown product code ${productCode}`);
  }

  const configuredAmount = selectedProduct?.amount ?? config.fixedAmount;
  const faceValue = configuredAmount !== undefined ? Number(configuredAmount) : Number(input.amount);
  if (!Number.isFinite(faceValue) || faceValue <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'A positive amount is required for this service');
  }
  if (configuredAmount !== undefined && input.amount !== undefined && roundMoney(input.amount) !== roundMoney(faceValue)) {
    throw createError(409, 'PRICE_CHANGED', `The authoritative service price is ${roundMoney(faceValue)}`);
  }

  const minAmount = numberConfig(config.minAmount, 1);
  const maxAmount = numberConfig(config.maxAmount, 5_000_000);
  if (faceValue < minAmount || faceValue > maxAmount) {
    throw createError(400, 'AMOUNT_OUT_OF_RANGE', `Amount must be between ${minAmount} and ${maxAmount}`);
  }

  const markupPercent = Math.max(0, Number(input.markupPct) || 0);
  const chargeAmount = applyMarkup(faceValue, markupPercent);
  return {
    serviceType,
    productCode,
    faceValue: roundMoney(faceValue),
    markupPercent,
    markupAmount: roundMoney(chargeAmount - faceValue),
    chargeAmount,
    currency: (input.currency ?? 'NGN').toUpperCase(),
  };
}

const SENSITIVE_DESTINATION_TYPES = new Set<NigerianServiceTypeName>([
  'NIN_BVN', 'CAC', 'TRADEMARK', 'BANK_WITHDRAWAL', 'ESIM',
]);

export function maskServiceDestination(serviceType: string, destination: string): string {
  const normalized = destination.trim();
  if (!SENSITIVE_DESTINATION_TYPES.has(validateServiceType(serviceType))) return normalized;
  if (serviceType.toUpperCase() === 'ESIM' && normalized.includes('@')) {
    const [local, domain] = normalized.split('@');
    return `${local.slice(0, 1)}***@${domain}`;
  }
  if (normalized.length <= 4) return '*'.repeat(normalized.length);
  return `${'*'.repeat(Math.min(12, normalized.length - 4))}${normalized.slice(-4)}`;
}

const REDACTED_KEY = /secret|token|password|authorization|api[-_]?key|nin|bvn|account|destination|document|purchased[_-]?code|pin|cards?|customer|address|phone|email|meter|biller|unique[_-]?element|name|message|body|text|^to$|^from$|iccid|matching[_-]?id|qrcode|qr[_-]?code|lpa|smdp|subscription|sharing|activation/i;

/** Remove credentials and sensitive identifiers before provider payload persistence. */
export function redactProviderPayload(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[TRUNCATED]';
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => redactProviderPayload(item, depth + 1));
  if (!value || typeof value !== 'object') return value;
  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 100)) {
    output[key] = REDACTED_KEY.test(key) ? '[REDACTED]' : redactProviderPayload(item, depth + 1);
  }
  return output;
}

function safeMetadata(metadata: Record<string, unknown> | undefined): Prisma.InputJsonValue {
  return (redactProviderPayload(metadata ?? {}) ?? {}) as Prisma.InputJsonValue;
}

function fulfillmentMasterKey(): string {
  const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET;
  if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'A secrets master key is required to protect service fulfilment credentials');
  return key;
}

async function encryptFulfillment(fulfillment: Record<string, unknown> | undefined): Promise<string | undefined> {
  if (!fulfillment || Object.keys(fulfillment).length === 0) return undefined;
  const { encryptSecret } = await import('./secretsKeyManagement.service.js');
  return encryptSecret(JSON.stringify(fulfillment), fulfillmentMasterKey());
}

interface StoredCheckoutPayload {
  destination: string;
  metadata?: Record<string, unknown>;
}

async function encryptCheckoutPayload(payload: StoredCheckoutPayload): Promise<string> {
  const { encryptSecret } = await import('./secretsKeyManagement.service.js');
  return encryptSecret(JSON.stringify(payload), fulfillmentMasterKey());
}

async function decryptCheckoutPayload(order: NigerianServiceOrder): Promise<StoredCheckoutPayload> {
  if (!order.checkout_payload) throw createError(409, 'CHECKOUT_PAYLOAD_MISSING', 'Encrypted checkout payload is missing');
  try {
    const { decryptSecret } = await import('./secretsKeyManagement.service.js');
    return JSON.parse(decryptSecret(order.checkout_payload, fulfillmentMasterKey())) as StoredCheckoutPayload;
  } catch {
    throw createError(409, 'CHECKOUT_PAYLOAD_UNREADABLE', 'Encrypted checkout payload cannot be decrypted');
  }
}

async function decryptFulfillmentData(order: NigerianServiceOrder): Promise<Record<string, unknown> | undefined> {
  if (!order.fulfillment_data) return undefined;
  try {
    const { decryptSecret } = await import('./secretsKeyManagement.service.js');
    return JSON.parse(decryptSecret(order.fulfillment_data, fulfillmentMasterKey())) as Record<string, unknown>;
  } catch {
    return { unavailable: true, message: 'Fulfilment credentials require support recovery' };
  }
}

export function availableNigerianServiceActions(order: Pick<NigerianServiceOrder, 'provider' | 'service_type' | 'status' | 'resource_status'>): ProviderOperation[] {
  const supported = providerOperationCapabilities(order.provider);
  const actions: ProviderOperation[] = [];
  if (order.service_type === 'OTP' && ['INITIATED', 'PROCESSING'].includes(order.status) && supported.includes('OTP_VERIFY')) actions.push('OTP_VERIFY');
  if (order.service_type === 'VIRTUAL_NUMBER' && order.resource_status === 'ACTIVE' && supported.includes('NUMBER_RELEASE')) actions.push('NUMBER_RELEASE');
  if (order.service_type === 'ESIM' && order.status === 'SUCCESS') {
    if (supported.includes('ESIM_USAGE')) actions.push('ESIM_USAGE');
    if (supported.includes('ESIM_INSTRUCTIONS')) actions.push('ESIM_INSTRUCTIONS');
    if (supported.includes('RESOURCE_TOP_UP')) actions.push('RESOURCE_TOP_UP');
  }
  return actions;
}

function requireProviderOperation(provider: ServiceProvider, operation: ProviderOperation): void {
  if (!providerSupportsOperation(provider, operation)) {
    throw createError(422, 'PROVIDER_CAPABILITY_UNAVAILABLE', `${provider} does not support ${operation.toLowerCase().replaceAll('_', ' ')}`);
  }
}

async function customerOrderView(order: NigerianServiceOrder) {
  const fulfillment = await decryptFulfillmentData(order);
  const {
    metadata: _metadata,
    provider_response: _providerResponse,
    fulfillment_data: _fulfillmentData,
    checkout_payload: _checkoutPayload,
    idempotency_key: _idempotencyKey,
    ...customerSafeOrder
  } = order;
  return { ...customerSafeOrder,
    // Never surface a still-payable legacy checkout link, including via history.
    ...(order.service_type === 'BULK_SMS' || !legacyServiceTestMode() ? { payment_authorization_url: null } : {}),
    fulfillment: order.provider === 'SANDBOX' && !legacyServiceTestMode() ? null : fulfillment,
    available_actions: order.provider === 'SANDBOX' && !legacyServiceTestMode() ? [] : availableNigerianServiceActions(order),
    ...(order.provider === 'SANDBOX' ? { legacy_notice: 'This legacy sandbox result was simulated and is not evidence of fulfilment.' } : {}) };
}

function purchaseFingerprint(input: ServicePurchaseInput, quote: ServiceQuote): string {
  return crypto.createHash('sha256').update(JSON.stringify({
    catalogId: input.catalogId ?? null,
    serviceType: quote.serviceType,
    destination: input.destination.trim(),
    productCode: quote.productCode,
    faceValue: quote.faceValue,
    chargeAmount: quote.chargeAmount,
    currency: quote.currency,
    units: input.units ?? null,
    metadata: input.metadata ?? null,
    paymentMethod: (input.paymentMethod ?? 'WALLET').toUpperCase(),
  })).digest('hex');
}

function configBase(destinationLabel: string, extra: NigerianCatalogConfig = {}): NigerianCatalogConfig {
  return { destinationLabel, minAmount: 1, maxAmount: 5_000_000, ...extra };
}

/**
 * SMM (social media marketing) engagement actions the panel actually resells.
 * These map to standard SMM-provider actions (followers/likes/views/…), all of
 * which are quantity-based deliveries against a public profile or content URL.
 */
export const SMM_SERVICE_ACTIONS = [
  { code: 'FOLLOW', label: 'Followers' },
  { code: 'LIKE', label: 'Likes' },
  { code: 'VIEW', label: 'Views' },
  { code: 'SUBSCRIBE', label: 'Subscribers' },
  { code: 'COMMENT', label: 'Comments' },
  { code: 'SHARE', label: 'Shares' },
  { code: 'BOOST', label: 'Post boost / promotion' },
] as const;

/**
 * Actions removed from SMM Service Management. `VERIFY` (selling account
 * verification / blue-badge) is not a deliverable SMM engagement service — it is
 * platform-owned identity verification (that lives under NIN_BVN / CAC) and no
 * provider can fulfil it, so every quote carrying it is rejected. Legacy catalog
 * rows are stripped by migration 20260819090000_smm_remove_verify_action.
 */
export const SMM_RETIRED_ACTIONS = ['VERIFY', 'VERIFICATION', 'VERIFIED_BADGE', 'BLUE_BADGE', 'BLUE_TICK'] as const;

/**
 * Drop retired product codes from a stored catalog config so a legacy row can
 * never surface a removed action in the storefront/admin dropdowns.
 */
export function sanitizeCatalogConfig(config: unknown): NigerianCatalogConfig {
  const parsed = asConfig(config);
  const blocked = (Array.isArray(parsed.blockedProductCodes) ? parsed.blockedProductCodes : [])
    .map((code) => String(code).toUpperCase());
  if (blocked.length === 0 || !Array.isArray(parsed.products)) return parsed;
  return { ...parsed, products: parsed.products.filter((product) => !blocked.includes(String(product.code).toUpperCase())) };
}

/** Apply {@link sanitizeCatalogConfig} to a catalog row before it leaves the service. */
function sanitizeCatalogEntry<T extends { config?: unknown }>(entry: T): T {
  return entry.config ? { ...entry, config: sanitizeCatalogConfig(entry.config) } : entry;
}

/**
 * Normalize an admin-supplied catalog config: the retired-action block list is
 * server-owned, so SMM always carries it and any retired product an admin pastes
 * back in is dropped rather than silently persisted.
 */
export function normalizeAdminCatalogConfig(serviceType: string, config: Record<string, unknown>): Record<string, unknown> {
  if (serviceType !== 'SMM') return config;
  const merged: NigerianCatalogConfig = {
    ...asConfig(config),
    blockedProductCodes: Array.from(new Set([
      ...(Array.isArray(asConfig(config).blockedProductCodes) ? asConfig(config).blockedProductCodes!.map((code) => String(code).toUpperCase()) : []),
      ...SMM_RETIRED_ACTIONS,
    ])),
  };
  return sanitizeCatalogConfig(merged) as Record<string, unknown>;
}

/** Complete WMPC specification catalog. Entries are upserted lazily with skipDuplicates. */
export function defaultCatalog() {
  const networks = ['MTN', 'GLO', 'AIRTEL', '9MOBILE'];
  return [
    { service_type: 'AIRTIME', provider: 'SANDBOX', label: 'Airtime Top-up', category: 'telecom', config: configBase('Phone number', { networks, productCodeLabel: 'Network', productCodeRequired: true, products: networks.map(code => ({ code })), minAmount: 50, maxAmount: 1_000_000, coverage: { countries: 170 } }) },
    { service_type: 'DATA', provider: 'SANDBOX', label: 'Data Bundle', category: 'telecom', config: configBase('Phone number', { networks, productCodeLabel: 'Network / plan', productCodeRequired: true, strictProductCodes: false, products: networks.map(code => ({ code })), minAmount: 50 }) },
    { service_type: 'VTU', provider: 'SANDBOX', label: 'VTU', category: 'telecom', config: configBase('Phone number', { networks, productCodeLabel: 'Network', productCodeRequired: true, products: networks.map(code => ({ code })), minAmount: 50 }) },
    { service_type: 'ELECTRICITY', provider: 'SANDBOX', label: 'Electricity Bills', category: 'utilities', config: configBase('Meter number', { billers: [...NIGERIAN_ELECTRICITY_BILLERS], productCodeLabel: 'Distribution company', productCodeRequired: true, products: NIGERIAN_ELECTRICITY_BILLERS.map(code => ({ code })), minAmount: 100, coverage: { states: NIGERIAN_STATES_AND_FCT } }) },
    { service_type: 'WATER', provider: 'SANDBOX', label: 'Water Bills', category: 'utilities', config: configBase('Customer / meter number', { productCodeLabel: 'State water board', productCodeRequired: true, strictProductCodes: false, coverage: { states: NIGERIAN_STATES_AND_FCT } }) },
    { service_type: 'GAS', provider: 'SANDBOX', label: 'Gas & LPG', category: 'utilities', config: configBase('Customer / cylinder number', { productCodeLabel: 'Gas provider', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'CABLE_TV', provider: 'SANDBOX', label: 'Cable TV', category: 'utilities', config: configBase('Smartcard / IUC number', { billers: ['DSTV', 'GOTV', 'STARTIMES', 'SLTV', 'SHOWMAX'], productCodeLabel: 'TV provider / package', productCodeRequired: true, strictProductCodes: false, products: ['DSTV', 'GOTV', 'STARTIMES', 'SLTV', 'SHOWMAX'].map(code => ({ code })) }) },
    { service_type: 'INTERNET', provider: 'SANDBOX', label: 'Internet Plans', category: 'telecom', config: configBase('Account / device number', { providers: ['SPECTRANET', 'SMILE', 'SWIFT', 'STARLINK', 'FIBREONE', 'IPNX', 'TIZETI', 'KONNECT'], productCodeLabel: 'Internet provider / plan', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'EDUCATION', provider: 'SANDBOX', label: 'Education ePINs', category: 'education', config: configBase('Recipient phone / registration number', { productCodeLabel: 'Exam product', productCodeRequired: true, products: ['JAMB_UTME', 'WAEC_RESULT', 'NECO_GCE'].map(code => ({ code })) }) },
    { service_type: 'FLIGHT', provider: 'SANDBOX', label: 'Flight Booking', category: 'travel', config: configBase('Passenger email / booking reference', { productCodeLabel: 'Fare / itinerary code', productCodeRequired: true, strictProductCodes: false, maxAmount: 20_000_000 }) },
    { service_type: 'NIN_BVN', provider: 'SANDBOX', label: 'NIN / BVN Verification', category: 'identity', config: configBase('NIN / BVN', { productCodeLabel: 'Verification type', productCodeRequired: true, products: [{ code: 'NIN' }, { code: 'BVN' }] }) },
    { service_type: 'CAC', provider: 'SANDBOX', label: 'CAC Registration & Verification', category: 'government', config: configBase('Company / application identifier', { productCodeLabel: 'CAC service', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'TRADEMARK', provider: 'SANDBOX', label: 'Trademark Registration & Search', category: 'government', config: configBase('Applicant / mark reference', { productCodeLabel: 'Trademark service', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'BULK_SMS', provider: 'SANDBOX', label: 'Bulk SMS', category: 'communications', config: configBase('Sender ID', { productCodeLabel: 'SMS package', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'SMM', provider: 'SANDBOX', label: 'Social Media Services', category: 'marketing', config: configBase('Profile / content URL', { productCodeLabel: 'Service action', productCodeRequired: true, products: SMM_SERVICE_ACTIONS.map(({ code, label }) => ({ code, label })), blockedProductCodes: [...SMM_RETIRED_ACTIONS] }) },
    { service_type: 'BANK_WITHDRAWAL', provider: 'SANDBOX', label: 'Withdraw to Bank', category: 'financial', config: configBase('Bank account', { productCodeLabel: 'Bank code', productCodeRequired: true, strictProductCodes: false, minAmount: 100 }) },
    { service_type: 'VIRTUAL_NUMBER', provider: 'SANDBOX', label: 'Virtual Phone Number', category: 'communications', config: configBase('Customer account', { productCodeLabel: 'Country / number plan', productCodeRequired: true, strictProductCodes: false, renewalMonthlyAmount: 500 }) },
    { service_type: 'VOIP', provider: 'SANDBOX', label: 'VoIP Calling', category: 'communications', config: configBase('Phone number', { productCodeLabel: 'Calling plan', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'SMS', provider: 'SANDBOX', label: 'SMS Messaging', category: 'communications', config: configBase('Recipient number', { productCodeLabel: 'Message package', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'OTP', provider: 'SANDBOX', label: 'OTP / 2FA Delivery', category: 'communications', config: configBase('Recipient number', { productCodeLabel: 'OTP channel', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'WHATSAPP', provider: 'SANDBOX', label: 'WhatsApp Business Messaging', category: 'communications', config: configBase('Recipient number', { productCodeLabel: 'Template / package', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'EMAIL', provider: 'SANDBOX', label: 'Transactional Email', category: 'communications', config: configBase('Recipient email', { productCodeLabel: 'Email package', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'ESIM', provider: 'SANDBOX', label: 'eSIM & Global Data', category: 'telecom', config: configBase('Recipient email / device EID', { productCodeLabel: 'Country / data plan', productCodeRequired: true, strictProductCodes: false, coverage: { countries: 170 } }) },
    { service_type: 'USAGE_MONITORING', provider: 'SANDBOX', label: 'Usage Monitoring', category: 'communications', config: configBase('Subscription / device identifier', { productCodeLabel: 'Monitoring plan', productCodeRequired: true, strictProductCodes: false }) },
    { service_type: 'INTERNATIONAL_AIRTIME', provider: 'SANDBOX', label: 'International Airtime (170+ countries)', category: 'telecom', config: configBase('Recipient number (+country code)', { productCodeLabel: 'Country / operator', productCodeRequired: false, strictProductCodes: false, minAmount: 1, maxAmount: 500, coverage: { countries: 170 }, currencyHint: 'USD', providers: ['RELOADLY'] }) },
  ];
}

// ---- Catalog ----

export async function listCatalog(opts: { enabledOnly?: boolean } = {}) {
  // Customer catalogue must not advertise unverified or sandbox products.
  if (opts.enabledOnly && !legacyServiceTestMode()) return [];
  await ensureDefaultCatalog();
  // Module 30 — public catalog spans the mall.
  return withTenantContext(nigerianServicePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const entries = await prisma.nigerianServiceCatalog.findMany({
      where: opts.enabledOnly ? { is_enabled: true } : {},
      orderBy: [{ category: 'asc' }, { label: 'asc' }],
    });
    // Legacy rows may still advertise retired actions (e.g. SMM VERIFY); never
    // hand them to the storefront or the admin console.
    return entries.map((entry) => sanitizeCatalogEntry(entry));
  });
}

export async function ensureDefaultCatalog() {
  // Platform catalog: rows are platform-global (tenant_id NULL), so seeding
  // runs under the platform context — a tenant-scoped GUC would make the
  // NULL-tenant insert violate the RLS WITH CHECK (found in the flight
  // booking tests, where purchaseService requires the seeded catalog).
  return withTenantContext(nigerianServicePlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  await prisma.nigerianServiceCatalog.createMany({
    data: defaultCatalog() as never,
    skipDuplicates: true,
  });
  });}

export async function upsertCatalogEntry(adminId: number, input: {
  serviceType: string;
  provider?: string;
  label: string;
  category?: string;
  isEnabled?: boolean;
  priceMarkup?: number;
  config?: Record<string, unknown>;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  const serviceType = validateServiceType(input.serviceType);
  const provider = (input.provider ?? 'SANDBOX').toUpperCase() as ServiceProvider;
  if (!Object.values(ServiceProvider).includes(provider)) {
    throw createError(400, 'INVALID_PROVIDER', `Unsupported service provider: ${input.provider}`);
  }
  const capabilities = providerCapabilities(provider);
  if (capabilities !== '*' && !capabilities.includes(serviceType)) {
    throw createError(400, 'PROVIDER_CAPABILITY_MISMATCH', `${provider} does not support ${serviceType}`);
  }

  // SMM Service Management: retired actions (VERIFY / badge selling) can never be
  // re-introduced through the admin console — the block list is server-owned.
  const config = input.config === undefined ? undefined : normalizeAdminCatalogConfig(serviceType, input.config);

  const saved = await prisma.nigerianServiceCatalog.upsert({
    where: { service_type_provider: { service_type: serviceType, provider } },
    update: {
      label: input.label.trim(),
      category: input.category?.trim() || 'general',
      ...(input.isEnabled !== undefined ? { is_enabled: input.isEnabled } : {}),
      ...(input.priceMarkup !== undefined ? { price_markup: input.priceMarkup } : {}),
      ...(config !== undefined ? { config: config as Prisma.InputJsonValue } : {}),
    },
    create: {
      service_type: serviceType,
      provider,
      label: input.label.trim(),
      category: input.category?.trim() || 'general',
      is_enabled: input.isEnabled ?? true,
      price_markup: input.priceMarkup ?? 0,
      config: (config ?? {}) as Prisma.InputJsonValue,
    },
  });
  await recordAdminAudit(adminId, 'nigerian_service_catalog_upsert', 'nigerian_service_catalog', saved.id, {
    serviceType, provider, enabled: saved.is_enabled, markup: Number(saved.price_markup),
  });
  return saved;
  });}

async function resolveCatalog(input: { catalogId?: number; serviceType: string }) {
  const serviceType = validateServiceType(input.serviceType);
  // Module 30 — catalog lookup is a public/checkout seam. It MUST NOT
  // inherit an enclosing tenant-scoped writer transaction: the catalog is
  // platform-global (tenant_id NULL) and a tenant GUC would hide every row
  // under RLS (found in the flight-booking flow). Fresh transaction, always.
  return withFreshTenantContext(nigerianServicePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const entry = await prisma.nigerianServiceCatalog.findFirst({
      where: {
        ...(input.catalogId ? { id: input.catalogId } : {}),
        service_type: serviceType,
        is_enabled: true,
      },
      orderBy: { id: 'asc' },
    });
    if (!entry) throw createError(404, 'SERVICE_UNAVAILABLE', 'This service is not available');
    return entry;
  });
}

async function resolveAuthoritativeQuote(
  entry: Awaited<ReturnType<typeof resolveCatalog>>,
  input: ProviderQuoteInput,
  enforceConfirmedPrice: boolean,
): Promise<{ quote: ServiceQuote; providerQuote?: ProviderQuote }> {
  const provider = getProvider(entry.provider, entry.service_type);
  const providerQuote = provider.quotePurchase ? await provider.quotePurchase(input) : undefined;
  const config = sanitizeCatalogConfig(entry.config);
  const billingCurrency = (config.billingCurrency ?? input.currency ?? 'NGN').toUpperCase();
  let billingFaceValue = providerQuote?.faceValue ?? input.amount;
  let exchangeRate = 1;
  if (providerQuote && providerQuote.currency.toUpperCase() !== billingCurrency) {
    const { getFxRate } = await import('./localization.service.js');
    exchangeRate = await getFxRate(providerQuote.currency, billingCurrency);
    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0 || exchangeRate === 1) {
      throw createError(503, 'FX_RATE_UNAVAILABLE', `No trusted ${providerQuote.currency}/${billingCurrency} FX rate is configured`);
    }
    billingFaceValue = roundMoney(providerQuote.faceValue * exchangeRate);
  }
  if (providerQuote && enforceConfirmedPrice && input.amount !== undefined && roundMoney(input.amount) !== roundMoney(Number(billingFaceValue))) {
    throw createError(409, 'PRICE_CHANGED', `The authoritative billing price is ${roundMoney(Number(billingFaceValue))} ${billingCurrency}`);
  }
  const quote = quoteServicePurchase({
    serviceType: entry.service_type,
    productCode: providerQuote?.productCode ?? input.productCode,
    amount: billingFaceValue,
    markupPct: Number(entry.price_markup),
    currency: billingCurrency,
    config,
  });
  if (providerQuote) {
    quote.providerAmount = providerQuote.faceValue;
    quote.providerCurrency = providerQuote.currency.toUpperCase();
    quote.exchangeRate = exchangeRate;
  }
  return { quote, providerQuote };
}

export async function getPurchaseQuote(input: {
  catalogId?: number;
  serviceType: string;
  productCode?: string;
  destination?: string;
  amount?: number;
  metadata?: Record<string, unknown>;
}) {
  requireLegacyServiceTestMode();
  if (input.serviceType.trim().toUpperCase() === 'BULK_SMS') throw createError(410, 'LEGACY_BULK_SMS_RETIRED', 'Use the WMPC Bulk SMS workspace; this legacy catalog entry cannot deliver messages.');
  // Module 30 — public quote page. Nested resolveCatalog reuses this tx.
  return withTenantContext(nigerianServicePlatformContext(), async () => {
    const entry = await resolveCatalog(input);
    const resolved = await resolveAuthoritativeQuote(entry, input, false);
    return {
      catalogId: entry.id,
      provider: entry.provider,
      label: entry.label,
      quote: resolved.quote,
      providerDetails: resolved.providerQuote?.details,
    };
  });
}

// The former BULK_SMS provider simulated delivery. Never initiate/resume it,
// but allow an exact, terminal idempotent replay to recover historical results.
// Recompute the old fingerprint from the stored authoritative price snapshot;
// do not contact a provider or charge a wallet during this lookup.
type LegacyOrderView = Awaited<ReturnType<typeof customerOrderView>>;
type LegacyGatewayReplay = { order: LegacyOrderView; payment: { intentId: number; status: PaymentIntent['status']; reference: string; authorizationUrl: string | null }; replay: true };
async function replayRetiredSmsOrder(userId: number, input: ServicePurchaseInput): Promise<LegacyOrderView>;
async function replayRetiredSmsOrder(userId: number, input: ServicePurchaseInput, gateway: string): Promise<LegacyGatewayReplay>;
async function replayRetiredSmsOrder(userId: number, input: ServicePurchaseInput, gateway?: string): Promise<LegacyOrderView | LegacyGatewayReplay> {
  return withTenantContext(getServiceContext('nigerianService.service'), async (tx): Promise<LegacyOrderView | LegacyGatewayReplay> => {
    const key = normalizeIdempotencyKey(input.idempotencyKey);
    const order = await tx.nigerianServiceOrder.findUnique({ where: { user_id_idempotency_key: { user_id: userId, idempotency_key: key } } });
    if (!order || order.service_type !== 'BULK_SMS') throw createError(410, 'LEGACY_BULK_SMS_RETIRED', 'Use the WMPC Bulk SMS workspace; this legacy catalog entry cannot deliver messages.');
    const quote: ServiceQuote = { serviceType: order.service_type, productCode: order.product_code,
      faceValue: Number(order.face_value), chargeAmount: Number(order.amount), currency: order.currency, markupPercent: 0, markupAmount: 0 };
    const metadata = order.metadata as Record<string, unknown> | null;
    const replayInput = gateway ? { ...input, paymentMethod: gateway } : input;
    if ((input.amount !== undefined && roundMoney(input.amount) !== quote.faceValue) ||
        (input.productCode && input.productCode.trim().toUpperCase() !== (quote.productCode ?? '').toUpperCase()) ||
        metadata?.requestFingerprint !== purchaseFingerprint(replayInput, quote)) {
      throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This idempotency key was already used for a different request');
    }
    if (gateway) {
      const intent = order.payment_intent_id ? await tx.paymentIntent.findUnique({ where: { id: order.payment_intent_id } }) : null;
      if (intent && intent.customer_id === userId && ['SUCCEEDED', 'FAILED', 'CANCELLED', 'REFUNDED'].includes(intent.status)) {
        return { order: await customerOrderView(order), payment: { intentId: intent.id, status: intent.status,
          reference: intent.intent_key, authorizationUrl: null }, replay: true as const };
      }
    } else if (['SUCCESS', 'FAILED', 'REFUNDED'].includes(order.status)) {
      return await customerOrderView(order);
    }
    throw createError(410, 'LEGACY_BULK_SMS_RETIRED', 'This incomplete legacy SMS order requires operator reconciliation; no new delivery or charge was attempted.');
  });
}

// ---- Purchase processing ----

export const NIGERIAN_SERVICE_GATEWAYS = ['PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL', 'BLOCKONOMICS'] as const;

export function gatewayServiceIntentKey(orderId: number): string {
  return `NGSVC-PI-${orderId}`;
}

export function gatewayServiceMetadata(orderId: number): Record<string, unknown> {
  return { purpose: 'NIGERIAN_SERVICE', nigerian_service_order_id: orderId };
}

export function isGatewayServiceMetadata(metadata: unknown): metadata is { purpose: 'NIGERIAN_SERVICE'; nigerian_service_order_id: number } {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return false;
  const value = metadata as Record<string, unknown>;
  return value.purpose === 'NIGERIAN_SERVICE' && Number.isInteger(Number(value.nigerian_service_order_id)) && Number(value.nigerian_service_order_id) > 0;
}

export async function createGatewayServiceCheckout(
  userId: number,
  input: ServicePurchaseInput & { gateway: typeof NIGERIAN_SERVICE_GATEWAYS[number] },
) {
  requireLegacyServiceTestMode();
  // The legacy BULK_SMS catalog is sandbox-only and cannot fulfil messages.
  // Do not debit or initialize a payment for simulated delivery; use the SMS workspace.
  if (input.serviceType.trim().toUpperCase() === 'BULK_SMS') {
    return replayRetiredSmsOrder(userId, input, input.gateway);
  }
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  const destination = input.destination.trim();
  if (!destination || destination.length > 255) throw createError(400, 'INVALID_DESTINATION', 'A destination of at most 255 characters is required');
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
  const gateway = input.gateway as GatewayName;
  const entry = await resolveCatalog(input);
  const gatewayInput = { ...input, paymentMethod: gateway };
  const { quote, providerQuote } = await resolveAuthoritativeQuote(entry, {
    serviceType: entry.service_type, productCode: input.productCode, destination,
    amount: input.amount, currency: 'NGN', metadata: input.metadata,
  }, true);
  if (quote.currency !== 'NGN') throw createError(503, 'SERVICE_BILLING_CURRENCY_UNSUPPORTED', 'This service currently requires NGN wallet billing');
  const fulfillmentProvider = getProvider(entry.provider, quote.serviceType);
  const fingerprint = purchaseFingerprint(gatewayInput, quote);

  let order = await prisma.nigerianServiceOrder.findUnique({ where: { user_id_idempotency_key: { user_id: userId, idempotency_key: idempotencyKey } } });
  if (order) {
    const existingFingerprint = (order.metadata as Record<string, unknown> | null)?.requestFingerprint;
    if (existingFingerprint !== fingerprint) throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This idempotency key was already used for a different request');
    if (order.payment_intent_id) {
      const existingIntent = await prisma.paymentIntent.findUnique({ where: { id: order.payment_intent_id } });
      if (existingIntent && !['CREATED', 'PENDING'].includes(existingIntent.status)) {
        return { order: await customerOrderView(order), payment: { intentId: existingIntent.id, status: existingIntent.status, reference: existingIntent.intent_key, authorizationUrl: order.payment_authorization_url }, replay: true };
      }
    }
  }

  if (!(await fulfillmentProvider.isConfigured())) throw createError(503, 'PROVIDER_NOT_CONFIGURED', `${entry.provider} is not configured; no payment was initialized`);
  const validation: PurchaseInput = {
    orderId: order?.id ?? 0, requestId: idempotencyKey, requestedAt: order?.created_at ?? new Date(),
    serviceType: quote.serviceType, destination, productCode: quote.productCode ?? undefined,
    amount: providerQuote?.faceValue ?? quote.faceValue, currency: providerQuote?.currency ?? quote.currency,
    units: input.units, metadata: input.metadata,
  };
  fulfillmentProvider.validatePurchase?.(validation);
  await fulfillmentProvider.preflightPurchase?.(validation);

  if (!order) {
    try {
      order = await prisma.nigerianServiceOrder.create({
        data: withTenantId({
          user_id: userId, service_type: quote.serviceType, provider: entry.provider, catalog_id: entry.id,
          destination: maskServiceDestination(quote.serviceType, destination), product_code: quote.productCode,
          face_value: quote.faceValue, amount: quote.chargeAmount, currency: quote.currency,
          provider_amount: providerQuote?.faceValue, provider_currency: providerQuote?.currency.toUpperCase(), exchange_rate: quote.exchangeRate,
          payment_method: gateway, payment_status: 'PENDING', idempotency_key: idempotencyKey,
          checkout_payload: await encryptCheckoutPayload({ destination, metadata: input.metadata }), units: input.units, status: 'PENDING',
          metadata: { ...(safeMetadata(input.metadata) as Record<string, unknown>), requestFingerprint: fingerprint, markupPercent: quote.markupPercent, markupAmount: quote.markupAmount } as Prisma.InputJsonValue,
        }),
      });
      await log(order.id, 'info', `Gateway checkout created via ${gateway}`, order.tenant_id);
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      order = await prisma.nigerianServiceOrder.findUnique({ where: { user_id_idempotency_key: { user_id: userId, idempotency_key: idempotencyKey } } });
      if (!order) throw error;
      const racedFingerprint = (order.metadata as Record<string, unknown> | null)?.requestFingerprint;
      if (racedFingerprint !== fingerprint) throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This idempotency key was concurrently used for a different request');
    }
  }

  const intentKey = gatewayServiceIntentKey(order.id);
  const { createPaymentIntent } = await import('./paymentIntentEngine.service.js');
  let intent = await prisma.paymentIntent.findUnique({ where: { intent_key: intentKey } });
  if (!intent) {
    try {
      intent = await createPaymentIntent({
        intentKey, tenantId: order.tenant_id ?? undefined, customerId: userId,
        productType: 'NIGERIAN_SERVICE', amount: Number(order.amount), currency: order.currency,
        paymentMethod: 'card', customerCountry: 'NG', metadata: gatewayServiceMetadata(order.id),
      });
    } catch (error) {
      if ((error as { code?: string }).code !== 'DUPLICATE_INTENT') throw error;
      intent = await prisma.paymentIntent.findUnique({ where: { intent_key: intentKey } });
      if (!intent) throw error;
    }
  }
  order = await prisma.nigerianServiceOrder.update({
    where: { id: order.id }, data: { payment_intent_id: intent.id, payment_reference: intent.intent_key, payment_status: intent.status },
  });

  const customer = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!customer?.email) throw createError(400, 'EMAIL_REQUIRED', 'A verified account email is required for gateway checkout');
  const { executePaymentIntent } = await import('./paymentExecution.service.js');
  const payment = await executePaymentIntent(intent.id, { email: customer.email, needsSettlement: false, preferredProvider: gateway });
  const paymentStatus = payment.mode === 'SANDBOX' && payment.status === 'SUCCEEDED' ? 'SANDBOX_SUCCEEDED' : payment.status;
  const rawAuthorizationUrl = 'authorizationUrl' in payment ? payment.authorizationUrl : null;
  const authorizationUrl = rawAuthorizationUrl && /^https:\/\//i.test(rawAuthorizationUrl) ? rawAuthorizationUrl : null;
  order = await prisma.nigerianServiceOrder.update({
    where: { id: order.id },
    data: { payment_status: paymentStatus, payment_reference: payment.reference, payment_authorization_url: authorizationUrl ?? null },
  });
  return { order: await customerOrderView(order), payment };
  });}

export async function purchaseService(userId: number, input: ServicePurchaseInput) {
  requireLegacyServiceTestMode();
  if (input.serviceType.trim().toUpperCase() === 'BULK_SMS') {
    return replayRetiredSmsOrder(userId, input);
  }
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  const destination = input.destination.trim();
  if (!destination || destination.length > 255) {
    throw createError(400, 'INVALID_DESTINATION', 'A destination of at most 255 characters is required');
  }
  const paymentMethod = (input.paymentMethod ?? 'WALLET').toUpperCase();
  if (paymentMethod !== 'WALLET') {
    throw createError(400, 'PAYMENT_METHOD_UNAVAILABLE', 'This transaction endpoint currently accepts WALLET; initialize gateway payment through the WMPC payment-intent flow');
  }
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
  const entry = await resolveCatalog(input);
  const { quote, providerQuote } = await resolveAuthoritativeQuote(entry, {
    serviceType: entry.service_type,
    productCode: input.productCode,
    destination,
    amount: input.amount,
    currency: 'NGN',
    metadata: input.metadata,
  }, true);
  if (quote.currency !== 'NGN') throw createError(503, 'SERVICE_BILLING_CURRENCY_UNSUPPORTED', 'This service currently requires NGN wallet billing');
  const fulfillmentProvider = getProvider(entry.provider, quote.serviceType);
  const fingerprint = purchaseFingerprint(input, quote);

  let order = await prisma.nigerianServiceOrder.findUnique({
    where: { user_id_idempotency_key: { user_id: userId, idempotency_key: idempotencyKey } },
  });
  if (order) {
    const existingFingerprint = (order.metadata as Record<string, unknown> | null)?.requestFingerprint;
    if (existingFingerprint !== fingerprint) {
      throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This idempotency key was already used for a different request');
    }
    if (['SUCCESS', 'FAILED', 'REFUNDED'].includes(order.status) || (order.status === 'PROCESSING' && order.external_ref)) return customerOrderView(order);
  }

  // Only new/incomplete requests touch provider configuration or verification.
  // A replay of an already-terminal idempotent request must remain available
  // even when the external provider is temporarily down.
  if (!(await fulfillmentProvider.isConfigured())) {
    throw createError(503, 'PROVIDER_NOT_CONFIGURED', `${entry.provider} is not configured; no wallet debit was attempted`);
  }
  const providerValidationInput: PurchaseInput = {
    orderId: order?.id ?? 0,
    requestId: order ? `NGSVC-${order.id}` : idempotencyKey,
    requestedAt: order?.created_at ?? new Date(),
    serviceType: quote.serviceType,
    destination,
    productCode: quote.productCode ?? undefined,
    amount: quote.faceValue,
    currency: quote.currency,
    units: input.units,
    metadata: input.metadata,
  };
  fulfillmentProvider.validatePurchase?.(providerValidationInput);
  await fulfillmentProvider.preflightPurchase?.(providerValidationInput);

  if (!order) {
    try {
      order = await prisma.nigerianServiceOrder.create({
        data: withTenantId({
          user_id: userId,
          service_type: quote.serviceType,
          provider: entry.provider,
          catalog_id: entry.id,
          destination: maskServiceDestination(quote.serviceType, destination),
          product_code: quote.productCode,
          face_value: quote.faceValue,
          amount: quote.chargeAmount,
          currency: quote.currency,
          provider_amount: providerQuote?.faceValue,
          provider_currency: providerQuote?.currency.toUpperCase(),
          exchange_rate: quote.exchangeRate,
          payment_method: paymentMethod,
          idempotency_key: idempotencyKey,
          checkout_payload: await encryptCheckoutPayload({ destination, metadata: input.metadata }),
          units: input.units,
          status: 'PENDING',
          metadata: {
            ...(safeMetadata(input.metadata) as Record<string, unknown>),
            requestFingerprint: fingerprint,
            markupPercent: quote.markupPercent,
            markupAmount: quote.markupAmount,
          } as Prisma.InputJsonValue,
        }),
      });
      await log(order.id, 'info', `Order accepted for ${quote.serviceType}`, order.tenant_id);
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      order = await prisma.nigerianServiceOrder.findUnique({
        where: { user_id_idempotency_key: { user_id: userId, idempotency_key: idempotencyKey } },
      });
      if (!order) throw error;
      const existingFingerprint = (order.metadata as Record<string, unknown> | null)?.requestFingerprint;
      if (existingFingerprint !== fingerprint) {
        throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This idempotency key was already used for a different request');
      }
    }
  }

  return processPaidServiceOrder(order, fulfillmentProvider, { destination, metadata: input.metadata });
  });}


async function processPaidServiceOrder(
  initialOrder: NigerianServiceOrder,
  fulfillmentProvider: Provider,
  payload: StoredCheckoutPayload,
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  let order = initialOrder;
  const userId = order.user_id;
  const destination = payload.destination;
  // A deterministic wallet reference makes a replay an exact no-op. PENDING
  // means charge has not been durably acknowledged; INITIATED means charged.
  if (order.status === 'PENDING') {
    try {
      const { payServiceWithWallet } = await import('./wallet.service.js');
      const paid = await payServiceWithWallet(userId, order.id, Number(order.amount), `Service: ${order.service_type}`);
      await prisma.nigerianServiceOrder.updateMany({
        where: { id: order.id, status: 'PENDING' },
        data: { status: 'INITIATED' },
      });
      await log(order.id, 'info', `Wallet charged ${order.currency} ${Number(order.amount).toFixed(2)}${paid.idempotentReplay ? ' (idempotent replay)' : ''}`, order.tenant_id);
      order = await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: order.id } });
    } catch (error) {
      // A concurrent replay can lose the unique-ledger race after another
      // request charged successfully. Re-read before declaring failure.
      const replayed = await prisma.walletLedger.findUnique({ where: { reference: `NGSVC-${order.id}` } });
      if (replayed) {
        await prisma.nigerianServiceOrder.updateMany({ where: { id: order.id, status: 'PENDING' }, data: { status: 'INITIATED' } });
        order = await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: order.id } });
      } else {
        await prisma.nigerianServiceOrder.updateMany({ where: { id: order.id, status: 'PENDING' }, data: { status: 'FAILED', error: 'WALLET_DEBIT_FAILED' } });
        await log(order.id, 'error', 'Wallet debit failed', order.tenant_id);
        throw error;
      }
    }
  }

  // One request wins INITIATED → PROCESSING. A replay of a crash after the
  // claim but before the provider response may safely retry because requestId
  // is deterministic and is part of the provider adapter contract.
  if (order.status === 'INITIATED') {
    const claimed = await prisma.nigerianServiceOrder.updateMany({
      where: { id: order.id, status: 'INITIATED' },
      data: { status: 'PROCESSING' },
    });
    if (claimed.count === 0) {
      return customerOrderView(await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: order.id } }));
    }
    order = await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: order.id } });
  } else if (order.status !== 'PROCESSING' || order.external_ref) {
    return customerOrderView(order);
  }

  const providerInput: PurchaseInput = {
    orderId: order.id,
    requestId: `NGSVC-${order.id}`,
    requestedAt: order.created_at,
    serviceType: order.service_type,
    destination,
    productCode: order.product_code ?? undefined,
    amount: Number(order.provider_amount ?? order.face_value),
    currency: order.provider_currency ?? order.currency,
    units: order.units ?? undefined,
    metadata: payload.metadata,
  };

  let result;
  // Latency is measured around the adapter call and persisted with the
  // (redacted) provider response, so the health rollup has a real number to
  // average instead of inferring it from fulfilment time.
  const startedAt = Date.now();
  try {
    result = await fulfillmentProvider.purchase(providerInput);
  } catch (error) {
    await recordProviderLatency(order.id, Date.now() - startedAt, classifyProviderError(error));
    const refunded = await refundWallet(userId, Number(order.amount), order.id, 'provider_error', order.tenant_id);
    await prisma.nigerianServiceOrder.update({
      where: { id: order.id },
      data: { error: refunded ? 'PROVIDER_ERROR_REFUNDED' : 'PROVIDER_ERROR_REFUND_PENDING' },
    });
    await log(order.id, 'error', `Provider ${order.provider} request failed`, order.tenant_id);
    throw createError(502, 'PROVIDER_ERROR', refunded
      ? 'Service provider error; wallet refund completed'
      : 'Service provider error; automatic refund requires reconciliation');
  }

  const providerResponse = {
    ...(redactProviderPayload(result.raw ?? {}) as Record<string, unknown>),
    _latencyMs: Date.now() - startedAt,
  } as Prisma.InputJsonValue;
  const fulfillmentData = await encryptFulfillment(result.fulfillment);
  if (result.status === 'FAILED') {
    const refundCompleted = await refundWallet(userId, Number(order.amount), order.id, 'provider_failed', order.tenant_id);
    const refunded = await prisma.nigerianServiceOrder.update({
      where: { id: order.id },
      data: {
        external_ref: result.externalRef ?? null,
        provider_response: providerResponse,
        error: refundCompleted ? (result.message || 'FAILED_REFUNDED') : 'PROVIDER_FAILED_REFUND_PENDING',
      },
    });
    await log(order.id, 'error', `Provider ${order.provider}: FAILED`, order.tenant_id);
    return customerOrderView(refunded);
  }

  const updated = await prisma.nigerianServiceOrder.update({
    where: { id: order.id },
    data: {
      status: result.status,
      external_ref: result.externalRef ?? null,
      provider_response: providerResponse,
      ...(fulfillmentData ? { fulfillment_data: fulfillmentData } : {}),
      ...(['VIRTUAL_NUMBER', 'ESIM'].includes(order.service_type) && result.status === 'SUCCESS' ? { resource_status: 'ACTIVE' } : {}),
      ...(result.status === 'PROCESSING' ? { next_reconciliation_at: new Date(Date.now() + serviceReconciliationBackoff(0)), reconciliation_error: result.raw?.transportUncertain === true ? (result.message ?? 'Provider outcome uncertain') : null } : {}),
      error: null,
      ...(result.status === 'SUCCESS' ? { fulfilled_at: new Date(), next_reconciliation_at: null } : {}),
    },
  });
  await log(order.id, 'info', `Provider ${order.provider}: ${result.status}`, order.tenant_id);
  return customerOrderView(updated);
  });}

export async function resumeGatewayServiceAfterWalletCredit(
  userId: number,
  serviceOrderId: number,
  paymentTransactionId: number,
  paymentReference: string,
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  let order = await prisma.nigerianServiceOrder.findUnique({ where: { id: serviceOrderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Service order not found');
  if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Gateway transaction does not belong to this service customer');
  if (!order.payment_intent_id || order.payment_reference !== paymentReference) throw createError(409, 'PAYMENT_LINK_MISMATCH', 'Service order is not linked to this payment reference');
  if (['SUCCESS', 'REFUNDED'].includes(order.status)) return customerOrderView(order);
  if (order.service_type === 'BULK_SMS') throw createError(410, 'LEGACY_BULK_SMS_RETIRED', 'Legacy SMS fulfillment is retired; any verified gateway credit remains in the wallet for reconciliation.');
  if (order.status === 'PROCESSING' && order.external_ref) return customerOrderView(order);

  const [intent, transaction, walletCredit] = await Promise.all([
    prisma.paymentIntent.findUnique({ where: { id: order.payment_intent_id } }),
    prisma.paymentTransaction.findUnique({ where: { id: paymentTransactionId } }),
    prisma.walletLedger.findUnique({ where: { reference: paymentReference } }),
  ]);
  if (!intent || intent.status !== 'SUCCEEDED') throw createError(409, 'PAYMENT_NOT_CONFIRMED', 'Payment intent is not authoritatively succeeded');
  if (!transaction || transaction.status !== 'SUCCESS' || transaction.user_id !== userId || transaction.gateway_reference !== paymentReference) throw createError(409, 'PAYMENT_TRANSACTION_NOT_CONFIRMED', 'Gateway transaction is not authoritatively settled');
  if (!walletCredit || walletCredit.type !== 'CREDIT' || walletCredit.status !== 'COMPLETED') throw createError(409, 'WALLET_CREDIT_NOT_CONFIRMED', 'Verified gateway funds have not landed in the wallet ledger');
  if (!isGatewayServiceMetadata(transaction.metadata) || transaction.metadata.nigerian_service_order_id !== serviceOrderId) throw createError(409, 'PAYMENT_METADATA_MISMATCH', 'Gateway metadata does not identify this service order');

  // Payment is already credited to the wallet; never start unverified fulfilment.
  requireLegacyServiceTestMode();
  const payload = await decryptCheckoutPayload(order);
  const fulfillmentProvider = getProvider(order.provider, order.service_type);
  if (!(await fulfillmentProvider.isConfigured())) throw createError(503, 'PROVIDER_NOT_CONFIGURED', `${order.provider} is not configured; verified funds remain in the customer wallet`);
  const validation: PurchaseInput = {
    orderId: order.id, requestId: `NGSVC-${order.id}`, requestedAt: order.created_at,
    serviceType: order.service_type, destination: payload.destination,
    productCode: order.product_code ?? undefined,
    amount: Number(order.provider_amount ?? order.face_value), currency: order.provider_currency ?? order.currency,
    units: order.units ?? undefined, metadata: payload.metadata,
  };
  fulfillmentProvider.validatePurchase?.(validation);
  await fulfillmentProvider.preflightPurchase?.(validation);
  order = await prisma.nigerianServiceOrder.update({
    where: { id: order.id },
    data: { payment_status: 'SUCCEEDED', payment_transaction_id: transaction.id, error: null },
  });
  await log(order.id, 'info', `Gateway ${transaction.gateway} payment settled; service fulfilment resumed`, order.tenant_id);
  return processPaidServiceOrder(order, fulfillmentProvider, payload);
  });}

export async function resumeMyGatewayService(userId: number, serviceOrderId: number) {
  // Module 30 — the user's OWN order under the user's OWN tenant.
  const { order, transaction } = await withTenantContext(nigerianServiceUserContext(await resolveNigerianServiceUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const order = await prisma.nigerianServiceOrder.findUnique({ where: { id: serviceOrderId } });
    if (!order) throw createError(404, 'NOT_FOUND', 'Service order not found');
    if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
    if (order.service_type === 'BULK_SMS') throw createError(410, 'LEGACY_BULK_SMS_RETIRED', 'Legacy SMS fulfillment is retired; contact support for reconciliation.');
    if (!order.payment_reference) throw createError(409, 'PAYMENT_REFERENCE_MISSING', 'Order has no gateway payment reference');
    const transaction = await prisma.paymentTransaction.findFirst({ where: { gateway_reference: order.payment_reference, user_id: userId } });
    if (!transaction) throw createError(409, 'PAYMENT_TRANSACTION_MISSING', 'Verified payment transaction has not arrived yet');
    return { order, transaction };
  });
  // Narrowing inside the GUC callback is lost at this scope — re-guard
  // explicitly (defense in depth; the row was already validated above).
  const paymentReference = order.payment_reference;
  if (!paymentReference) throw createError(409, 'PAYMENT_REFERENCE_MISSING', 'Order has no gateway payment reference');
  return resumeGatewayServiceAfterWalletCredit(userId, serviceOrderId, transaction.id, paymentReference);
}

export async function markGatewayServicePaymentFailed(paymentIntentId: number, reason: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.nigerianServiceOrder.updateMany({
    where: { payment_intent_id: paymentIntentId, status: 'PENDING' },
    data: { payment_status: 'FAILED', error: reason },
  });
  });}

export async function confirmGatewayServicePayment(userId: number, serviceOrderId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.nigerianServiceOrder.findUnique({ where: { id: serviceOrderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Service order not found');
  if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  if (order.service_type === 'BULK_SMS') throw createError(410, 'LEGACY_BULK_SMS_RETIRED', 'Legacy SMS checkout is retired; contact support for payment reconciliation.');
  if (!order.payment_intent_id) throw createError(409, 'PAYMENT_INTENT_MISSING', 'Order has no payment intent');
  const { confirmPaymentIntent } = await import('./paymentExecution.service.js');
  const confirmation = await confirmPaymentIntent(order.payment_intent_id);
  const paymentStatus = confirmation.mode === 'SANDBOX' && confirmation.status === 'SUCCEEDED' ? 'SANDBOX_SUCCEEDED' : confirmation.status;
  const updated = await prisma.nigerianServiceOrder.update({ where: { id: order.id }, data: { payment_status: paymentStatus } });
  return { confirmation, order: await customerOrderView(updated) };
  });}

export function canRefundServiceOrder(status: string): boolean {
  return status === 'INITIATED' || status === 'PROCESSING';
}

export function serviceRefundReference(orderId: number): string {
  return `NGREFUND-${orderId}`;
}

async function refundWallet(userId: number, amount: number, orderId: number, reason: string, tenantId?: number | null): Promise<boolean> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  try {
    const reference = serviceRefundReference(orderId);
    const wallet = await prisma.wallet.findUnique({ where: { user_id: userId } });
    if (!wallet) return false;
    const { creditWalletInTx } = await import('./wallet.service.js');
    const refunded = await (async (tx) => {
      const claimed = await tx.nigerianServiceOrder.updateMany({
        where: { id: orderId, status: { in: ['INITIATED', 'PROCESSING'] } },
        data: { status: 'REFUNDED', error: reason, refunded_at: new Date() },
      });
      if (claimed.count === 0) return false;
      await creditWalletInTx(tx, wallet.id, amount, reference, {
        category: 'REFUND',
        description: `Service refund (${reason})`,
        relatedEntity: 'nigerian_service_order',
        relatedEntityId: orderId,
        metadata: { contra: 'platform_service_revenue_voided' },
      });
      return true;
    })(dbtx);
    if (refunded) await log(orderId, 'info', `Wallet refund completed (${reference})`, tenantId);
    return refunded;
  } catch {
    await log(orderId, 'error', 'Wallet refund failed; manual reconciliation required', tenantId);
    return false;
  }
  });}

export function serviceReconciliationBackoff(attempt: number): number {
  const schedule = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000, 24 * 60 * 60_000];
  return schedule[Math.min(Math.max(0, attempt), schedule.length - 1)];
}

async function applyProviderResultToOrder(order: NigerianServiceOrder, result: ProviderResult, source: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  if (['SUCCESS', 'REFUNDED', 'FAILED'].includes(order.status)) return customerOrderView(order);
  if (order.provider === 'SANDBOX' && !legacyServiceTestMode()) throw createError(409, 'SANDBOX_RECONCILIATION_REQUIRED', 'Simulated results cannot settle an order; contact support for manual reconciliation.');
  if (order.service_type === 'BULK_SMS') throw createError(410, 'LEGACY_BULK_SMS_RETIRED', 'Incomplete legacy SMS orders require manual reconciliation.');
  const now = new Date();
  // No latency stamp here: this is the reconciliation path applying a status
  // fetched elsewhere, not a measured outbound call.
  const providerResponse = redactProviderPayload(result.raw ?? {}) as Prisma.InputJsonValue;
  const fulfillmentData = await encryptFulfillment(result.fulfillment);
  if (result.status === 'SUCCESS') {
    await log(order.id, 'info', `Provider status SUCCESS via ${source}`, order.tenant_id);
    await prisma.nigerianServiceOrder.updateMany({
      where: { id: order.id, status: { in: ['INITIATED', 'PROCESSING'] } },
      data: {
        status: 'SUCCESS', error: null, provider_response: providerResponse,
        ...(fulfillmentData ? { fulfillment_data: fulfillmentData } : {}),
        ...(['VIRTUAL_NUMBER', 'ESIM'].includes(order.service_type) ? { resource_status: 'ACTIVE' } : {}),
        fulfilled_at: now, last_reconciled_at: now, next_reconciliation_at: null, reconciliation_error: null,
      },
    });
    return customerOrderView(await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: order.id } }));
  }
  if (result.status === 'FAILED') {
    const refunded = await refundWallet(order.user_id, Number(order.amount), order.id, `provider_failed_${source}`, order.tenant_id);
    if (!refunded) {
      await prisma.nigerianServiceOrder.updateMany({
        where: { id: order.id, status: { in: ['INITIATED', 'PROCESSING'] } },
        data: { reconciliation_error: 'Provider failed but automatic wallet refund requires manual reconciliation', next_reconciliation_at: new Date(now.getTime() + serviceReconciliationBackoff(5)), last_reconciled_at: now },
      });
    }
    await prisma.nigerianServiceOrder.updateMany({
      where: { id: order.id, status: 'REFUNDED' },
      data: { error: result.message ?? 'FAILED', provider_response: providerResponse, last_reconciled_at: now, next_reconciliation_at: null, reconciliation_error: null },
    });
    return customerOrderView(await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: order.id } }));
  }
  const attempts = order.reconciliation_attempts + 1;
  const uncertain = result.raw?.transportUncertain === true || String(result.externalRef ?? order.external_ref ?? '').includes('UNCERTAIN');
  await prisma.nigerianServiceOrder.updateMany({
    where: { id: order.id, status: { in: ['INITIATED', 'PROCESSING'] } },
    data: {
      provider_response: providerResponse, reconciliation_attempts: attempts,
      last_reconciled_at: now, next_reconciliation_at: new Date(now.getTime() + serviceReconciliationBackoff(attempts - 1)),
      reconciliation_error: uncertain ? (result.message ?? 'Provider outcome uncertain') : null,
    },
  });
  return customerOrderView(await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: order.id } }));
  });}

export async function applyProviderWebhookResult(provider: string, externalRef: string, result: ProviderResult, source = 'webhook') {
  // Module 30 — webhook lookup by provider ref (the ref is the credential).
  const order = await withTenantContext(nigerianServicePlatformContext(), async (dbtx) =>
    dbtx.nigerianServiceOrder.findFirst({ where: { provider: provider as ServiceProvider, external_ref: externalRef } }),
  );
  if (!order) throw createError(404, 'SERVICE_ORDER_NOT_FOUND', `No ${provider} service order matches ${externalRef}`);
  return applyProviderResultToOrder(order, result, source);
}

export async function pollOrderStatus(orderId: number, userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Order not found');
  if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  if (order.service_type === 'BULK_SMS' && ['PROCESSING', 'INITIATED'].includes(order.status)) {
    throw createError(410, 'LEGACY_BULK_SMS_RETIRED', 'Incomplete legacy SMS orders require manual reconciliation.');
  }
  if (!order.external_ref || !['PROCESSING', 'INITIATED'].includes(order.status)) return customerOrderView(order);

  try {
    const result = await getProvider(order.provider, order.service_type).checkStatus(order.external_ref, { serviceType: order.service_type, orderId });
    return applyProviderResultToOrder(order, result, 'poll');
  } catch (error) {
    const attempts = order.reconciliation_attempts + 1; const now = new Date();
    await prisma.nigerianServiceOrder.update({
      where: { id: order.id },
      data: { reconciliation_attempts: attempts, last_reconciled_at: now, next_reconciliation_at: new Date(now.getTime() + serviceReconciliationBackoff(attempts - 1)), reconciliation_error: error instanceof Error ? error.message : 'provider status error' },
    });
    await log(orderId, 'warn', `Provider ${order.provider} status check failed`, order.tenant_id);
    throw createError(502, 'PROVIDER_STATUS_ERROR', 'Unable to check provider status; no financial state was changed');
  }
  });}

export async function runServiceReconciliationSweep(input: { limit?: number; now?: Date } = {}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  const now = input.now ?? new Date(); const limit = Math.max(1, Math.min(200, input.limit ?? 50));
  const orders = await prisma.nigerianServiceOrder.findMany({
    where: {
      status: { in: ['INITIATED', 'PROCESSING'] }, external_ref: { not: null }, service_type: { not: 'BULK_SMS' },
      OR: [{ next_reconciliation_at: null }, { next_reconciliation_at: { lte: now } }],
    },
    orderBy: { updated_at: 'asc' }, take: limit,
  });
  const outcomes: Array<{ orderId: number; ok: boolean; status?: string; error?: string }> = [];
  for (const order of orders) {
    try {
      const result = await getProvider(order.provider, order.service_type).checkStatus(order.external_ref!, { serviceType: order.service_type, orderId: order.id });
      await applyProviderResultToOrder(order, result, 'scheduled_reconciliation');
      outcomes.push({ orderId: order.id, ok: true, status: result.status });
    } catch (error) {
      const attempts = order.reconciliation_attempts + 1;
      await prisma.nigerianServiceOrder.update({
        where: { id: order.id },
        data: { reconciliation_attempts: attempts, last_reconciled_at: now, next_reconciliation_at: new Date(now.getTime() + serviceReconciliationBackoff(attempts - 1)), reconciliation_error: error instanceof Error ? error.message : 'reconciliation failed' },
      }).catch(() => undefined);
      outcomes.push({ orderId: order.id, ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { processed: outcomes.length, succeeded: outcomes.filter(item => item.ok && item.status === 'SUCCESS').length, failed: outcomes.filter(item => item.ok && item.status === 'FAILED').length, pending: outcomes.filter(item => item.ok && item.status === 'PROCESSING').length, errors: outcomes.filter(item => !item.ok).length, outcomes };
  });}

export async function serviceReconciliationDashboard() {
  // Module 30 — admin reconciliation console is platform-wide.
  return withTenantContext(nigerianServicePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const [byStatus, due, errors, oldest] = await Promise.all([
      prisma.nigerianServiceOrder.groupBy({ by: ['status'], _count: true }),
      prisma.nigerianServiceOrder.count({ where: { status: { in: ['INITIATED', 'PROCESSING'] }, OR: [{ next_reconciliation_at: null }, { next_reconciliation_at: { lte: new Date() } }] } }),
      prisma.nigerianServiceOrder.count({ where: { reconciliation_error: { not: null }, status: { in: ['INITIATED', 'PROCESSING'] } } }),
      prisma.nigerianServiceOrder.findMany({ where: { status: { in: ['INITIATED', 'PROCESSING'] } }, orderBy: { created_at: 'asc' }, take: 20 }),
    ]);
    return { byStatus, due, errors, oldest };
  });
}

export async function listMyOrders(userId: number) {
  // Module 30 — the user's OWN service orders under the user's OWN tenant.
  return withTenantContext(nigerianServiceUserContext(await resolveNigerianServiceUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const orders = await prisma.nigerianServiceOrder.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: 100 });
    return Promise.all(orders.map(customerOrderView));
  });
}

export async function verifyServiceOtp(userId: number, orderId: number, code: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Service order not found');
  if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  if (order.service_type !== 'OTP') throw createError(400, 'NOT_OTP_ORDER', 'This order is not an OTP verification');
  if (order.provider === 'SANDBOX' && !legacyServiceTestMode()) throw createError(409, 'SANDBOX_RECONCILIATION_REQUIRED', 'Sandbox OTPs cannot verify a real challenge.');
  requireProviderOperation(order.provider, 'OTP_VERIFY');
  if (order.status === 'SUCCESS') return { approved: true, order: await customerOrderView(order), replay: true };
  if (order.status !== 'PROCESSING' && order.status !== 'INITIATED') throw createError(409, 'OTP_NOT_ACTIVE', `OTP cannot be checked while order is ${order.status}`);

  let checked: { approved: boolean; response: Record<string, unknown> };
  if (order.provider === 'TWILIO') {
    const { checkTwilioOtp } = await import('./nigeria-providers/twilio.provider.js');
    checked = await checkTwilioOtp(order.destination, code);
  } else if (order.provider === 'VONAGE') {
    if (!order.external_ref) throw createError(409, 'OTP_REFERENCE_MISSING', 'Vonage verification reference is missing');
    const { checkVonageOtp } = await import('./nigeria-providers/vonage.provider.js');
    checked = await checkVonageOtp(order.external_ref, code);
  } else if (order.provider === 'HEROSMS') {
    if (!order.external_ref) throw createError(409, 'OTP_REFERENCE_MISSING', 'HeroSMS activation reference is missing');
    const { checkHerosmsOtp } = await import('./nigeria-providers/herosms.provider.js');
    checked = await checkHerosmsOtp(order.external_ref, code);
  } else if (order.provider === 'SANDBOX') {
    // SANDBOX advertises every service, so a SANDBOX OTP order is reachable and
    // payable. Without this branch it hit 501 and the paid order was stranded.
    const { checkSandboxOtp } = await import('./nigeria-providers/sandbox.provider.js');
    checked = await checkSandboxOtp(order.destination, code);
  } else {
    throw createError(422, 'PROVIDER_CAPABILITY_UNAVAILABLE', `${order.provider} cannot verify OTP orders`);
  }
  if (!checked.approved) return { approved: false, order: await customerOrderView(order) };
  const updated = await prisma.nigerianServiceOrder.update({
    where: { id: orderId },
    data: { status: 'SUCCESS', fulfilled_at: new Date(), error: null, provider_response: redactProviderPayload(checked.response) as Prisma.InputJsonValue },
  });
  await log(orderId, 'info', `OTP approved by ${order.provider}`, order.tenant_id);
  return { approved: true, order: await customerOrderView(updated) };
  });}

export async function searchCommunicationNumbers(input: { provider: string; country: string; type?: string; contains?: string; features?: string; limit?: number }) {
  requireLegacyServiceTestMode();
  if (input.provider === 'TWILIO') {
    const { searchTwilioNumbers } = await import('./nigeria-providers/twilio.provider.js');
    const allowed = ['Local', 'Mobile', 'TollFree'];
    const type = input.type && allowed.includes(input.type) ? input.type as 'Local' | 'Mobile' | 'TollFree' : undefined;
    return searchTwilioNumbers({ ...input, type });
  }
  if (input.provider === 'VONAGE') {
    const { searchVonageNumbers } = await import('./nigeria-providers/vonage.provider.js');
    const allowed = ['landline', 'mobile-lvn', 'landline-toll-free'];
    const type = input.type && allowed.includes(input.type) ? input.type as 'landline' | 'mobile-lvn' | 'landline-toll-free' : undefined;
    return searchVonageNumbers({ country: input.country, type, features: input.features, pattern: input.contains, limit: input.limit });
  }
  if (input.provider === 'HEROSMS') {
    const { searchHerosmsNumbers } = await import('./nigeria-providers/herosms.provider.js');
    const allowed = ['sms', 'call'];
    const verificationType = input.type && allowed.includes(input.type.toLowerCase()) ? input.type.toLowerCase() : undefined;
    // `contains` carries an optional comma-separated HeroSMS service-code filter (tg,wa,…).
    return searchHerosmsNumbers({ country: input.country, verificationType, services: input.contains, limit: input.limit });
  }
  if (input.provider === 'SANDBOX') {
    // SANDBOX advertises every service and the catalog seeds a SANDBOX
    // VIRTUAL_NUMBER row, so a sandbox number is purchasable and releasable —
    // but this lookup used to 501, leaving the middle of that journey
    // unreachable without live Twilio/Vonage credentials.
    const { searchSandboxNumbers } = await import('./nigeria-providers/sandbox.provider.js');
    return searchSandboxNumbers({ country: input.country, type: input.type, contains: input.contains, limit: input.limit });
  }
  throw createError(422, 'PROVIDER_CAPABILITY_UNAVAILABLE', `${input.provider} does not support number search`);
}

export async function listEsimPackages(input: { provider: string; country?: string; limit?: number }) {
  requireLegacyServiceTestMode();
  if (input.provider === 'AIRALO') {
    const { listAiraloPackages } = await import('./nigeria-providers/airalo.provider.js');
    return listAiraloPackages({ country: input.country, limit: input.limit });
  }
  if (input.provider === 'TRUPHONE') {
    const { listTruphonePackages } = await import('./nigeria-providers/truphone.provider.js');
    return listTruphonePackages({ limit: input.limit });
  }
  if (input.provider === 'SANDBOX') {
    // The catalog seeds a SANDBOX ESIM row and both fulfilment and usage have
    // SANDBOX branches, but discovery — which supplies the productCode a
    // purchase requires — used to 400 here, leaving the sandbox eSIM journey
    // unreachable in the middle without live Airalo/1GLOBAL credentials.
    const { listSandboxEsimPackages } = await import('./nigeria-providers/sandbox.provider.js');
    return listSandboxEsimPackages({ country: input.country, limit: input.limit });
  }
  throw createError(422, 'PROVIDER_CAPABILITY_UNAVAILABLE', `${input.provider} does not support eSIM package discovery`);
}

async function ownedEsimOrder(userId: number, orderId: number) {
  // Module 30 — the user's OWN eSIM order under the user's OWN tenant.
  return withTenantContext(nigerianServiceUserContext(await resolveNigerianServiceUserTenant(userId)), async (dbtx) => {
    const order = await dbtx.nigerianServiceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw createError(404, 'NOT_FOUND', 'Service order not found');
    if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
    if (order.service_type !== 'ESIM') throw createError(400, 'NOT_ESIM_ORDER', 'This order is not an eSIM order');
    if (order.status !== 'SUCCESS') throw createError(409, 'ESIM_NOT_READY', 'eSIM is not provisioned yet');
    const fulfillment = await decryptFulfillmentData(order);
    if (!fulfillment || fulfillment.unavailable) throw createError(409, 'ESIM_CREDENTIALS_UNAVAILABLE', 'eSIM credentials are unavailable');
    return { order, fulfillment };
  });
}

export async function getEsimUsage(userId: number, orderId: number) {
  const { order, fulfillment } = await ownedEsimOrder(userId, orderId);
  requireProviderOperation(order.provider, 'ESIM_USAGE');
  if (order.provider === 'AIRALO') {
    const iccid = String(fulfillment.iccid ?? '');
    const { getAiraloUsage } = await import('./nigeria-providers/airalo.provider.js');
    return { provider: order.provider, iccid, usage: await getAiraloUsage(iccid) };
  }
  if (order.provider === 'TRUPHONE') {
    const subscriptionId = String(fulfillment.subscriptionId ?? '');
    const { getTruphoneUsage } = await import('./nigeria-providers/truphone.provider.js');
    return { provider: order.provider, subscriptionId, usage: await getTruphoneUsage(subscriptionId) };
  }
  if (order.provider === 'SANDBOX') {
    // SANDBOX supports every service type, so a SANDBOX eSIM order is
    // reachable and previously 501'd on usage lookup.
    const identifier = String(fulfillment.iccid ?? fulfillment.subscriptionId ?? order.external_ref ?? '');
    const { getSandboxEsimUsage } = await import('./nigeria-providers/sandbox.provider.js');
    return { provider: order.provider, identifier, usage: await getSandboxEsimUsage(identifier) };
  }
  throw createError(422, 'PROVIDER_CAPABILITY_UNAVAILABLE', `${order.provider} does not support eSIM usage lookup`);
}

export async function getEsimInstructions(userId: number, orderId: number, language = 'en') {
  const { order, fulfillment } = await ownedEsimOrder(userId, orderId);
  requireProviderOperation(order.provider, 'ESIM_INSTRUCTIONS');
  if (order.provider === 'AIRALO') {
    const { getAiraloInstructions } = await import('./nigeria-providers/airalo.provider.js');
    return { provider: order.provider, fulfillment, instructions: await getAiraloInstructions(String(fulfillment.iccid ?? ''), language) };
  }
  if (order.provider === 'TRUPHONE') {
    const { getTruphoneOrder } = await import('./nigeria-providers/truphone.provider.js');
    return { provider: order.provider, fulfillment, order: await getTruphoneOrder(order.external_ref ?? '') };
  }
  return { provider: order.provider, fulfillment };
}

export async function releaseVirtualNumber(userId: number, orderId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Service order not found');
  if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  if (order.service_type !== 'VIRTUAL_NUMBER') throw createError(400, 'NOT_VIRTUAL_NUMBER_ORDER', 'This order does not own a virtual number');
  requireProviderOperation(order.provider, 'NUMBER_RELEASE');
  if (order.resource_status === 'RELEASED') return { released: true, replay: true, order: await customerOrderView(order) };
  if (order.resource_status !== 'ACTIVE' || !order.external_ref) throw createError(409, 'NUMBER_NOT_ACTIVE', 'Virtual number is not active');
  if (order.provider === 'TWILIO') {
    const { releaseTwilioNumber } = await import('./nigeria-providers/twilio.provider.js');
    await releaseTwilioNumber(order.external_ref);
  } else if (order.provider === 'VONAGE') {
    const { releaseVonageNumber } = await import('./nigeria-providers/vonage.provider.js');
    await releaseVonageNumber(order.external_ref);
  } else if (order.provider === 'HEROSMS') {
    const { releaseHerosmsNumber } = await import('./nigeria-providers/herosms.provider.js');
    await releaseHerosmsNumber(order.external_ref);
  } else if (order.provider === 'SANDBOX') {
    // Without this a SANDBOX virtual number could never be released.
    const { releaseSandboxNumber } = await import('./nigeria-providers/sandbox.provider.js');
    await releaseSandboxNumber(order.external_ref);
  } else {
    throw createError(422, 'PROVIDER_CAPABILITY_UNAVAILABLE', `${order.provider} does not support number release`);
  }
  const updated = await prisma.nigerianServiceOrder.update({
    where: { id: orderId }, data: { resource_status: 'RELEASED', released_at: new Date() },
  });
  await log(orderId, 'info', `Virtual number released through ${order.provider}`, order.tenant_id);
  return { released: true, order: await customerOrderView(updated) };
  });}

export async function getOrderLogs(orderId: number, userId: number) {
  // Module 30 — the user's OWN order logs under the user's OWN tenant.
  return withTenantContext(nigerianServiceUserContext(await resolveNigerianServiceUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const order = await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw createError(404, 'NOT_FOUND', 'Order not found');
    if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
    return prisma.nigerianServiceLog.findMany({ where: { order_id: orderId }, orderBy: { created_at: 'asc' } });
  });
}

export async function usageDashboard() {
  // Module 30 — admin usage console is platform-wide.
  return withTenantContext(nigerianServicePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const [byStatus, byType, totalVolume, recent] = await Promise.all([
      prisma.nigerianServiceOrder.groupBy({ by: ['status'], _count: true, _sum: { amount: true } }),
      prisma.nigerianServiceOrder.groupBy({ by: ['service_type'], _count: true, _sum: { amount: true } }),
      prisma.nigerianServiceOrder.aggregate({ _sum: { amount: true }, _count: true }),
      prisma.nigerianServiceOrder.findMany({ orderBy: { created_at: 'desc' }, take: 20 }),
    ]);
    return { byStatus, byType, totalVolume: Number(totalVolume._sum.amount ?? 0), totalCount: totalVolume._count, recent };
  });
}

async function log(orderId: number, level: string, message: string, tenantId?: number | null) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.nigerianServiceLog.create({
    data: withTenantId({ order_id: orderId, level, message, ...(tenantId != null ? { tenant_id: tenantId } : {}) }),
  }).catch(() => undefined);
  });}

// ============================================================
// Virtual number lifecycle — assign / renew / suspend / resume
// (session 35). WMPC-side state is the authority for every
// operation; provider adapters stay best-effort bookkeeping where
// the carrier offers no equivalent call (documented per action).
// ============================================================

function assertOwnVirtualNumber(order: NigerianServiceOrder | null, userId: number): NigerianServiceOrder {
  if (!order) throw createError(404, 'NOT_FOUND', 'Service order not found');
  if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  if (order.service_type !== 'VIRTUAL_NUMBER') throw createError(400, 'NOT_A_VIRTUAL_NUMBER', 'This order is not a virtual phone number');
  return order;
}

/** Assign a virtual number to a WMPC user and/or a forwarding target. */
export async function assignVirtualNumber(
  userId: number,
  orderId: number,
  input: { assignedUserId?: number; forwardTo?: string; note?: string },
) {
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
    const prisma = dbtx;
    let order = assertOwnVirtualNumber(await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } }), userId);
    if (order.resource_status === 'RELEASED') throw createError(409, 'NUMBER_RELEASED', 'A released number cannot be assigned');
    if (input.assignedUserId !== undefined) {
      const target = await prisma.user.findUnique({ where: { id: input.assignedUserId } });
      if (!target) throw createError(404, 'USER_NOT_FOUND', 'Assigned user not found');
    }
    const payload = {
      assignedUserId: input.assignedUserId ?? null,
      forwardTo: input.forwardTo ?? null,
      note: input.note ?? null,
      assignedAt: new Date().toISOString(),
    };
    order = await prisma.nigerianServiceOrder.update({
      where: { id: orderId },
      data: { resource_assigned_to: payload as Prisma.InputJsonValue },
    });
    await log(order.id, 'info', `Virtual number assigned (${input.assignedUserId ? `user ${input.assignedUserId}` : 'forwarding target'})`, order.tenant_id);
    return customerOrderView(order);
  });
}

/**
 * Renew a virtual number for N months. The renewal fee (catalog
 * `renewalMonthlyAmount`, default 500 NGN/month) is debited from the WMPC
 * wallet through the double-entry ledger and the resource expiry extends.
 */
export async function renewVirtualNumber(userId: number, orderId: number, months: number) {
  // Legacy renewal adjusts a local expiry without carrier confirmation.
  requireLegacyServiceTestMode();
  if (!Number.isInteger(months) || months < 1 || months > 24) {
    throw createError(400, 'INVALID_MONTHS', 'months must be an integer between 1 and 24');
  }
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
    const prisma = dbtx;
    let order = assertOwnVirtualNumber(await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } }), userId);
    if (order.resource_status !== 'ACTIVE') throw createError(409, 'NUMBER_NOT_ACTIVE', `Cannot renew a ${order.resource_status ?? 'non-active'} number`);

    const catalog = await prisma.nigerianServiceCatalog.findUnique({ where: { id: order.catalog_id ?? -1 } });
    const config = (catalog?.config ?? {}) as { renewalMonthlyAmount?: number };
    const monthlyFee = Number(config.renewalMonthlyAmount ?? 500);
    const fee = Math.round(monthlyFee * months * 100) / 100;

    const { ensureWallet, debitWalletInTx } = await import('./wallet.service.js');
    const wallet = await ensureWallet(userId);
    const reference = `NGRENEW-${orderId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    await debitWalletInTx(prisma, wallet.id, fee, reference, {
      category: 'ADJUSTMENT',
      description: `Virtual number renewal (${months} month${months === 1 ? '' : 's'})`,
      relatedEntity: 'nigerian_service_order',
      relatedEntityId: orderId,
      metadata: { renewal: { months, monthlyFee } },
    });

    const base = order.resource_expires_at && order.resource_expires_at > new Date() ? order.resource_expires_at : new Date();
    const expiresAt = new Date(base);
    expiresAt.setMonth(expiresAt.getMonth() + months);
    order = await prisma.nigerianServiceOrder.update({
      where: { id: orderId },
      data: { resource_expires_at: expiresAt, renewal_count: { increment: months } },
    });
    await log(order.id, 'info', `Virtual number renewed for ${months} month(s) (${reference})`, order.tenant_id);
    return customerOrderView(order);
  });
}

/** Suspend a virtual number (WMPC-side authority; carrier notes vary). */
export async function suspendVirtualNumber(userId: number, orderId: number, reason?: string) {
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
    const prisma = dbtx;
    let order = assertOwnVirtualNumber(await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } }), userId);
    if (order.resource_status !== 'ACTIVE') throw createError(409, 'NUMBER_NOT_ACTIVE', `Cannot suspend a ${order.resource_status ?? 'non-active'} number`);
    const claimed = await prisma.nigerianServiceOrder.updateMany({
      where: { id: orderId, resource_status: 'ACTIVE' },
      data: { resource_status: 'SUSPENDED', resource_suspended_at: new Date() },
    });
    if (claimed.count === 0) throw createError(409, 'NUMBER_STATE_CHANGED', 'Number state changed concurrently');
    order = await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: orderId } });
    await log(order.id, 'info', `Virtual number suspended${reason ? ` (${reason})` : ''}`, order.tenant_id);
    return customerOrderView(order);
  });
}

/** Resume a suspended virtual number. */
export async function resumeVirtualNumber(userId: number, orderId: number) {
  return withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
    const prisma = dbtx;
    let order = assertOwnVirtualNumber(await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } }), userId);
    if (order.resource_status !== 'SUSPENDED') throw createError(409, 'NUMBER_NOT_SUSPENDED', `Cannot resume a ${order.resource_status ?? 'non-suspended'} number`);
    const claimed = await prisma.nigerianServiceOrder.updateMany({
      where: { id: orderId, resource_status: 'SUSPENDED' },
      data: { resource_status: 'ACTIVE', resource_suspended_at: null },
    });
    if (claimed.count === 0) throw createError(409, 'NUMBER_STATE_CHANGED', 'Number state changed concurrently');
    order = await prisma.nigerianServiceOrder.findUniqueOrThrow({ where: { id: orderId } });
    await log(order.id, 'info', 'Virtual number resumed', order.tenant_id);
    return customerOrderView(order);
  });
}

// ============================================================
// Provider health feed (2026-08-19) — closes the long-standing gap where
// ProviderHealthMetric rows were READ by payment routing but never WRITTEN
// for the Nigerian service providers. Order outcomes now become health rows
// on a cadence, and the certification report derives go-live readiness from
// live state instead of a prose checklist.
// ============================================================

/** Normalize an adapter throw into a short code the rollup can group on. */
export function classifyProviderError(error: unknown): string {
  const message = String((error as Error)?.message ?? '').toUpperCase();
  if (message.includes('ABORT') || message.includes('TIMEOUT')) return 'TIMEOUT';
  if (message.includes('ECONN') || message.includes('NETWORK') || message.includes('FETCH')) return 'NETWORK';
  if (message.includes('UNCERTAIN')) return 'UNCERTAIN';
  if (message.includes('401') || message.includes('UNAUTHORIZED')) return 'AUTH';
  if (message.includes('429')) return 'RATE_LIMIT';
  if (/\b5\d\d\b/.test(message)) return 'PROVIDER_5XX';
  return 'PROVIDER_ERROR';
}

/** Persist the measured latency (and failure code) for a failed adapter call. */
async function recordProviderLatency(orderId: number, latencyMs: number, errorCode: string): Promise<void> {
  await withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
    await dbtx.nigerianServiceOrder.update({
      where: { id: orderId },
      data: { provider_response: { _latencyMs: latencyMs, _errorCode: errorCode } as Prisma.InputJsonValue },
    });
  }).catch(() => undefined);
}

/**
 * Roll recent order outcomes into ProviderHealthMetric rows — the same table
 * the payment router already scores providers from.
 */
export async function runNigerianProviderHealthRollup(opts: { windowMinutes?: number } = {}) {
  const windowMinutes = Math.min(Math.max(5, opts.windowMinutes ?? 60), 24 * 60);
  const since = new Date(Date.now() - windowMinutes * 60_000);
  const period = healthPeriodKey();

  const orders = await withTenantContext(nigerianServicePlatformContext(), async (dbtx) =>
    dbtx.nigerianServiceOrder.findMany({
      where: { created_at: { gte: since } },
      select: { provider: true, status: true, error: true, provider_response: true, created_at: true },
      take: 5000,
    })
  );

  const rollups = rollupProviderHealth(orders.map((order) => {
    const response = (order.provider_response ?? {}) as Record<string, unknown>;
    return {
      provider: order.provider,
      status: order.status,
      latencyMs: Number(response._latencyMs) || null,
      errorCode: (response._errorCode as string) ?? order.error ?? null,
      createdAt: order.created_at,
    };
  }), period);

  await withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) => {
    for (const rollup of rollups) {
      // One row per provider per period; a re-run of the sweep updates rather
      // than duplicating the period.
      const existing = await dbtx.providerHealthMetric.findFirst({ where: { provider: rollup.provider, period: rollup.period } });
      const data = {
        provider: rollup.provider,
        period: rollup.period,
        success_rate: rollup.successRate,
        failure_rate: rollup.failureRate,
        availability: rollup.availability,
        avg_latency_ms: rollup.avgLatencyMs,
        error_types: rollup.errorTypes as Prisma.InputJsonValue,
      };
      if (existing) await dbtx.providerHealthMetric.update({ where: { id: existing.id }, data });
      else await dbtx.providerHealthMetric.create({ data: withTenantId(data) as never });
    }
  });

  return { period, providers: rollups.length, rollups: rollups.map((rollup) => ({ ...rollup, severity: healthSeverity(rollup) })) };
}

/** Current health snapshot per provider, for the admin dashboard/alerts. */
export async function nigerianProviderHealthSnapshot() {
  const rows = await withTenantContext(nigerianServicePlatformContext(), async (dbtx) =>
    dbtx.providerHealthMetric.findMany({ orderBy: { period: 'desc' }, take: 200 })
  );
  const latest = new Map<string, typeof rows[number]>();
  for (const row of rows) if (!latest.has(row.provider)) latest.set(row.provider, row);
  return [...latest.values()].map((row) => ({
    provider: row.provider,
    period: row.period,
    successRate: Number(row.success_rate),
    failureRate: Number(row.failure_rate),
    availability: Number(row.availability),
    avgLatencyMs: row.avg_latency_ms,
    errorTypes: row.error_types,
    severity: healthSeverity({ successRate: Number(row.success_rate), availability: Number(row.availability), total: 1 }),
  }));
}

/**
 * Live go-live certification report (§13). Every row is derived from actual
 * configuration, health and order history — it cannot be ticked by editing a
 * document.
 */
export async function certificationReport() {
  const { NIGERIAN_PROVIDER_NAMES } = await import('./nigeria-providers/index.js');
  const health = await nigerianProviderHealthSnapshot();
  const healthByProvider = new Map(health.map((row) => [row.provider, row]));

  const providerChecks: CertificationCheck[] = [];
  const providers: Array<{ provider: string; configured: boolean; capabilities: string[]; operationCapabilities: readonly ProviderOperation[] }> = [];

  for (const name of NIGERIAN_PROVIDER_NAMES) {
    if (name === 'SANDBOX') continue; // the sandbox is never "certified"
    const adapter = getProvider(name as never);
    const configured = await Promise.resolve(adapter.isConfigured()).catch(() => false);
    const capabilities = adapter.supportedServices === '*' ? ['*'] : [...adapter.supportedServices];

    const lastSuccess = await withTenantContext(nigerianServicePlatformContext(), async (dbtx) =>
      dbtx.nigerianServiceOrder.findFirst({
        where: { provider: name as never, status: 'SUCCESS' },
        orderBy: { created_at: 'desc' },
        select: { created_at: true },
      })
    );
    const snapshot = healthByProvider.get(name);

    providers.push({ provider: name, configured, capabilities, operationCapabilities: providerOperationCapabilities(name) });
    providerChecks.push(...certifyProvider({
      provider: name,
      configured,
      enabled: configured,
      // A provider is treated as sandbox-only until it has a real success.
      sandboxOnly: !lastSuccess,
      capabilities,
      health: snapshot ? { successRate: snapshot.successRate, availability: snapshot.availability, total: 1 } : null,
      lastSuccessAt: lastSuccess?.created_at ?? null,
    }));
  }

  const platformChecks = certifyPlatform({
    nativeAiConfigured: !!(process.env.WMPC_AI_BASE_URL || process.env.WMPC_AI_PROVIDER === 'LOCAL'),
    streamIngestConfigured: !!process.env.STREAM_INGEST_BASE_URL,
    objectStorageConfigured: !!(process.env.S3_BUCKET || process.env.R2_BUCKET),
    tenantBackfillExecuted: process.env.TENANT_BACKFILL_EXECUTED === 'true',
    stagingMigrationsVerified: process.env.STAGING_MIGRATIONS_VERIFIED === 'true',
  });

  const checks = [...providerChecks, ...platformChecks];
  return {
    generatedAt: new Date().toISOString(),
    summary: certificationSummary(checks),
    providers,
    checks,
  };
}

// ---- Provider-backed top-up + refund (2026-08-19) -------------------------

/**
 * Top up an existing eSIM/data resource through the owning provider
 * (1GLOBAL or Airalo). The customer is charged through the SAME wallet path
 * as a new order — a top-up creates its own order row rather than mutating
 * the original, so the ledger keeps one charge per fulfilment.
 */
export async function topUpServiceResource(userId: number, orderId: number, input: {
  packageCode: string; amount: number; idempotencyKey: string;
}) {
  const order = await withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) =>
    dbtx.nigerianServiceOrder.findFirst({ where: { id: orderId, user_id: userId } })
  );
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (order.status !== 'SUCCESS') throw createError(409, 'ORDER_NOT_FULFILLED', 'Only a fulfilled order can be topped up');
  if (order.service_type !== 'ESIM') throw createError(422, 'RESOURCE_NOT_TOPPABLE', 'Only an eSIM order can be topped up through this endpoint');

  requireProviderOperation(order.provider, 'RESOURCE_TOP_UP');
  const provider = getProvider(order.provider, order.service_type);
  if (!provider.topUpResource) {
    throw createError(422, 'PROVIDER_CAPABILITY_MISCONFIGURED', `${order.provider} advertises top-up without implementing it`);
  }
  if (!(await Promise.resolve(provider.isConfigured()))) {
    throw createError(503, 'PROVIDER_NOT_CONFIGURED', `${order.provider} is not configured; no wallet debit was attempted`);
  }

  // The resource identifier lives in the encrypted fulfilment blob.
  const fulfillment = await decryptFulfillmentData(order);
  const resourceId = String(fulfillment?.iccid ?? fulfillment?.providerResourceId ?? order.destination);
  if (!resourceId) throw createError(409, 'RESOURCE_UNKNOWN', 'This order has no provider resource to top up');

  // Reuse the ordinary purchase pipeline: quote → wallet debit → provider.
  const topUpOrder = await purchaseService(userId, {
    serviceType: order.service_type,
    destination: resourceId,
    productCode: input.packageCode,
    amount: input.amount,
    idempotencyKey: input.idempotencyKey,
    metadata: { topUpOfOrderId: order.id, resourceId, packageCode: input.packageCode },
  });
  await log(order.id, 'info', `Top-up ordered (${input.packageCode})`, order.tenant_id);
  return topUpOrder;
}

/**
 * Ask the provider to refund a fulfilled order, then — and ONLY if the
 * provider confirms — credit the customer's wallet. An unconfirmed provider
 * refund never becomes a wallet credit; it stays pending for reconciliation.
 */
export async function requestProviderRefund(adminId: number, orderId: number, reason = 'admin_requested') {
  const order = await withTenantContext(getServiceContext('nigerianService.service'), async (dbtx) =>
    dbtx.nigerianServiceOrder.findUnique({ where: { id: orderId } })
  );
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (order.status !== 'SUCCESS') throw createError(409, 'ORDER_NOT_REFUNDABLE', 'Only a fulfilled order can be refunded');
  if (order.refunded_at) return { orderId, alreadyRefunded: true };

  requireProviderOperation(order.provider, 'PROVIDER_REFUND');
  const provider = getProvider(order.provider, order.service_type);
  if (!provider.refundOrder) {
    throw createError(422, 'PROVIDER_CAPABILITY_MISCONFIGURED', `${order.provider} advertises refunds without implementing them`);
  }

  const result = await provider.refundOrder({
    orderId: order.id,
    requestId: `NGSVC-REFUND-${order.id}`,
    externalRef: order.external_ref ?? '',
    amount: Number(order.amount),
    currency: order.currency,
    reason,
  });

  if (result.status !== 'SUCCESS') {
    await log(order.id, 'warn', `Provider refund not confirmed (${result.status}): ${result.message ?? ''}`, order.tenant_id);
    await recordAdminAudit(adminId, 'nigerian_service_refund_unconfirmed', 'nigerian_service_orders', order.id, {
      providerStatus: result.status, reason,
    });
    // No wallet credit: the money moves only on a confirmed provider refund.
    return { orderId, refunded: false, providerStatus: result.status, message: result.message };
  }

  const refunded = await refundWallet(order.user_id, Number(order.amount), order.id, reason, order.tenant_id);
  await recordAdminAudit(adminId, 'nigerian_service_provider_refund', 'nigerian_service_orders', order.id, {
    reason, walletRefunded: refunded,
  });
  return { orderId, refunded, providerStatus: result.status };
}
