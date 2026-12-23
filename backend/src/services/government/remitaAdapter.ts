/**
 * Government Services & Payments — Remita sandbox adapter (issue #225, Slice 2).
 *
 * HONESTY POSTURE (directive §5): this adapter invents NOTHING about
 * Remita's wire format. Endpoint paths, header names, request/response
 * field names, signature algorithm, and status vocabularies all come
 * from a `RemitaProviderProfile` that provisioning MUST populate from
 * Remita's official sandbox documentation. Until that profile (base URL,
 * merchant id, secret, profile JSON) is supplied via environment /
 * secret management, the factory in this module returns `null`
 * (NOT_CONFIGURED) and every payment capability fails closed.
 *
 * Sandbox-only in this slice: the adapter refuses the PRODUCTION
 * environment at both factory and constructor level. Enabling production
 * requires the separate Slice 6 approval + a deliberate code change.
 *
 * Retry policy: reads (catalogue discovery, status check) go through the
 * shared bounded transport with retries; reference generation (POST) is
 * NEVER blindly retried — a timeout after submission may already have
 * minted a reference provider-side, and Slice 3 reconciles through the
 * idempotency key / status check instead of guessing.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { providerFetch } from '../gateways/providerHttp.js';
import { desiredGovEnvironment } from '../governmentCatalogue.service.js';
import {
  GOVERNMENT_LEVEL_VALUES,
  GovProviderError,
  centsToDecimal,
  decimalAmountsEqual,
  decimalToCents,
  isDecimalAmountString,
  isGovernmentLevel,
  mapPaymentStatus,
  mapRemoteStatus,
  normalizePayableAmount,
  type GovCatalogueAgencyPayload,
  type GovCatalogueFieldPayload,
  type GovCataloguePayload,
  type GovCatalogueServicePayload,
  type GovNotification,
  type GovPaymentStatus,
  type GovProvider,
  type GovReferenceRequest,
  type GovReferenceResult,
  type GovRemoteStatus,
  type GovStatusResult,
} from './providerContract.js';
import type { GovernmentLevel } from '@prisma/client';

/* ------------------------------------------------------------------ */
/* Transport seam (production: shared providerFetch; tests: stub)      */
/* ------------------------------------------------------------------ */

