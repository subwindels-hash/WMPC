import { createHmac } from 'node:crypto';
import {
  GovProviderError,
  type GovCataloguePayload,
  type GovNotification,
  type GovPaymentStatus,
  type GovProvider,
  type GovReferenceRequest,
  type GovReferenceResult,
  type GovStatusResult,
} from '../../src/services/government/providerContract.js';

/**
 * TEST-ONLY fixture implementing the provider-neutral government contract.
 *
 * This is a test double, never wired into runtime configuration: the
 * production factory (`resolveGovProvider`) only builds the Remita
 * adapter from environment configuration. The fixture exists so contract
 * conformance and catalogue-sync behaviour can be proven without sandbox
 * credentials, and so its `TEST-RRR-…` references can never be mistaken
 * for real provider references.
 */
export const FIXTURE_GOV_SECRET = 'fixture-secret-for-tests-only';

/** Sign a raw notification body the way FixtureGovProvider.verifyNotification expects. */
export function signFixtureNotification(rawBody: string): string {
  return createHmac('sha256', FIXTURE_GOV_SECRET).update(rawBody, 'utf8').digest('hex');
}

export class FixtureGovProvider implements GovProvider {
  readonly provider = 'REMITA' as const;
  readonly environment = 'SANDBOX' as const;
  private readonly catalogue: GovCataloguePayload;
  private readonly issued = new Map<string, GovReferenceRequest>();

  /** Test observability: how many references were minted through this instance. */
  generateReferenceCalls = 0;
  /** Test override: return a status result for a reference, or null for default behaviour. */
  statusOverride: ((reference: string) => GovStatusResult | null) | null = null;

  constructor(catalogue: GovCataloguePayload) {
    this.catalogue = catalogue;
  }

  async discoverCatalogue(): Promise<GovCataloguePayload> {
    return this.catalogue;
  }

  async generateReference(request: GovReferenceRequest): Promise<GovReferenceResult> {
    this.generateReferenceCalls += 1;
    const reference = `TEST-RRR-${request.idempotencyKey}`;
    this.issued.set(reference, request);
    return {
      reference,
      amount: request.amount,
      currency: request.currency,
      providerStatus: 'CREATED',
      expiresAt: null,
    };
  }

  async fetchStatus(reference: string): Promise<GovStatusResult> {
    const overridden = this.statusOverride?.(reference);
    if (overridden) return overridden;
    const issued = this.issued.get(reference);
    if (!issued) {
      return { reference, status: 'UNKNOWN', providerStatus: 'NOT_FOUND', amount: null, currency: null, paidAt: null };
    }
    return {
      reference,
      status: 'PAID',
      providerStatus: 'PAID',
      amount: issued.amount,
      currency: issued.currency,
      paidAt: new Date().toISOString(),
    };
  }

  async verifyNotification(input: { rawBody: string; signature: string | null }): Promise<GovNotification> {
    const expected = createHmac('sha256', FIXTURE_GOV_SECRET).update(input.rawBody, 'utf8').digest('hex');
    if (!input.signature || input.signature.toLowerCase() !== expected) {
      throw new GovProviderError('SIGNATURE_INVALID', 'Fixture notification signature is invalid');
    }
    const parsed = JSON.parse(input.rawBody) as Record<string, unknown>;
    const status = (typeof parsed.status === 'string' ? parsed.status : 'UNKNOWN') as GovPaymentStatus;
    return {
      reference: String(parsed.reference ?? ''),
      status: status === 'PAID' || status === 'PENDING' || status === 'FAILED' ? status : 'UNKNOWN',
      providerStatus: typeof parsed.status === 'string' ? parsed.status : '',
      amount: typeof parsed.amount === 'string' ? parsed.amount : null,
      currency: typeof parsed.currency === 'string' ? parsed.currency : null,
      eventId: typeof parsed.eventId === 'string' ? parsed.eventId : null,
    };
  }
}

/** Two-agency fixture catalogue used by sync tests (TEST-SYNC codes only). */
export function fixtureSyncCatalogue(): GovCataloguePayload {
  return {
    agencies: [
      {
        providerCode: 'TEST-SYNC-FED',
        name: 'Fixture Federal Agency',
        level: 'FEDERAL',
        stateCode: null,
        lgaCode: null,
        status: 'AVAILABLE',
        providerStatus: 'ACTIVE',
        services: [
          {
            providerServiceCode: 'TEST-SYNC-FED-SVC',
            name: 'Fixture federal service',
            description: 'Test fixture service',
            amount: '2500.00',
            amountLabel: null,
            currency: 'NGN',
            instructions: null,
            processingInfo: null,
            status: 'AVAILABLE',
            providerStatus: 'ACTIVE',
            fields: [
              { key: 'payer_name', label: 'Payer name', type: 'TEXT', required: true, helpText: null, options: null, sortOrder: 1 },
              { key: 'tax_id', label: 'Tax ID', type: 'TEXT', required: false, helpText: 'As shown on tax documents', options: null, sortOrder: 2 },
            ],
          },
        ],
      },
      {
        providerCode: 'TEST-SYNC-STATE',
        name: 'Fixture State Agency',
        level: 'STATE',
        stateCode: 'LAGOS',
        lgaCode: null,
        // Unknown remote status must persist fail-closed as UNAVAILABLE.
        status: 'UNKNOWN',
        providerStatus: 'SOMETHING_NEW',
        services: [],
      },
    ],
  };
}
