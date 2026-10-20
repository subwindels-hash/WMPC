// ============================================================
// Authorized Bank Verification & NGN Payout Transfer Adapter Layer
//
// Integrates with real Nigerian payout rails:
//   • Paystack Transfers API (`https://api.paystack.co`)
//   • Flutterwave Transfers v3 API (`https://api.flutterwave.com/v3`)
//
// Critical financial invariants:
//   • Fails closed (`503 PAYOUT_PROVIDER_NOT_CONFIGURED`) when credentials
//     are missing — never fabricates bank resolution or bank payouts.
//   • Transfer initiation returning `queued` / `pending` / `otp` maps to
//     `PROCESSING`, NEVER `COMPLETED`. A withdrawal becomes `COMPLETED` ONLY
//     when Paystack/Flutterwave confirms final `success` / `SUCCESSFUL`.
//   • Webhook verification enforces constant-time HMAC-SHA512 (`x-paystack-signature`)
//     or `verif-hash` validation.
// ============================================================

import { createHmac } from 'crypto';
import type { WalletWithdrawalStatus } from '@prisma/client';
import { createError } from '../../middleware/errorHandler.js';
import { readGiftCardTradingVaultSecret } from './providerAdapter.js';
import { parseScaledBigInt, formatMinor2 } from './decimalMoney.js';
import { sanitizeForAuditAndLogs, verifyHexSignatureConstantTime } from './securityCrypto.js';

export type PayoutGatewayCode = 'PAYSTACK' | 'FLUTTERWAVE';

export interface SupportedBankItem {
  code: string;
  name: string;
  country: string;
  currency: string;
}

export interface ResolvedBankAccount {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  recipientCode?: string | null;
}

export interface TransferInitiationRequest {
  reference: string;
  amountNgn: string;
  currency: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  recipientCode?: string | null;
  narration: string;
}

export interface TransferStatusResult {
  reference: string;
  providerTransferCode?: string | null;
  providerStatus: string;
  mappedStatus: WalletWithdrawalStatus;
  amountNgn?: string | null;
  failureReason?: string | null;
  recipientCode?: string | null;
  sanitizedPayload: Record<string, unknown>;
}

export interface VerifiedPayoutWebhook {
  eventId: string;
  eventType: string;
  reference: string;
  providerTransferCode?: string | null;
  providerStatus: string;
  mappedStatus: WalletWithdrawalStatus;
  amountNgn?: string | null;
  failureReason?: string | null;
  sanitizedPayload: Record<string, unknown>;
}

export interface BankPayoutProviderAdapter {
  readonly gateway: PayoutGatewayCode;
  isConfigured(): Promise<boolean>;
  listBanks(): Promise<SupportedBankItem[]>;
  verifyBankAccount(
    bankCode: string,
    bankName: string,
    accountNumber: string,
  ): Promise<ResolvedBankAccount>;
  initiateTransfer(req: TransferInitiationRequest): Promise<TransferStatusResult>;
  getTransferStatus(reference: string): Promise<TransferStatusResult>;
  verifyAndParseWebhook(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedPayoutWebhook>;
}

async function payoutFetch(
  url: string,
  init: RequestInit,
  timeoutMs = 12_000,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = { raw: text.slice(0, 300) };
      }
    }
    return { status: res.status, body: parsed };
  } catch (err) {
    const e = err as Error;
    if (e.name === 'AbortError' || /abort/i.test(e.message)) {
      throw createError(504, 'PAYOUT_PROVIDER_TIMEOUT', 'Payout gateway request timed out');
    }
    throw createError(502, 'PAYOUT_PROVIDER_UNREACHABLE', `Payout gateway error: ${sanitizeForAuditAndLogs(e.message)}`);
  } finally {
    clearTimeout(timer);
  }
}

function resolvePayoutBaseUrl(envVarValue: string | undefined, prodDefault: string): string {
  if (!envVarValue || !envVarValue.trim()) return prodDefault;
  const parsed = new URL(envVarValue.trim());
  const isLoopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
  if (parsed.protocol !== 'https:' && !(isLoopback && process.env.NODE_ENV !== 'production')) {
    throw createError(400, 'INSECURE_PAYOUT_URL', 'Payout gateway base URL must use HTTPS');
  }
  return parsed.toString().replace(/\/+$/, '');
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return Array.isArray(v) ? v[0] : v;
  }
  return undefined;
}