export interface GovHttpRequest {
  method: 'GET' | 'POST';
  operation: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

export interface GovHttpResponse {
  status: number;
  json: unknown;
}

export type GovTransport = (request: GovHttpRequest) => Promise<GovHttpResponse>;

export function createDefaultTransport(): GovTransport {
  return async (request) => {
    const response = await providerFetch(
      request.url,
      {
        method: request.method,
        headers: { ...request.headers, 'content-type': 'application/json' },
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
      },
      { provider: 'REMITA', operation: request.operation, retryable: request.method === 'GET' },
    );
    const text = await response.text().catch(() => '');
    let json: unknown = null;
    if (text) {
      try {
        json = JSON.parse(text) as unknown;
      } catch {
        json = null;
      }
    }
    return { status: response.status, json };
  };
}

/* ------------------------------------------------------------------ */
/* Provider profile: every Remita-specific string, from Remita docs    */
/* ------------------------------------------------------------------ */

export type RemitaSignatureAlgorithm = 'hmac-sha256' | 'sha512-prefix';

export interface RemitaProviderProfile {
  endpoints: { catalogue: string; generateReference: string; status: string };
  merchantHeader: string;
  /** Null when Remita does not sign outbound requests (per its docs). */
  signatureHeader: string | null;
  signatureAlgorithm: RemitaSignatureAlgorithm | null;
  requestFields: {
    serviceCode: string;
    amount: string;
    currency: string;
    payerName: string;
    payerEmail: string;
    payerPhone: string;
    idempotencyKey: string;
    customFields: string;
  };
  responseFields: {
    reference: string;
    amount: string;
    currency: string;
    status: string;
    expiresAt: string | null;
    paidAt: string | null;
  };
  notificationFields: {
    reference: string;
    status: string;
    amount: string;
    currency: string;
    eventId: string | null;
  };
  catalogueFields: {
    agencies: string;
    agencyCode: string;
    agencyName: string;
    agencyLevel: string;
    agencyState: string | null;
    agencyLga: string | null;
    agencyStatus: string;
    services: string;
    serviceCode: string;
    serviceName: string;
    serviceStatus: string;
    serviceDescription: string | null;
    serviceAmount: string | null;
    serviceAmountLabel: string | null;
    serviceCurrency: string | null;
    serviceInstructions: string | null;
    serviceProcessingInfo: string | null;
    fields: string;
    fieldKey: string;
    fieldLabel: string;
    fieldType: string;
    fieldRequired: string;
    fieldHelp: string | null;
    fieldOptions: string | null;
    fieldSortOrder: string | null;
  };
  levelMap: Record<string, GovernmentLevel>;
  serviceStatusMap: Record<string, GovRemoteStatus>;
  paymentStatusMap: Record<string, GovPaymentStatus>;
}

export interface RemitaConfig {
  environment: 'SANDBOX';
  baseUrl: string;
  merchantId: string;
  /** Secret from environment/secret manager. Never logged, never returned. */
  apiSecret: string;
  profile: RemitaProviderProfile;
}

/* ------------------------------------------------------------------ */
/* Signature primitives (algorithm chosen by profile, per Remita docs) */
/* ------------------------------------------------------------------ */

/**
 * Compute a signature over the raw body bytes.
 *   hmac-sha256:   HMAC_SHA256(secret, body)                       hex
 *   sha512-prefix: SHA512(secret || body)                          hex
 * The composition MUST be confirmed against Remita's sandbox
 * documentation at provisioning; if neither matches, notification
 * verification fails closed (SIGNATURE_INVALID) rather than guessing.
 */
export function computeRemitaSignature(algorithm: RemitaSignatureAlgorithm, secret: string, rawBody: string): string {
  if (algorithm === 'hmac-sha256') {
    return createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  }
  return createHash('sha512').update(secret + rawBody, 'utf8').digest('hex');
}

function signaturesEqual(expectedHex: string, provided: string): boolean {
  const normalized = provided.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(normalized) || normalized.length !== expectedHex.length) return false;
  try {
    return timingSafeEqual(Buffer.from(normalized, 'hex'), Buffer.from(expectedHex, 'hex'));
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Small structural validators for untrusted provider JSON             */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(message: string): GovProviderError {
  return new GovProviderError('PROVIDER_RESPONSE_INVALID', message);
}

function requiredString(record: Record<string, unknown>, key: string, what: string, maxLength = 512): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '' || value.length > maxLength) {
    throw invalid(`${what} is missing or invalid`);
  }
  return value;
}

function optionalString(record: Record<string, unknown>, key: string | null, maxLength = 4096): string | null {
  if (!key) return null;
  const value = record[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > maxLength) {
    throw invalid('Optional provider field has an unexpected shape');
  }
  return value;
}

/** Provider amounts may arrive as JSON numbers or strings; canonicalise without floats. */
function optionalAmount(record: Record<string, unknown>, key: string | null): string | null {
  if (!key) return null;
  const value = record[key];
  if (value === undefined || value === null) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) throw invalid('Provider amount is invalid');
    const cents = Math.round(value * 100);
    return centsToDecimal(BigInt(cents));
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    if (!isDecimalAmountString(trimmed)) throw invalid('Provider amount is invalid');
    return centsToDecimal(decimalToCents(trimmed));
  }
  throw invalid('Provider amount has an unexpected shape');
}

const CURRENCY_PATTERN = /^[A-Za-z]{3}$/;

function optionalCurrency(record: Record<string, unknown>, key: string | null): string | null {
  const raw = optionalString(record, key, 8);
  if (raw === null) return null;
  if (!CURRENCY_PATTERN.test(raw)) throw invalid('Provider currency is invalid');
  return raw.toUpperCase();
}

/* ------------------------------------------------------------------ */
/* The adapter                                                         */
/* ------------------------------------------------------------------ */

