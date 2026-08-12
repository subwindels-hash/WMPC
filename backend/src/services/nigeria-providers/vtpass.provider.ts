import { createError } from '../../middleware/errorHandler.js';
import { getVtpassFullConfig, type VtpassFullConfig } from './vtpass.config.js';
import type { Provider, ProviderResult, PurchaseInput } from './types.js';

const SUPPORTED_SERVICES = ['AIRTIME', 'DATA', 'VTU', 'ELECTRICITY', 'WATER', 'CABLE_TV', 'INTERNET', 'EDUCATION'] as const;

const SERVICE_IDS: Record<string, string> = {
  MTN: 'mtn', GLO: 'glo', AIRTEL: 'airtel', '9MOBILE': 'etisalat', ETISALAT: 'etisalat',
  'MTN-DATA': 'mtn-data', 'GLO-DATA': 'glo-data', 'AIRTEL-DATA': 'airtel-data',
  '9MOBILE-DATA': 'etisalat-data', 'ETISALAT-DATA': 'etisalat-data',
  AEDC: 'abuja-electric', BEDC: 'benin-electric', EKEDC: 'eko-electric', EEDC: 'enugu-electric',
  IBEDC: 'ibadan-electric', IKEDC: 'ikeja-electric', JED: 'jos-electric', KAEDCO: 'kaduna-electric',
  KEDCO: 'kano-electric', PHED: 'portharcourt-electric', YEDC: 'yola-electric', APLE: 'aba-electric',
  DSTV: 'dstv', GOTV: 'gotv', STARTIMES: 'startimes', SLTV: 'sltv', SHOWMAX: 'showmax',
  SPECTRANET: 'spectranet', SMILE: 'smile-direct', JAMB: 'jamb', JAMB_UTME: 'jamb',
  WAEC: 'waec', WAEC_RESULT: 'waec', NECO: 'neco', NECO_GCE: 'neco',
};

const DEFINITIVE_FAILURE_CODES = new Set([
  '010', '011', '012', '013', '015', '016', '017', '018', '021', '022', '023',
  '024', '025', '026', '027', '028', '031', '032', '034', '035', '040', '087', '091',
]);
const PROCESSING_CODES = new Set(['014', '019', '030', '044', '083', '085', '089', '099']);
const CODE_PATTERN = /^[a-z0-9][a-z0-9._-]{0,99}$/i;

interface VtpassTransaction {
  status?: string;
  transactionId?: string | number;
  [key: string]: unknown;
}

export interface VtpassResponse {
  code?: string | number;
  response_description?: string;
  requestId?: string;
  request_id?: string;
  purchased_code?: unknown;
  token?: unknown;
  units?: unknown;
  cards?: unknown;
  content?: { transactions?: VtpassTransaction; [key: string]: unknown } | unknown;
  [key: string]: unknown;
}