export function mapPayoutProviderStatus(rawStatus: string): WalletWithdrawalStatus {
  const s = String(rawStatus || '').trim().toLowerCase();
  switch (s) {
    case 'success':
    case 'successful':
    case 'completed':
      return 'COMPLETED';
    case 'failed':
    case 'rejected':
    case 'abandoned':
      return 'FAILED';
    case 'reversed':
      return 'REVERSED';
    case 'pending':
    case 'queued':
    case 'otp':
    case 'processing':
    case 'new':
    default:
      return 'PROCESSING';
  }
}

// ============================================================
// Paystack Transfers Adapter
// ============================================================

export class PaystackTransferAdapter implements BankPayoutProviderAdapter {
  readonly gateway: PayoutGatewayCode = 'PAYSTACK';

  private async resolveSecretKey(): Promise<string | null> {
    if (process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_SECRET_KEY.trim()) {
      return process.env.PAYSTACK_SECRET_KEY.trim();
    }
    return readGiftCardTradingVaultSecret('paystack.secret_key');
  }

  private async requireSecretKey(): Promise<{ secretKey: string; baseUrl: string }> {
    const secretKey = await this.resolveSecretKey();
    if (!secretKey) {
      throw createError(
        503,
        'PAYOUT_PROVIDER_NOT_CONFIGURED',
        'Paystack payout credentials are not configured in this environment',
      );
    }
    const baseUrl = resolvePayoutBaseUrl(process.env.PAYSTACK_API_BASE_URL, 'https://api.paystack.co');
    return { secretKey, baseUrl };
  }

  async isConfigured(): Promise<boolean> {
    return Boolean(await this.resolveSecretKey());
  }

