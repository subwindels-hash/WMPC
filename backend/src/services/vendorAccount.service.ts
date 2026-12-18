import { decryptSensitivePayload, maskBankAccountNumber, safeBankAccountMask } from './giftCardTrading/securityCrypto.js';

/**
 * The payout rail still supports legacy rows which predate encrypted vendor
 * destinations. New writes never populate `bank_account_identifier`; existing
 * rows remain usable through this single, server-side compatibility reader.
 */
export interface VendorAccountIdentifierRow {
  bank_account_identifier?: string | null;
  encrypted_account_number?: string | null;
  masked_account_number?: string | null;
  account_holder_name?: string | null;
}

function connectionBankCode(providerConnection: string | null): string | null {
  if (!providerConnection) return null;
  try {
    const parsed = JSON.parse(providerConnection) as { bank_code?: unknown; bankCode?: unknown };
    const value = String(parsed.bank_code ?? parsed.bankCode ?? '').trim();
    return value || null;
  } catch {
    return null;
  }
}

/** Resolve a bank code without exposing provider connection JSON. */
export function vendorBankCodeOrNull(
  providerConnection: string | null,
  explicitBankCode?: string | null,
  fallbackBankCode?: string | null,
): string | null {
  const explicit = explicitBankCode?.trim();
  if (explicit && explicit !== 'VENDOR') return explicit;
  return connectionBankCode(providerConnection)
    ?? fallbackBankCode?.trim()
    ?? (explicit || null);
}

/** Resolve the effective bank code without exposing provider connection JSON. */
export function vendorBankCode(
  providerConnection: string | null,
  explicitBankCode?: string | null,
  fallbackBankCode?: string | null,
): string {
  return vendorBankCodeOrNull(providerConnection, explicitBankCode, fallbackBankCode) ?? 'VENDOR';
}

export function resolveVendorAccountNumber(row: VendorAccountIdentifierRow): string | null {
  if (row.encrypted_account_number) {
    try {
      const payload = decryptSensitivePayload<{ accountNumber?: unknown }>(row.encrypted_account_number);
      const value = typeof payload.accountNumber === 'string' ? payload.accountNumber.trim() : '';
      // A corrupt protected envelope must not silently fall back to a stale or
      // attacker-controlled legacy value.
      return value || null;
    } catch {
      return null;
    }
  }
  const legacy = row.bank_account_identifier?.trim();
  return legacy || null;
}

export function vendorAccountHasPayoutDetails(row: VendorAccountIdentifierRow): boolean {
  return Boolean(resolveVendorAccountNumber(row) && row.account_holder_name?.trim());
}

export function vendorAccountMask(row: VendorAccountIdentifierRow): string | null {
  const storedMask = safeBankAccountMask(row.masked_account_number);
  if (row.encrypted_account_number) {
    // Do not display a stale or raw mask when the protected value is corrupt.
    // The mask is optional for display; eligibility still requires decryption.
    const value = resolveVendorAccountNumber(row);
    if (!value) return null;
    return storedMask ?? maskBankAccountNumber(value);
  }
  const value = row.bank_account_identifier?.trim();
  if (value) {
    const digits = value.replace(/\D/g, '');
    const suffix = digits.slice(-4) || value.slice(-4);
    // Keep the vendor earnings/API mask compatible with existing clients. New
    // rows carry masked_account_number from maskBankAccountNumber; this fallback
    // is only for legacy plaintext rows. Never trust an unsafe stored mask.
    return storedMask ?? (suffix ? `••••${suffix}` : '••••');
  }
  // A mask-only legacy row can still be displayed, but an unsafe value is not
  // allowed to become an API response merely because it has a mask-like name.
  return storedMask;
}