const MAX_AGENCIES = 5000;
const MAX_SERVICES_PER_AGENCY = 5000;
const MAX_FIELDS_PER_SERVICE = 100;
const MAX_RESPONSE_BYTES = 2_000_000;

export class RemitaAdapter implements GovProvider {
  readonly provider = 'REMITA' as const;
  readonly environment: 'SANDBOX';
  private readonly config: RemitaConfig;
  private readonly transport: GovTransport;

  constructor(config: RemitaConfig, transport: GovTransport = createDefaultTransport()) {
    if (config.environment !== 'SANDBOX') {
      throw new GovProviderError(
        'ENVIRONMENT_FORBIDDEN',
        'The Remita adapter is sandbox-only until production approval (Slice 6)',
      );
    }
    this.environment = config.environment;
    this.config = config;
    this.transport = transport;
  }

  private async call(method: 'GET' | 'POST', operation: string, path: string, body?: unknown): Promise<unknown> {
    const url = `${this.config.baseUrl}${path}`;
    const headers: Record<string, string> = {
      [this.config.profile.merchantHeader]: this.config.merchantId,
    };
    const rawBody = body === undefined ? '' : JSON.stringify(body);
    if (this.config.profile.signatureHeader && this.config.profile.signatureAlgorithm) {
      headers[this.config.profile.signatureHeader] = computeRemitaSignature(
        this.config.profile.signatureAlgorithm,
        this.config.apiSecret,
        rawBody,
      );
    }

    let response: GovHttpResponse;
    try {
      response = await this.transport({ method, operation, url, headers, body });
    } catch (error) {
      if (error instanceof GovProviderError) throw error;
      throw new GovProviderError('PROVIDER_UNAVAILABLE', `Remita ${operation} could not be completed`);
    }
    if (response.status < 200 || response.status >= 300) {
      throw new GovProviderError('PROVIDER_REJECTED', `Remita ${operation} was rejected (HTTP ${response.status})`);
    }
    if (response.json !== null && JSON.stringify(response.json).length > MAX_RESPONSE_BYTES) {
      throw invalid(`Remita ${operation} response exceeds the size limit`);
    }
    return response.json;
  }

  async discoverCatalogue(): Promise<GovCataloguePayload> {
    const json = await this.call('GET', 'catalogue discovery', this.config.profile.endpoints.catalogue);
    return this.parseCatalogue(json);
  }