  async listBanks(): Promise<SupportedBankItem[]> {
    const { secretKey, baseUrl } = await this.requireSecretKey();
    const res = await payoutFetch(`${baseUrl}/bank?country=nigeria`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
    });
    if (res.status < 200 || res.status >= 300 || res.body.status === false) {
      throw createError(502, 'BANK_LIST_FETCH_FAILED', 'Unable to fetch supported banks from Paystack');
    }
    const rows = Array.isArray(res.body.data) ? (res.body.data as Record<string, unknown>[]) : [];
    return rows.map((b) => ({
      code: String(b.code ?? ''),
      name: String(b.name ?? ''),
      country: 'NG',
      currency: String(b.currency ?? 'NGN'),
    }));
  }

  async verifyBankAccount(
    bankCode: string,
    bankName: string,
    accountNumber: string,
  ): Promise<ResolvedBankAccount> {
    const { secretKey, baseUrl } = await this.requireSecretKey();
    const cleanAccount = accountNumber.replace(/\s+/g, '');
    if (!/^\d{10}$/.test(cleanAccount)) {
      throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Nigerian NUBAN bank account number must be 10 digits');
    }

    const resolveRes = await payoutFetch(
      `${baseUrl}/bank/resolve?account_number=${encodeURIComponent(cleanAccount)}&bank_code=${encodeURIComponent(bankCode)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
      },
    );
    if (resolveRes.status < 200 || resolveRes.status >= 300 || resolveRes.body.status === false) {
      throw createError(
        400,
        'BANK_ACCOUNT_VERIFICATION_FAILED',
        String(resolveRes.body.message ?? 'Bank account could not be verified'),
      );
    }
    const resolvedData = (resolveRes.body.data ?? {}) as Record<string, unknown>;
    const accountName = String(resolvedData.account_name ?? '').trim();
    if (!accountName) {
      throw createError(400, 'BANK_ACCOUNT_VERIFICATION_FAILED', 'Bank resolution returned an empty account name');
    }

    // Create Paystack transfer recipient code immediately so transfers never pass raw bank numbers
    const recipientBody = JSON.stringify({
      type: 'nuban',
      name: accountName,
      account_number: cleanAccount,
      bank_code: bankCode,
      currency: 'NGN',
    });
    const recRes = await payoutFetch(`${baseUrl}/transferrecipient`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: recipientBody,
    });
    const recData = (recRes.body.data ?? {}) as Record<string, unknown>;
    const recipientCode = recData.recipient_code ? String(recData.recipient_code) : null;
    if (recRes.status < 200 || recRes.status >= 300 || recRes.body.status === false || !recipientCode) {
      throw createError(502, 'TRANSFER_RECIPIENT_CREATE_FAILED', 'Paystack did not create a bank transfer recipient');
    }

    return {
      bankCode,
      bankName,
      accountNumber: cleanAccount,
      accountName,
      recipientCode,
    };
  }

  async initiateTransfer(req: TransferInitiationRequest): Promise<TransferStatusResult> {
    const { secretKey, baseUrl } = await this.requireSecretKey();
    const amountKobo = parseScaledBigInt(req.amountNgn, 2, 'amountNgn');
    if (amountKobo <= 0n || amountKobo > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw createError(400, 'PAYOUT_AMOUNT_OUT_OF_RANGE', 'Paystack transfer amount is outside the supported range');
    }

    let recipientCode = req.recipientCode ?? null;
    if (!recipientCode) {
      const verified = await this.verifyBankAccount(req.bankCode, req.bankName, req.accountNumber);
      recipientCode = verified.recipientCode ?? null;
    }
    if (!recipientCode) {
      throw createError(502, 'TRANSFER_RECIPIENT_MISSING', 'Paystack transfer recipient code could not be created');
    }

    const body = JSON.stringify({
      source: 'balance',
      amount: Number(amountKobo),
      recipient: recipientCode,
      reference: req.reference,
      reason: req.narration,
      currency: req.currency,
    });
    const res = await payoutFetch(`${baseUrl}/transfer`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body,
    });

    if (res.status >= 500) {
      throw createError(502, 'PAYOUT_INITIATION_ERROR', `Paystack returned HTTP ${res.status}`);
    }
    if (res.status >= 400 || res.body.status === false) {
      return {
        reference: req.reference,
        providerStatus: 'failed',
        mappedStatus: 'FAILED',
        failureReason: String(res.body.message ?? 'Transfer rejected by Paystack'),
        recipientCode,
        sanitizedPayload: sanitizeForAuditAndLogs(res.body),
      };
    }

    const data = (res.body.data ?? {}) as Record<string, unknown>;
    const rawStatus = String(data.status ?? 'pending');
    // Critical invariant: initiation acceptance is ALWAYS held in PROCESSING until
    // verified via `/transfer/verify/:ref` or signed `transfer.success` webhook!
    const mappedStatus: WalletWithdrawalStatus =
      mapPayoutProviderStatus(rawStatus) === 'FAILED' ? 'FAILED' : 'PROCESSING';

    return {
      reference: req.reference,
      providerTransferCode: data.transfer_code ? String(data.transfer_code) : null,
      providerStatus: rawStatus,
      mappedStatus,
      recipientCode,
      sanitizedPayload: sanitizeForAuditAndLogs(res.body),
    };
  }

  async getTransferStatus(reference: string): Promise<TransferStatusResult> {
    const { secretKey, baseUrl } = await this.requireSecretKey();
    const res = await payoutFetch(
      `${baseUrl}/transfer/verify/${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
      },
    );
    if (res.status < 200 || res.status >= 300 || res.body.status === false) {
      throw createError(502, 'PAYOUT_VERIFY_FAILED', `Paystack verify returned HTTP ${res.status}`);
    }
    const data = (res.body.data ?? {}) as Record<string, unknown>;
    const rawStatus = String(data.status ?? 'pending');
    const rawKobo = data.amount == null ? null : String(data.amount);
    if (rawKobo !== null && !/^\d+$/.test(rawKobo)) {
      throw createError(502, 'PAYOUT_AMOUNT_INVALID', 'Paystack transfer status amount was not an integer kobo value');
    }
    return {
      reference,
      providerTransferCode: data.transfer_code ? String(data.transfer_code) : null,
      providerStatus: rawStatus,
      mappedStatus: mapPayoutProviderStatus(rawStatus),
      amountNgn: rawKobo !== null ? formatMinor2(BigInt(rawKobo)) : null,
      failureReason: data.reason_message
        ? String(data.reason_message)
        : data.failures
          ? JSON.stringify(sanitizeForAuditAndLogs(data.failures))
          : null,
      sanitizedPayload: sanitizeForAuditAndLogs(res.body),
    };
  }

  async verifyAndParseWebhook(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedPayoutWebhook> {
    const { secretKey } = await this.requireSecretKey();
    const rawStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
    const sig = getHeader(headers, 'x-paystack-signature') ?? '';
    const expected = createHmac('sha512', secretKey).update(rawStr).digest('hex');

    if (!verifyHexSignatureConstantTime(expected, sig)) {
      throw createError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Paystack HMAC-SHA512 webhook signature');
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawStr) as Record<string, unknown>;
    } catch {
      throw createError(400, 'INVALID_WEBHOOK_JSON', 'Invalid Paystack JSON webhook body');
    }

    const eventType = String(parsed.event ?? '');
    const data = (parsed.data ?? {}) as Record<string, unknown>;
    const reference = String(data.reference ?? '').trim();
    const eventId = String(parsed.id ?? data.id ?? `${eventType}:${reference}`).trim();

    if (!eventType || !reference) {
      throw createError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Paystack webhook missing event or transfer reference');
    }

    let mappedStatus: WalletWithdrawalStatus;
    if (eventType === 'transfer.success') {
      mappedStatus = 'COMPLETED';
    } else if (eventType === 'transfer.failed') {
      mappedStatus = 'FAILED';
    } else if (eventType === 'transfer.reversed') {
      mappedStatus = 'REVERSED';
    } else {
      mappedStatus = mapPayoutProviderStatus(String(data.status ?? 'pending'));
    }

    const rawKobo = data.amount == null ? null : String(data.amount);
    if (rawKobo !== null && !/^\d+$/.test(rawKobo)) {
      throw createError(400, 'INVALID_WEBHOOK_AMOUNT', 'Paystack transfer webhook amount must be an integer kobo value');
    }
    const amountKobo = rawKobo !== null ? BigInt(rawKobo) : null;

    return {
      eventId,
      eventType,
      reference,
      providerTransferCode: data.transfer_code ? String(data.transfer_code) : null,
      providerStatus: String(data.status ?? eventType),
      mappedStatus,
      amountNgn: amountKobo !== null ? formatMinor2(amountKobo) : null,
      failureReason: data.reason ? String(data.reason) : null,
      sanitizedPayload: sanitizeForAuditAndLogs(parsed),
    };
  }
}

