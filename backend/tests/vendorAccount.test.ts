import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { encryptSensitivePayload, sanitizeForAuditAndLogs } from '../src/services/giftCardTrading/securityCrypto.js';
import { stripSecrets } from '../src/services/identitySecurity/crypto.js';
import {
  resolveVendorAccountNumber,
  vendorAccountHasPayoutDetails,
  vendorAccountMask,
  vendorBankCode,
  vendorBankCodeOrNull,
} from '../src/services/vendorAccount.service.js';

const originalMasterKey = process.env.SECRETS_MASTER_KEY;

beforeEach(() => {
  process.env.SECRETS_MASTER_KEY = 'vendor-account-unit-test-master-key';
});

afterEach(() => {
  if (originalMasterKey === undefined) delete process.env.SECRETS_MASTER_KEY;
  else process.env.SECRETS_MASTER_KEY = originalMasterKey;
});

describe('vendor protected account compatibility', () => {
  it('reads legacy plaintext only for pre-protected rows and masks it', () => {
    const row = {
      bank_account_identifier: '0123456789',
      account_holder_name: 'Legacy Vendor',
    };
    expect(resolveVendorAccountNumber(row)).toBe('0123456789');
    expect(vendorAccountHasPayoutDetails(row)).toBe(true);
    expect(vendorAccountMask(row)).toBe('••••6789');
  });

  it('uses one bank-code precedence for fingerprints and dispatch', () => {
    expect(vendorBankCode(JSON.stringify({ bank_code: '032' }), null)).toBe('032');
    expect(vendorBankCode(JSON.stringify({ bank_code: '032' }), '001')).toBe('001');
    expect(vendorBankCode(JSON.stringify({ bank_code: '032' }), 'VENDOR')).toBe('032');
    expect(vendorBankCode(JSON.stringify({ gateway: 'PAYSTACK' }), null, '001')).toBe('001');
    expect(vendorBankCode(JSON.stringify({ bank_code: '032' }), null, '001')).toBe('032');
    expect(vendorBankCodeOrNull(JSON.stringify({ gateway: 'PAYSTACK' }), null)).toBeNull();
    expect(vendorBankCode(null, null)).toBe('VENDOR');
  });

  it('prefers a readable protected value over a legacy value', () => {
    const protectedNumber = '9876543210';
    const row = {
      bank_account_identifier: '0123456789',
      encrypted_account_number: encryptSensitivePayload({ accountNumber: protectedNumber }),
      masked_account_number: '••••••3210',
      account_holder_name: 'Protected Vendor',
    };
    expect(resolveVendorAccountNumber(row)).toBe(protectedNumber);
    expect(vendorAccountMask(row)).toBe('••••••3210');
  });

  it('never returns a raw or placeholder stored mask', () => {
    const legacy = {
      bank_account_identifier: '0123456789',
      masked_account_number: '0123456789',
      account_holder_name: 'Legacy Vendor',
    };
    expect(vendorAccountMask(legacy)).toBe('••••6789');
    const protectedRow = {
      encrypted_account_number: encryptSensitivePayload({ accountNumber: '9876543210' }),
      masked_account_number: '******',
      account_holder_name: 'Protected Vendor',
    };
    expect(vendorAccountMask(protectedRow)).toBe('••••••3210');
    expect(vendorAccountMask({ masked_account_number: '******' })).toBeNull();
  });

  it('redacts raw account fields at both API and audit boundaries', () => {
    const raw = '0123456789';
    const response = stripSecrets({
      bank_account_identifier: raw,
      previousAccountNumber: raw,
      nested: { recipient_code: 'RCP_secret', provider_connection: '{"secret":true}' },
      maskedAccountNumber: '••••6789',
    });
    expect(JSON.stringify(response)).not.toContain(raw);
    expect(JSON.stringify(response)).not.toContain('RCP_secret');
    expect(JSON.stringify(response)).not.toContain('secret');
    expect(response.maskedAccountNumber).toBe('••••6789');
    const audit = sanitizeForAuditAndLogs({
      bank_account_identifier: raw,
      account_number_hash: 'fingerprint',
      provider_connection: 'provider-secret',
    });
    expect(JSON.stringify(audit)).not.toContain(raw);
    expect(JSON.stringify(audit)).not.toContain('fingerprint');
    expect(JSON.stringify(audit)).not.toContain('provider-secret');
  });

  it('fails closed for corrupt or incomplete protected envelopes', () => {
    for (const encrypted of [
      'v1:not-a-valid-envelope',
      encryptSensitivePayload({ accountNumber: 12345 }),
      encryptSensitivePayload({}),
    ]) {
      const row = {
        bank_account_identifier: '0123456789',
        encrypted_account_number: encrypted,
        masked_account_number: '••••6789',
        account_holder_name: 'Broken Vendor',
      };
      expect(resolveVendorAccountNumber(row)).toBeNull();
      expect(vendorAccountHasPayoutDetails(row)).toBe(false);
      expect(vendorAccountMask(row)).toBeNull();
    }
  });
});