  private parseCatalogue(json: unknown): GovCataloguePayload {
    const fields = this.config.profile.catalogueFields;
    if (!isRecord(json)) throw invalid('Catalogue response is not an object');
    const agenciesRaw = json[fields.agencies];
    if (!Array.isArray(agenciesRaw) || agenciesRaw.length > MAX_AGENCIES) {
      throw invalid('Catalogue agencies list is missing or oversized');
    }

    const agencies: GovCatalogueAgencyPayload[] = agenciesRaw.map((agencyRaw) => {
      if (!isRecord(agencyRaw)) throw invalid('Catalogue agency entry is not an object');
      const rawLevel = requiredString(agencyRaw, fields.agencyLevel, 'Agency level');
      const level = this.config.profile.levelMap[rawLevel];
      if (!isGovernmentLevel(level)) throw invalid('Catalogue agency level is not mapped for this provider profile');

      const servicesRaw = agencyRaw[fields.services];
      if (!Array.isArray(servicesRaw) || servicesRaw.length > MAX_SERVICES_PER_AGENCY) {
        throw invalid('Catalogue services list is missing or oversized');
      }
      const agencyStatus = mapRemoteStatus(agencyRaw[fields.agencyStatus], this.config.profile.serviceStatusMap);

      const services: GovCatalogueServicePayload[] = servicesRaw.map((serviceRaw) => {
        if (!isRecord(serviceRaw)) throw invalid('Catalogue service entry is not an object');
        const serviceStatus = mapRemoteStatus(serviceRaw[fields.serviceStatus], this.config.profile.serviceStatusMap);
        const catalogueFieldsRaw = serviceRaw[fields.fields];
        if (!Array.isArray(catalogueFieldsRaw) || catalogueFieldsRaw.length > MAX_FIELDS_PER_SERVICE) {
          throw invalid('Catalogue fields list is missing or oversized');
        }
        const parsedFields: GovCatalogueFieldPayload[] = catalogueFieldsRaw.map((fieldRaw, index) => {
          if (!isRecord(fieldRaw)) throw invalid('Catalogue field entry is not an object');
          const sortRaw = fields.fieldSortOrder ? fieldRaw[fields.fieldSortOrder] : undefined;
          return {
            key: requiredString(fieldRaw, fields.fieldKey, 'Field key', 128),
            label: requiredString(fieldRaw, fields.fieldLabel, 'Field label', 256),
            type: requiredString(fieldRaw, fields.fieldType, 'Field type', 32),
            required: fieldRaw[fields.fieldRequired] === true,
            helpText: optionalString(fieldRaw, fields.fieldHelp),
            options: fields.fieldOptions ? (fieldRaw[fields.fieldOptions] ?? null) : null,
            sortOrder: typeof sortRaw === 'number' && Number.isFinite(sortRaw) ? Math.trunc(sortRaw) : index,
          };
        });

        return {
          providerServiceCode: requiredString(serviceRaw, fields.serviceCode, 'Service code', 128),
          name: requiredString(serviceRaw, fields.serviceName, 'Service name', 256),
          description: optionalString(serviceRaw, fields.serviceDescription),
          amount: optionalAmount(serviceRaw, fields.serviceAmount),
          amountLabel: optionalString(serviceRaw, fields.serviceAmountLabel, 256),
          currency: optionalCurrency(serviceRaw, fields.serviceCurrency) ?? 'NGN',
          instructions: optionalString(serviceRaw, fields.serviceInstructions),
          processingInfo: optionalString(serviceRaw, fields.serviceProcessingInfo),
          status: serviceStatus.status,
          providerStatus: serviceStatus.verbatim,
          fields: parsedFields,
        };
      });

      return {
        providerCode: requiredString(agencyRaw, fields.agencyCode, 'Agency code', 128),
        name: requiredString(agencyRaw, fields.agencyName, 'Agency name', 256),
        level,
        stateCode: optionalString(agencyRaw, fields.agencyState, 80),
        lgaCode: optionalString(agencyRaw, fields.agencyLga, 120),
        status: agencyStatus.status,
        providerStatus: agencyStatus.verbatim,
        services,
      };
    });

    return { agencies };
  }

  async generateReference(request: GovReferenceRequest): Promise<GovReferenceResult> {
    const amount = normalizePayableAmount(request.amount);
    const fields = this.config.profile.requestFields;
    const body: Record<string, unknown> = {
      [fields.serviceCode]: request.providerServiceCode,
      [fields.amount]: amount,
      [fields.currency]: request.currency.toUpperCase(),
      [fields.payerName]: request.payer.name,
      [fields.idempotencyKey]: request.idempotencyKey,
    };
    if (request.payer.email) body[fields.payerEmail] = request.payer.email;
    if (request.payer.phone) body[fields.payerPhone] = request.payer.phone;
    if (request.customFields && Object.keys(request.customFields).length > 0) {
      body[fields.customFields] = request.customFields;
    }

    const json = await this.call('POST', 'reference generation', this.config.profile.endpoints.generateReference, body);
    if (!isRecord(json)) throw invalid('Reference response is not an object');
    const responseFields = this.config.profile.responseFields;

    const reference = requiredString(json, responseFields.reference, 'Provider reference', 128).trim();
    const amountRaw = optionalAmount(json, responseFields.amount);
    if (amountRaw === null || !decimalAmountsEqual(amountRaw, amount)) {
      throw invalid('Provider reference amount does not match the requested amount');
    }
    const currencyRaw = optionalCurrency(json, responseFields.currency);
    if (currencyRaw !== null && currencyRaw !== request.currency.toUpperCase()) {
      throw invalid('Provider reference currency does not match the requested currency');
    }
    const statusRaw = json[responseFields.status];
    const expiresRaw = optionalString(json, responseFields.expiresAt, 64);

    return {
      reference,
      amount: centsToDecimal(decimalToCents(amount)),
      currency: request.currency.toUpperCase(),
      providerStatus: typeof statusRaw === 'string' ? statusRaw : '',
      expiresAt: expiresRaw && !Number.isNaN(Date.parse(expiresRaw)) ? expiresRaw : null,
    };
  }