// ============================================================
// Flutterwave Transfers v3 Adapter
// ============================================================

export class FlutterwaveTransferAdapter implements BankPayoutProviderAdapter {
  readonly gateway: PayoutGatewayCode = 'FLUTTERWAVE';

  private async resolveSecrets() {
    const secretKey =
      process.env.FLUTTERWAVE_SECRET_KEY?.trim() || (await readGiftCardTradingVaultSecret('flutterwave.secret_key'));
    const webhookHash =
      process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH?.trim() ||
      (await readGiftCardTradingVaultSecret('flutterwave.webhook_hash'));
    return { secretKey, webhookHash };
  }

  private async requireSecretKey() {
    const { secretKey, webhookHash } = await this.resolveSecrets();
    if (!secretKey) {
      throw createError(
        503,
        'PAYOUT_PROVIDER_NOT_CONFIGURED',
        'Flutterwave payout credentials are not configured in this environment',
      );
    }
    const baseUrl = resolvePayoutBaseUrl(
      process.env.FLUTTERWAVE_API_BASE_URL,
      'https://api.flutterwave.com/v3',
    );
    return { secretKey, webhookHash, baseUrl };
  }

  async isConfigured(): Promise<boolean> {
    const { secretKey } = await this.resolveSecrets();
    return Boolean(secretKey);
  }