export interface VtpassPurchasePayload {
  request_id: string;
  serviceID: string;
  billersCode: string;
  amount: number;
  phone: string;
  variation_code?: string;
  quantity?: number;
}

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface VtpassProviderDependencies {
  loadConfig?: () => Promise<VtpassFullConfig>;
  fetchFn?: FetchLike;
  now?: () => Date;
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function metadataString(metadata: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function safeCode(value: string | undefined, field: string): string | undefined {
  if (!value) return undefined;
  if (!CODE_PATTERN.test(value)) throw createError(400, 'INVALID_VTPASS_CODE', `${field} contains invalid characters`);
  return value;
}

function splitProductCode(productCode?: string): { head?: string; variation?: string } {
  if (!productCode?.trim()) return {};
  const separator = productCode.indexOf(':');
  if (separator < 0) return { head: productCode.trim() };
  return {
    head: productCode.slice(0, separator).trim(),
    variation: productCode.slice(separator + 1).trim() || undefined,
  };
}

export function vtpassRequestId(baseRequestId: string, requestedAt: Date): string {
  const dateParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(requestedAt);
  const part = (type: string) => dateParts.find((item) => item.type === type)?.value ?? '';
  const date = `${part('year')}${part('month')}${part('day')}`;
  const suffix = baseRequestId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  if (!suffix) throw createError(400, 'INVALID_PROVIDER_REQUEST_ID', 'Provider request id is invalid');
  return `${date}-${suffix}`;
}

export function resolveVtpassProduct(input: Pick<PurchaseInput, 'serviceType' | 'productCode' | 'metadata'>): {
  serviceId: string;
  variationCode?: string;
} {
  const { head, variation } = splitProductCode(input.productCode);
  const explicitServiceId = metadataString(input.metadata, 'serviceId');
  const explicitVariation = metadataString(input.metadata, 'variationCode') ?? metadataString(input.metadata, 'meterType');
  let serviceId = explicitServiceId;

  if (!serviceId && head) {
    const normalized = head.toUpperCase();
    if (input.serviceType === 'DATA') serviceId = SERVICE_IDS[`${normalized}-DATA`] ?? SERVICE_IDS[normalized];
    else serviceId = SERVICE_IDS[normalized];
  }
  serviceId = safeCode(serviceId, 'serviceId');
  if (!serviceId) {
    throw createError(400, 'VTPASS_SERVICE_ID_REQUIRED', 'Use productCode SERVICE_ID:VARIATION or provide metadata.serviceId');
  }

  const variationCode = safeCode(explicitVariation ?? variation, 'variationCode');
  if (['DATA', 'ELECTRICITY', 'CABLE_TV', 'INTERNET', 'EDUCATION', 'WATER'].includes(input.serviceType) && !variationCode) {
    throw createError(400, 'VTPASS_VARIATION_REQUIRED', `${input.serviceType} requires a variation code (for example IKEDC:prepaid)`);
  }
  return { serviceId, variationCode };
}

function normalizePhone(value: string): string {
  const phone = value.replace(/[\s()-]/g, '');
  if (!/^\+?\d{7,16}$/.test(phone)) throw createError(400, 'VTPASS_PHONE_REQUIRED', 'A valid contact phone is required for VTPass fulfilment');
  return phone;
}

export function buildVtpassPurchasePayload(input: PurchaseInput): VtpassPurchasePayload {
  const product = resolveVtpassProduct(input);
  const destinationIsPhone = ['AIRTIME', 'DATA', 'VTU'].includes(input.serviceType);
  const contactPhone = metadataString(input.metadata, 'contactPhone') ?? (destinationIsPhone ? input.destination : undefined);
  if (!contactPhone) throw createError(400, 'VTPASS_PHONE_REQUIRED', `${input.serviceType} requires a contact phone in metadata.contactPhone`);
  if (!input.destination.trim()) throw createError(400, 'VTPASS_DESTINATION_REQUIRED', 'VTPass biller destination is required');
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'VTPass amount must be positive');

  return {
    request_id: vtpassRequestId(input.requestId, input.requestedAt),
    serviceID: product.serviceId,
    billersCode: input.destination.trim(),
    amount: input.amount,
    phone: normalizePhone(contactPhone),
    ...(product.variationCode ? { variation_code: product.variationCode } : {}),
    ...(input.units && /^\d+$/.test(input.units) ? { quantity: Number(input.units) } : {}),
  };
}

function transactionFrom(response: VtpassResponse): VtpassTransaction {
  const content = objectValue(response.content);
  return objectValue(content.transactions) as VtpassTransaction;
}

export function normalizeVtpassResponse(response: VtpassResponse, fallbackRequestId: string): ProviderResult {
  const code = response.code === undefined || response.code === null ? '' : String(response.code).padStart(3, '0');
  const transaction = transactionFrom(response);
  const providerStatus = String(transaction.status ?? '').toLowerCase();
  const externalRef = String(response.requestId ?? response.request_id ?? fallbackRequestId);
  const message = response.response_description ?? `VTPass response ${code || 'unknown'}`;
  const raw = response as Record<string, unknown>;

  if ((code === '000' || code === '001') && ['delivered', 'successful', 'success'].includes(providerStatus)) {
    return { status: 'SUCCESS', externalRef, message, raw, fulfillment: extractVtpassFulfillment(response) };
  }
  if ((code === '000' || code === '001') && ['failed', 'reversed', 'refunded'].includes(providerStatus)) {
    return { status: 'FAILED', externalRef, message, raw };
  }
  if (DEFINITIVE_FAILURE_CODES.has(code)) return { status: 'FAILED', externalRef, message, raw };
  if (PROCESSING_CODES.has(code) || ['initiated', 'pending', 'processing'].includes(providerStatus)) {
    return { status: 'PROCESSING', externalRef, message, raw };
  }
  // VTPass explicitly requires unknown/unclear responses to be treated as
  // pending and requeried. Never refund an uncertain transaction.
  return { status: 'PROCESSING', externalRef, message: `${message}; status requires requery`, raw };
}

export function extractVtpassFulfillment(response: VtpassResponse): Record<string, unknown> | undefined {
  const transaction = transactionFrom(response);
  const candidates: Record<string, unknown> = {
    purchasedCode: response.purchased_code,
    token: response.token ?? response.Token,
    units: response.units ?? response.PurchasedUnits,
    cards: response.cards,
    resetToken: response.resetToken,
    configureToken: response.configureToken,
    receiptNumber: response.receiptNumber ?? response.ReceiptNumber,
    transactionId: transaction.transactionId,
  };
  const fulfillment = Object.fromEntries(Object.entries(candidates).filter(([, value]) => value !== undefined && value !== null && value !== ''));
  return Object.keys(fulfillment).length ? fulfillment : undefined;
}

class VtpassHttpClient {
  constructor(
    private readonly config: VtpassFullConfig,
    private readonly fetchFn: FetchLike,
  ) {}

  async request(path: string, method: 'GET' | 'POST', body?: object): Promise<VtpassResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await this.fetchFn(`${this.config.baseUrl}${path}`, {
        method,
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': this.config.apiKey!,
          ...(method === 'GET' ? { 'public-key': this.config.publicKey! } : { 'secret-key': this.config.secretKey! }),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });
      const text = await response.text();
      let parsed: VtpassResponse;
      try {
        parsed = text ? JSON.parse(text) as VtpassResponse : {};
      } catch {
        if (response.status >= 500) throw new Error(`VTPass ${response.status} returned an unreadable response`);
        return { code: '016', response_description: `VTPass HTTP ${response.status} returned an unreadable response` };
      }
      if (!response.ok && response.status >= 500 && parsed.code === undefined) {
        throw new Error(`VTPass HTTP ${response.status}`);
      }
      if (!response.ok && parsed.code === undefined) {
        return { ...parsed, code: '016', response_description: parsed.response_description ?? `VTPass HTTP ${response.status}` };
      }
      return parsed;
    } finally {
      clearTimeout(timer);
    }
  }
}