  async fetchStatus(reference: string): Promise<GovStatusResult> {
    const clean = reference.trim();
    if (clean === '' || clean.length > 128) throw invalid('A provider reference is required');
    const path = this.config.profile.endpoints.status.replace('{reference}', encodeURIComponent(clean));
    const json = await this.call('GET', 'status check', path);
    if (!isRecord(json)) throw invalid('Status response is not an object');
    const responseFields = this.config.profile.responseFields;

    const echoed = json[responseFields.reference];
    if (typeof echoed === 'string' && echoed.trim() !== '' && echoed.trim() !== clean) {
      throw invalid('Status response reference does not match the requested reference');
    }
    const mapped = mapPaymentStatus(json[responseFields.status], this.config.profile.paymentStatusMap);
    const paidRaw = responseFields.paidAt ? json[responseFields.paidAt] : null;

    return {
      reference: clean,
      status: mapped.status,
      providerStatus: mapped.verbatim ?? '',
      amount: optionalAmount(json, responseFields.amount),
      currency: optionalCurrency(json, responseFields.currency),
      paidAt: typeof paidRaw === 'string' && !Number.isNaN(Date.parse(paidRaw)) ? paidRaw : null,
    };
  }

  async verifyNotification(input: { rawBody: string; signature: string | null }): Promise<GovNotification> {
    const { rawBody, signature } = input;
    const algorithm = this.config.profile.signatureAlgorithm;
    // Verify BEFORE parsing: an unverifiable notification is never trusted.
    if (!signature || !algorithm) {
      throw new GovProviderError('SIGNATURE_INVALID', 'Notification signature is missing or cannot be verified');
    }
    const expected = computeRemitaSignature(algorithm, this.config.apiSecret, rawBody);
    if (!signaturesEqual(expected, signature)) {
      throw new GovProviderError('SIGNATURE_INVALID', 'Notification signature is invalid');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody) as unknown;
    } catch {
      throw invalid('Notification body is not valid JSON');
    }
    if (!isRecord(parsed)) throw invalid('Notification body is not an object');
    const fields = this.config.profile.notificationFields;
    const mapped = mapPaymentStatus(parsed[fields.status], this.config.profile.paymentStatusMap);

    return {
      reference: requiredString(parsed, fields.reference, 'Notification reference', 128).trim(),
      status: mapped.status,
      providerStatus: mapped.verbatim ?? '',
      amount: optionalAmount(parsed, fields.amount),
      currency: optionalCurrency(parsed, fields.currency),
      eventId: optionalString(parsed, fields.eventId, 256),
    };
  }
}

/* ------------------------------------------------------------------ */
/* Configuration resolution (env-only; fail-closed)                    */
/* ------------------------------------------------------------------ */

function profileString(value: unknown, what: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`profile.${what}`);
  return value;
}

function profileOptionalString(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new Error('profile optional field');
  return value === '' ? null : value;
}

function profileMap<T extends string>(value: unknown, allowed: readonly T[]): Record<string, T> {
  if (!isRecord(value)) throw new Error('profile map');
  const out: Record<string, T> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== 'string' || !(allowed as readonly string[]).includes(entry)) {
      throw new Error('profile map value');
    }
    out[key] = entry as T;
  }
  return out;
}

function relativeEndpoint(value: unknown, what: string): string {
  const path = profileString(value, what);
  if (!path.startsWith('/') || path.includes('://') || path.includes('\\')) {
    throw new Error(`profile endpoint ${what} must be a relative path`);
  }
  return path;
}