  async listBanks(): Promise<SupportedBankItem[]> {
    const { secretKey, baseUrl } = await this.requireSecretKey();
    const res = await payoutFetch(`${baseUrl}/banks/NG`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
    });
    if (res.status < 200 || res.status >= 300) {
      throw createError(502, 'BANK_LIST_FETCH_FAILED', 'Unable to fetch supported banks from Flutterwave');
    }
    const rows = Array.isArray(res.body.data) ? (res.body.data as Record<string, unknown>[]) : [];
    return rows.map((b) => ({
      code: String(b.code ?? ''),
      name: String(b.name ?? ''),
      country: 'NG',
      currency: 'NGN',
    }));
  }

  async verifyBankAccount(
    bankCode: string,
    bankName: string,
    accountNumber: string,
  ): Promise<ResolvedBankAccount> {
    const { secretKey, baseUrl } = await this.requireSecretKey();
    const cleanAccount = accountNumber.replace(/\s+/g, '');
    if (!/^\d{10}$/.test(cleanAccount)) {
      throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Nigerian NUBAN bank account number must be 10 digits');
    }
    const res = await payoutFetch(`${baseUrl}/accounts/resolve`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ account_number: cleanAccount, account_bank: bankCode }),
    });
    if (res.status < 200 || res.status >= 300 || res.body.status !== 'success') {
      throw createError(
        400,
        'BANK_ACCOUNT_VERIFICATION_FAILED',
        String(res.body.message ?? 'Bank account verification failed'),
      );
    }
    const data = (res.body.data ?? {}) as Record<string, unknown>;
    const accountName = String(data.account_name ?? '').trim();
    if (!accountName) {
      throw createError(400, 'BANK_ACCOUNT_VERIFICATION_FAILED', 'Bank account name missing');
    }
    return { bankCode, bankName, accountNumber: cleanAccount, accountName };
  }

  async initiateTransfer(req: TransferInitiationRequest): Promise<TransferStatusResult> {
    const { secretKey, baseUrl } = await this.requireSecretKey();
    const exactAmount = formatMinor2(parseScaledBigInt(req.amountNgn, 2, 'amountNgn'));
    const body = JSON.stringify({
      account_bank: req.bankCode,
      account_number: req.accountNumber,
      amount: '__WMPC_EXACT_DECIMAL__',
      narration: req.narration,
      currency: req.currency,
      reference: req.reference,
    }).replace('"__WMPC_EXACT_DECIMAL__"', exactAmount);
    const res = await payoutFetch(`${baseUrl}/transfers`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body,
    });
    if (res.status >= 500) {
      throw createError(502, 'PAYOUT_INITIATION_ERROR', `Flutterwave returned HTTP ${res.status}`);
    }
    if (res.status >= 400 || res.body.status === 'error') {
      return {
        reference: req.reference,
        providerStatus: 'failed',
        mappedStatus: 'FAILED',
        failureReason: String(res.body.message ?? 'Transfer rejected by Flutterwave'),
        sanitizedPayload: sanitizeForAuditAndLogs(res.body),
      };
    }
    const data = (res.body.data ?? {}) as Record<string, unknown>;
    return {
      reference: req.reference,
      providerTransferCode: data.id != null ? String(data.id) : null,
      providerStatus: String(data.status ?? 'NEW'),
      mappedStatus: 'PROCESSING',
      sanitizedPayload: sanitizeForAuditAndLogs(res.body),
    };
  }

  async getTransferStatus(reference: string): Promise<TransferStatusResult> {
    const { secretKey, baseUrl } = await this.requireSecretKey();
    const res = await payoutFetch(
      `${baseUrl}/transfers?reference=${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
      },
    );
    if (res.status < 200 || res.status >= 300) {
      throw createError(502, 'PAYOUT_VERIFY_FAILED', `Flutterwave transfer verify HTTP ${res.status}`);
    }
    const list = Array.isArray(res.body.data) ? (res.body.data as Record<string, unknown>[]) : [];
    const item = list[0] ?? ((res.body.data ?? {}) as Record<string, unknown>);
    const rawStatus = String(item.status ?? 'PENDING');
    return {
      reference,
      providerTransferCode: item.id != null ? String(item.id) : null,
      providerStatus: rawStatus,
      mappedStatus: mapPayoutProviderStatus(rawStatus),
      amountNgn: item.amount != null ? formatMinor2(parseScaledBigInt(String(item.amount), 2, 'amount')) : null,
      failureReason: item.complete_message ? String(item.complete_message) : null,
      sanitizedPayload: sanitizeForAuditAndLogs(res.body),
    };
  }

  async verifyAndParseWebhook(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<VerifiedPayoutWebhook> {
    const { webhookHash } = await this.requireSecretKey();
    if (!webhookHash) {
      throw createError(503, 'WEBHOOK_SECRET_NOT_CONFIGURED', 'Flutterwave webhook secret hash is not configured');
    }
    const headerHash = getHeader(headers, 'verif-hash') ?? '';
    const expectedHex = Buffer.from(webhookHash, 'utf8').toString('hex');
    const receivedHex = Buffer.from(headerHash, 'utf8').toString('hex');
    if (!verifyHexSignatureConstantTime(expectedHex, receivedHex)) {
      throw createError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Flutterwave verif-hash webhook header');
    }
    const rawStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
    const parsed = JSON.parse(rawStr) as Record<string, unknown>;
    const data = (parsed.data ?? {}) as Record<string, unknown>;
    const reference = String(data.reference ?? '').trim();
    const eventType = String(parsed.event ?? 'transfer.completed');
    const eventId = String(data.id ?? `${eventType}:${reference}`);
    if (!reference) {
      throw createError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Flutterwave webhook missing transfer reference');
    }
    return {
      eventId,
      eventType,
      reference,
      providerTransferCode: data.id != null ? String(data.id) : null,
      providerStatus: String(data.status ?? 'PENDING'),
      mappedStatus: mapPayoutProviderStatus(String(data.status ?? 'PENDING')),
      amountNgn: data.amount != null ? String(data.amount) : null,
      failureReason: data.complete_message ? String(data.complete_message) : null,
      sanitizedPayload: sanitizeForAuditAndLogs(parsed),
    };
  }
}

export function getPayoutAdapter(gateway: PayoutGatewayCode = 'PAYSTACK'): BankPayoutProviderAdapter {
  return gateway === 'FLUTTERWAVE' ? new FlutterwaveTransferAdapter() : new PaystackTransferAdapter();
}
