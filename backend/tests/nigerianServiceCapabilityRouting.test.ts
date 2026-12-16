import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { availableNigerianServiceActions } from '../src/services/nigerianService.service.js';
import {
  NIGERIAN_PROVIDER_NAMES,
  getProvider,
  providerOperationCapabilities,
  providerSupportsOperation,
} from '../src/services/nigeria-providers/index.js';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

function order(provider: 'SANDBOX' | 'VTPASS' | 'TWILIO' | 'VONAGE' | 'AIRALO' | 'TRUPHONE' | 'RELOADLY' | 'HEROSMS', service_type: string, status: string, resource_status: string | null = null) {
  return { provider, service_type, status, resource_status } as Parameters<typeof availableNigerianServiceActions>[0];
}

describe('Nigerian-service provider capability routing', () => {
  it('publishes an explicit operation matrix for every registered provider', () => {
    expect(NIGERIAN_PROVIDER_NAMES.map((provider) => [provider, providerOperationCapabilities(provider)])).toEqual([
      ['SANDBOX', ['OTP_VERIFY', 'NUMBER_SEARCH', 'NUMBER_RELEASE', 'ESIM_PACKAGES', 'ESIM_USAGE', 'ESIM_INSTRUCTIONS', 'RESOURCE_TOP_UP', 'PROVIDER_REFUND']],
      ['VTPASS', []],
      ['TWILIO', ['OTP_VERIFY', 'NUMBER_SEARCH', 'NUMBER_RELEASE']],
      ['VONAGE', ['OTP_VERIFY', 'NUMBER_SEARCH', 'NUMBER_RELEASE']],
      ['AIRALO', ['ESIM_PACKAGES', 'ESIM_USAGE', 'ESIM_INSTRUCTIONS', 'PROVIDER_REFUND']],
      ['TRUPHONE', ['ESIM_PACKAGES', 'ESIM_USAGE', 'ESIM_INSTRUCTIONS', 'RESOURCE_TOP_UP']],
      ['RELOADLY', []],
      ['HEROSMS', ['OTP_VERIFY', 'NUMBER_SEARCH', 'NUMBER_RELEASE']],
    ]);
  });

  it('keeps optional adapter methods consistent with advertised money-moving operations', () => {
    for (const provider of NIGERIAN_PROVIDER_NAMES) {
      const adapter = getProvider(provider);
      expect(Boolean(adapter.topUpResource), `${provider} top-up drift`).toBe(providerSupportsOperation(provider, 'RESOURCE_TOP_UP'));
      expect(Boolean(adapter.refundOrder), `${provider} refund drift`).toBe(providerSupportsOperation(provider, 'PROVIDER_REFUND'));
    }
  });

  it('derives only valid customer actions from provider capability and order lifecycle', () => {
    expect(availableNigerianServiceActions(order('TWILIO', 'OTP', 'PROCESSING'))).toEqual(['OTP_VERIFY']);
    expect(availableNigerianServiceActions(order('VTPASS', 'OTP', 'PROCESSING'))).toEqual([]);
    expect(availableNigerianServiceActions(order('VONAGE', 'VIRTUAL_NUMBER', 'SUCCESS', 'ACTIVE'))).toEqual(['NUMBER_RELEASE']);
    expect(availableNigerianServiceActions(order('AIRALO', 'ESIM', 'SUCCESS'))).toEqual(['ESIM_USAGE', 'ESIM_INSTRUCTIONS']);
    expect(availableNigerianServiceActions(order('TRUPHONE', 'ESIM', 'SUCCESS'))).toEqual(['ESIM_USAGE', 'ESIM_INSTRUCTIONS', 'RESOURCE_TOP_UP']);
    expect(availableNigerianServiceActions(order('TRUPHONE', 'ESIM', 'PROCESSING'))).toEqual([]);
    expect(availableNigerianServiceActions(order('HEROSMS', 'OTP', 'PROCESSING'))).toEqual(['OTP_VERIFY']);
    expect(availableNigerianServiceActions(order('HEROSMS', 'VIRTUAL_NUMBER', 'SUCCESS', 'ACTIVE'))).toEqual(['NUMBER_RELEASE']);
  });

  it('removes dead-end HTTP 501 paths and makes the UI consume server-derived actions', () => {
    const service = read('backend/src/services/nigerianService.service.ts');
    // The services UI moved into a client component when the route gained
    // server-rendered metadata and FAQ schema; the action gate lives there.
    const customer = read('frontend/src/components/services/ServicesPage.client.tsx');
    expect(service).not.toContain('createError(501');
    // Actions stay server-derived from provider capability + order lifecycle.
    // The launch gate additionally blanks them for SANDBOX providers unless the
    // explicit legacy test mode is on, so a sandbox order can never advertise a
    // real money-moving action to the customer UI.
    expect(service).toContain('available_actions:');
    expect(service).toContain('availableNigerianServiceActions(order)');
    expect(service).toContain('legacyServiceTestMode()');
    expect(customer).toContain("available_actions?.includes('RESOURCE_TOP_UP')");
    expect(customer).toContain("available_actions?.includes('NUMBER_RELEASE')");
  });
});