/** Parse + structurally validate the operator-supplied profile JSON. Throws on any defect. */
export function parseRemitaProfile(raw: unknown): RemitaProviderProfile {
  if (!isRecord(raw)) throw new Error('profile must be an object');
  const endpoints = raw.endpoints as Record<string, unknown>;
  const requestFields = raw.requestFields as Record<string, unknown>;
  const responseFields = raw.responseFields as Record<string, unknown>;
  const notificationFields = raw.notificationFields as Record<string, unknown>;
  const catalogueFields = raw.catalogueFields as Record<string, unknown>;
  if (!isRecord(endpoints) || !isRecord(requestFields) || !isRecord(responseFields) || !isRecord(notificationFields) || !isRecord(catalogueFields)) {
    throw new Error('profile sections');
  }
  const algorithmRaw = raw.signatureAlgorithm;
  if (algorithmRaw !== null && algorithmRaw !== undefined && algorithmRaw !== 'hmac-sha256' && algorithmRaw !== 'sha512-prefix') {
    throw new Error('profile signatureAlgorithm');
  }

  return {
    endpoints: {
      catalogue: relativeEndpoint(endpoints.catalogue, 'catalogue'),
      generateReference: relativeEndpoint(endpoints.generateReference, 'generateReference'),
      status: relativeEndpoint(endpoints.status, 'status'),
    },
    merchantHeader: profileString(raw.merchantHeader, 'merchantHeader'),
    signatureHeader: profileOptionalString(raw.signatureHeader),
    signatureAlgorithm: (algorithmRaw ?? null) as RemitaSignatureAlgorithm | null,
    requestFields: {
      serviceCode: profileString(requestFields.serviceCode, 'requestFields.serviceCode'),
      amount: profileString(requestFields.amount, 'requestFields.amount'),
      currency: profileString(requestFields.currency, 'requestFields.currency'),
      payerName: profileString(requestFields.payerName, 'requestFields.payerName'),
      payerEmail: profileString(requestFields.payerEmail, 'requestFields.payerEmail'),
      payerPhone: profileString(requestFields.payerPhone, 'requestFields.payerPhone'),
      idempotencyKey: profileString(requestFields.idempotencyKey, 'requestFields.idempotencyKey'),
      customFields: profileString(requestFields.customFields, 'requestFields.customFields'),
    },
    responseFields: {
      reference: profileString(responseFields.reference, 'responseFields.reference'),
      amount: profileString(responseFields.amount, 'responseFields.amount'),
      currency: profileString(responseFields.currency, 'responseFields.currency'),
      status: profileString(responseFields.status, 'responseFields.status'),
      expiresAt: profileOptionalString(responseFields.expiresAt),
      paidAt: profileOptionalString(responseFields.paidAt),
    },
    notificationFields: {
      reference: profileString(notificationFields.reference, 'notificationFields.reference'),
      status: profileString(notificationFields.status, 'notificationFields.status'),
      amount: profileString(notificationFields.amount, 'notificationFields.amount'),
      currency: profileString(notificationFields.currency, 'notificationFields.currency'),
      eventId: profileOptionalString(notificationFields.eventId),
    },
    catalogueFields: {
      agencies: profileString(catalogueFields.agencies, 'catalogueFields.agencies'),
      agencyCode: profileString(catalogueFields.agencyCode, 'catalogueFields.agencyCode'),
      agencyName: profileString(catalogueFields.agencyName, 'catalogueFields.agencyName'),
      agencyLevel: profileString(catalogueFields.agencyLevel, 'catalogueFields.agencyLevel'),
      agencyState: profileOptionalString(catalogueFields.agencyState),
      agencyLga: profileOptionalString(catalogueFields.agencyLga),
      agencyStatus: profileString(catalogueFields.agencyStatus, 'catalogueFields.agencyStatus'),
      services: profileString(catalogueFields.services, 'catalogueFields.services'),
      serviceCode: profileString(catalogueFields.serviceCode, 'catalogueFields.serviceCode'),
      serviceName: profileString(catalogueFields.serviceName, 'catalogueFields.serviceName'),
      serviceStatus: profileString(catalogueFields.serviceStatus, 'catalogueFields.serviceStatus'),
      serviceDescription: profileOptionalString(catalogueFields.serviceDescription),
      serviceAmount: profileOptionalString(catalogueFields.serviceAmount),
      serviceAmountLabel: profileOptionalString(catalogueFields.serviceAmountLabel),
      serviceCurrency: profileOptionalString(catalogueFields.serviceCurrency),
      serviceInstructions: profileOptionalString(catalogueFields.serviceInstructions),
      serviceProcessingInfo: profileOptionalString(catalogueFields.serviceProcessingInfo),
      fields: profileString(catalogueFields.fields, 'catalogueFields.fields'),
      fieldKey: profileString(catalogueFields.fieldKey, 'catalogueFields.fieldKey'),
      fieldLabel: profileString(catalogueFields.fieldLabel, 'catalogueFields.fieldLabel'),
      fieldType: profileString(catalogueFields.fieldType, 'catalogueFields.fieldType'),
      fieldRequired: profileString(catalogueFields.fieldRequired, 'catalogueFields.fieldRequired'),
      fieldHelp: profileOptionalString(catalogueFields.fieldHelp),
      fieldOptions: profileOptionalString(catalogueFields.fieldOptions),
      fieldSortOrder: profileOptionalString(catalogueFields.fieldSortOrder),
    },
    levelMap: profileMap(raw.levelMap, GOVERNMENT_LEVEL_VALUES),
    serviceStatusMap: profileMap(raw.serviceStatusMap, ['AVAILABLE', 'UNAVAILABLE', 'DISABLED', 'UNKNOWN'] as const),
    paymentStatusMap: profileMap(raw.paymentStatusMap, ['PAID', 'PENDING', 'FAILED', 'UNKNOWN'] as const),
  };
}