function assertConfigured(config: VtpassFullConfig): void {
  if (!config.enabled || !config.configured || !config.apiKey || !config.publicKey || !config.secretKey) {
    throw createError(503, 'VTPASS_NOT_CONFIGURED', 'VTPass is disabled or its encrypted credentials are incomplete');
  }
}

const VERIFICATION_REQUIRED = new Set(['ELECTRICITY', 'WATER', 'CABLE_TV', 'EDUCATION']);

export async function verifyVtpassCustomer(
  input: Pick<PurchaseInput, 'serviceType' | 'productCode' | 'destination' | 'metadata'>,
  dependencies: VtpassProviderDependencies = {},
): Promise<{ verified: true; serviceId: string; variationCode?: string; customer: Record<string, unknown> }> {
  const product = resolveVtpassProduct(input);
  const config = await (dependencies.loadConfig ?? getVtpassFullConfig)();
  assertConfigured(config);
  const client = new VtpassHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  const response = await client.request('/merchant-verify', 'POST', {
    billersCode: input.destination.trim(),
    serviceID: product.serviceId,
    ...(product.variationCode ? { type: product.variationCode } : {}),
  });
  const code = response.code === undefined || response.code === null ? '' : String(response.code).padStart(3, '0');
  const customer = objectValue(response.content);
  const wrongBiller = customer.WrongBillersCode === true || customer.wrongBillersCode === true;
  if (code !== '000' || wrongBiller) {
    throw createError(422, 'VTPASS_CUSTOMER_NOT_VERIFIED', response.response_description ?? 'VTPass could not verify this customer identifier');
  }
  return { verified: true, serviceId: product.serviceId, variationCode: product.variationCode, customer };
}