/**
 * Resolve the Remita sandbox configuration from the environment.
 * Returns null (NOT_CONFIGURED) when anything required is missing or
 * invalid, and always null for the PRODUCTION environment in this slice.
 * The secret is read here and never exposed beyond the adapter instance.
 */
export function resolveRemitaConfig(env: NodeJS.ProcessEnv = process.env): RemitaConfig | null {
  if (desiredGovEnvironment(env) !== 'SANDBOX') return null;

  const baseUrlRaw = String(env.WMPC_REMITA_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const merchantId = String(env.WMPC_REMITA_MERCHANT_ID ?? '').trim();
  const apiSecret = String(env.WMPC_REMITA_API_SECRET ?? '');
  const profileRaw = String(env.WMPC_REMITA_PROFILE_JSON ?? '').trim();
  if (!baseUrlRaw || !merchantId || !apiSecret || !profileRaw) return null;

  let baseUrl: URL;
  try {
    baseUrl = new URL(baseUrlRaw);
  } catch {
    return null;
  }
  const isLoopback = baseUrl.hostname === '127.0.0.1' || baseUrl.hostname === 'localhost';
  if (baseUrl.protocol !== 'https:' && !(baseUrl.protocol === 'http:' && isLoopback)) return null;
  if (baseUrl.username || baseUrl.password) return null;

  let profile: RemitaProviderProfile;
  try {
    profile = parseRemitaProfile(JSON.parse(profileRaw) as unknown);
  } catch {
    return null;
  }

  return { environment: 'SANDBOX', baseUrl: baseUrlRaw, merchantId, apiSecret, profile };
}

/** Resolve a ready-to-use provider adapter, or null when not configured (fail-closed). */
export function resolveGovProvider(env: NodeJS.ProcessEnv = process.env): GovProvider | null {
  const config = resolveRemitaConfig(env);
  return config ? new RemitaAdapter(config) : null;
}

/** True when a usable sandbox adapter can be built from this environment. Pure reading of env. */
export function isRemitaConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return resolveRemitaConfig(env) !== null;
}