export function createVtpassProvider(dependencies: VtpassProviderDependencies = {}): Provider {
  const loadConfig = dependencies.loadConfig ?? getVtpassFullConfig;
  const fetchFn = dependencies.fetchFn ?? globalThis.fetch.bind(globalThis);
  const now = dependencies.now ?? (() => new Date());

  return {
    name: 'VTPASS',
    supportedServices: SUPPORTED_SERVICES,
    async isConfigured() {
      try {
        const config = await loadConfig();
        return config.enabled && config.configured && !!config.apiKey && !!config.publicKey && !!config.secretKey;
      } catch {
        return false;
      }
    },
    validatePurchase(input) {
      buildVtpassPurchasePayload({ ...input, requestedAt: input.requestedAt ?? now() });
    },
    async preflightPurchase(input) {
      if (VERIFICATION_REQUIRED.has(input.serviceType)) {
        await verifyVtpassCustomer(input, { loadConfig, fetchFn });
      }
    },
    async purchase(input) {
      const config = await loadConfig();
      assertConfigured(config);
      const payload = buildVtpassPurchasePayload({ ...input, requestedAt: input.requestedAt ?? now() });
      const client = new VtpassHttpClient(config, fetchFn);
      try {
        const response = await client.request('/pay', 'POST', payload);
        return normalizeVtpassResponse(response, payload.request_id);
      } catch (error) {
        // An interrupted POST may have reached VTPass. Their documented rule is
        // to mark it pending and requery, never assume failure/refund.
        return {
          status: 'PROCESSING',
          externalRef: payload.request_id,
          message: `VTPass transport outcome uncertain; requery required (${error instanceof Error ? error.message : 'network error'})`,
          raw: { transportUncertain: true, requestId: payload.request_id },
        };
      }
    },
    async checkStatus(externalRef) {
      const config = await loadConfig();
      assertConfigured(config);
      const client = new VtpassHttpClient(config, fetchFn);
      const response = await client.request('/requery', 'POST', { request_id: externalRef });
      return normalizeVtpassResponse(response, externalRef);
    },
  };
}

export const vtpassProvider = createVtpassProvider();

export async function getVtpassBalance(dependencies: VtpassProviderDependencies = {}): Promise<number> {
  const config = await (dependencies.loadConfig ?? getVtpassFullConfig)();
  assertConfigured(config);
  const client = new VtpassHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  const response = await client.request('/balance', 'GET');
  const contents = objectValue(response.contents);
  const balance = Number(contents.balance);
  if (!Number.isFinite(balance)) throw createError(502, 'VTPASS_BALANCE_INVALID', 'VTPass returned an invalid balance response');
  return balance;
}

export async function listVtpassVariations(serviceId: string, dependencies: VtpassProviderDependencies = {}): Promise<unknown[]> {
  const safeServiceId = safeCode(serviceId.trim(), 'serviceId');
  if (!safeServiceId) throw createError(400, 'VTPASS_SERVICE_ID_REQUIRED', 'serviceId is required');
  const config = await (dependencies.loadConfig ?? getVtpassFullConfig)();
  assertConfigured(config);
  const client = new VtpassHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  const response = await client.request(`/service-variations?serviceID=${encodeURIComponent(safeServiceId)}`, 'GET');
  const content = objectValue(response.content);
  return Array.isArray(content.variations) ? content.variations : [];
}
