import { createHmac } from 'node:crypto';
import { expect } from 'vitest';
import { createServer, type Server } from 'node:http';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { runWithTenantContext, withTenantContext, type RequestContext } from '../src/config/database.js';
import { storeSecret } from '../src/services/secretsKeyManagement.service.js';
import { getWallet } from '../src/services/wallet.service.js';
import { createQuote, processProviderWebhook, submitRedemption } from '../src/services/giftCardTrading/giftCardTrading.service.js';
import { addVerifiedBankAccount, initiateWalletWithdrawal, listMyBankAccounts, processPayoutWebhook, verifyWithdrawalStatus } from '../src/services/giftCardTrading/withdrawal.service.js';

const db = tenantPrisma();
const CUSTOMER_CONTEXT: RequestContext = {
  tenantId: 1,
  userId: 1,
  platformRole: 'CUSTOMER',
  tenantRole: 'CUSTOMER',
  serviceIdentity: 'test.gift-card-trading',
};
let server: Server | null = null;
let apiBaseUrl = '';
let userId = 0;
let providerId = 0;
let productId = 0;
let providerSecrets = { apiKey: '', apiSecret: '', webhookSecret: '' };
let secretPrefix = '';
let submittedCredential = '';
const originalReleaseEnvironment = {
  WMPC_GIFT_CARD_TRADING_ENABLED: process.env.WMPC_GIFT_CARD_TRADING_ENABLED,
  WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: process.env.WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID,
  WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: process.env.WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID,
  WMPC_INSTANT_WITHDRAWALS_ENABLED: process.env.WMPC_INSTANT_WITHDRAWALS_ENABLED,
  WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID: process.env.WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID,
};

async function listenMockProvider() {
  server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const raw = Buffer.concat(chunks).toString('utf8');
    const body = raw ? JSON.parse(raw) as Record<string, unknown> : {};
    const send = (status: number, value: Record<string, unknown>) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    if (req.method === 'GET' && req.url === '/products') {
      send(200, { products: [{
        externalProductCode: 'MOCK-STEAM-USD',
        brand: 'Steam', name: 'Steam US', country: 'US', currency: 'USD',
        cardType: 'DIGITAL_CODE', cardFormat: 'DIGITAL', minValue: '10.00', maxValue: '500.00',
        allowVariableDenomination: true, requiresCode: true,
      }] });
      return;
    }
    if (req.method === 'POST' && req.url === '/quotes') {
      const cardAmountCents = BigInt(String(body.cardAmount).replace('.', ''));
      const grossKobo = cardAmountCents * 1000n;
      const grossAmountNgn = `${grossKobo / 100n}.${(grossKobo % 100n).toString().padStart(2, '0')}`;
      send(200, {
        providerQuoteRef: 'MOCK-QUOTE-1',
        exchangeRate: '1000.0000',
        grossAmountNgn,
        expiresAt: new Date(Date.now() + 240_000).toISOString(),
      });
      return;
    }
    if (req.method === 'POST' && req.url === '/redemptions') {
      submittedCredential = String(body.code ?? '');
      const redemptionUid = String(body.redemptionUid ?? '');
      send(200, { providerReference: `PROVIDER-${redemptionUid}`, status: 'accepted' });
      return;
    }
    if (req.method === 'GET' && req.url?.startsWith('/bank/resolve?')) {
      send(200, { status: true, data: { account_name: 'WMPC Test Beneficiary' } });
      return;
    }
    if (req.method === 'POST' && req.url === '/transferrecipient') {
      send(200, { status: true, data: { recipient_code: 'RCP_mock_123' } });
      return;
    }
    if (req.method === 'POST' && req.url === '/transfer') {
      send(200, { status: true, data: { transfer_code: 'TRF_mock_123', status: 'pending' } });
      return;
    }
    if (req.method === 'GET' && req.url?.startsWith('/transfer/verify/')) {
      send(200, { status: true, data: { transfer_code: 'TRF_mock_123', status: 'success', amount: 1000000 } });
      return;
    }
    send(404, { error: 'not found' });
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Mock provider failed to bind');
  apiBaseUrl = `http://127.0.0.1:${address.port}`;
}

async function clearFixtures() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await tx.secretEntry.deleteMany({ where: { key: { in: [`${secretPrefix}.api_key`, `${secretPrefix}.api_secret`, `${secretPrefix}.webhook_secret`] } } });
    await tx.walletLedger.deleteMany({ where: { wallet: { user_id: userId } } });
    await tx.walletWithdrawalWebhookEvent.deleteMany({});
    await tx.walletWithdrawal.deleteMany({ where: { user_id: userId } });
    await tx.customerBankAccount.deleteMany({ where: { user_id: userId } });
    await tx.giftCardTradeReconciliation.deleteMany({});
    await tx.giftCardTradeWebhookEvent.deleteMany({ where: { provider_code: `mock-${uniq()}` } });
    if (providerId) {
      await tx.giftCardTradeWebhookEvent.deleteMany({ where: { provider_id: providerId } });
      await tx.giftCardTradeStatusEvent.deleteMany({ where: { redemption: { provider_id: providerId } } });
      await tx.giftCardTradeRedemption.deleteMany({ where: { provider_id: providerId } });
      await tx.giftCardTradeQuote.deleteMany({ where: { provider_id: providerId } });
      await tx.giftCardTradeRateHistory.deleteMany({ where: { product: { provider_id: providerId } } });
      await tx.giftCardTradeProduct.deleteMany({ where: { provider_id: providerId } });
      await tx.giftCardTradeProvider.deleteMany({ where: { id: providerId } });
    }
    if (userId) {
      await tx.wallet.deleteMany({ where: { user_id: userId } });
      await tx.user.deleteMany({ where: { id: userId } });
    }
  });
}

describeDb('Third-party gift-card trade: quote → provider → signed settlement → WMPC ledger', () => {
  beforeAllDb(async () => {
    process.env.WMPC_GIFT_CARD_TRADING_ENABLED = 'true';
    process.env.WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID = 'test-only-provider-authorization-approval';
    process.env.WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID = 'test-only-provider-settlement-approval';
    // Session 39: withdrawals have their own release gate so trading can be
    // staged without letting customer money leave the platform.
    process.env.WMPC_INSTANT_WITHDRAWALS_ENABLED = 'true';
    process.env.WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID = 'test-only-instant-withdrawal-approval';
    process.env.SECRETS_MASTER_KEY = 'test-secrets-master-key-not-for-production';
    await listenMockProvider();
    const tag = uniq();
    const seeded = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const role = await tx.role.upsert({ where: { name: 'CUSTOMER' }, update: {}, create: { name: 'CUSTOMER', description: 'Customer' } });
      const user = await tx.user.create({
        data: { tenant_id: 1, email: `gc-trade-${tag}@example.test`, password_hash: 'x', first_name: 'Gift', last_name: 'Trader', role_id: role.id, account_status: 'ACTIVE' },
      });
      const provider = await tx.giftCardTradeProvider.create({
        data: {
          code: `mock-${tag}`,
          name: 'Mock authorized buyback provider (test only)',
          provider_type: 'BUYBACK_API',
          environment: 'SANDBOX',
          base_url: apiBaseUrl,
          is_enabled: true,
          health_status: 'HEALTHY',
          secret_key_prefix: `gift-card-trading.provider.mock-${tag}`,
          capabilities: { canQuote: true, canVerify: true, canRedeem: true, canSettle: true, canWebhook: true, canPollStatus: true, manualReviewOnly: false },
        },
      });
      const product = await tx.giftCardTradeProduct.create({
        data: {
          provider_id: provider.id,
          external_product_code: 'MOCK-STEAM-USD',
          brand: 'Steam', name: 'Steam US', country: 'US', currency: 'USD', card_type: 'DIGITAL_CODE', card_format: 'DIGITAL',
          min_value: '10.00', max_value: '500.00', allow_variable_denomination: true,
          rate_source: 'PROVIDER', rate_max_age_seconds: 3600, quote_ttl_seconds: 300,
          service_fee_type: 'PERCENT', service_fee_percent: '2.0000', service_fee_flat_ngn: '0.00', min_fee_ngn: '0.00',
          requires_code: true, availability_status: 'AVAILABLE', is_enabled: true,
        },
      });
      return { userId: user.id, providerId: provider.id, productId: product.id, prefix: provider.secret_key_prefix };
    });
    userId = seeded.userId;
    providerId = seeded.providerId;
    productId = seeded.productId;
    secretPrefix = seeded.prefix;
    providerSecrets = { apiKey: `key-${tag}`, apiSecret: `sign-${tag}`, webhookSecret: `webhook-${tag}` };
    await storeSecret(`${seeded.prefix}.api_key`, providerSecrets.apiKey, process.env.SECRETS_MASTER_KEY!, { category: 'payment' });
    await storeSecret(`${seeded.prefix}.api_secret`, providerSecrets.apiSecret, process.env.SECRETS_MASTER_KEY!, { category: 'payment' });
    await storeSecret(`${seeded.prefix}.webhook_secret`, providerSecrets.webhookSecret, process.env.SECRETS_MASTER_KEY!, { category: 'payment' });
  });

  afterAllDb(async () => {
    await clearFixtures();
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
    for (const [key, value] of Object.entries(originalReleaseEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    delete process.env.SECRETS_MASTER_KEY;
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_API_BASE_URL;
  });

  itDb('persists the quote snapshot and does not credit before settlement; duplicate webhook credits once', async () => {
    const quote = await createQuote({ userId, productId, cardAmount: '100.00' });
    expect(quote.exchangeRate).toBe('1000.0000');
    expect(quote.grossAmountNgn).toBe('100000.00');
    expect(quote.feesNgn).toBe('2000.00');
    expect(quote.netPayoutNgn).toBe('98000.00');

    const code = 'STEAM-SECRET-CODE-1234';
    const submitted = await submitRedemption({
      userId,
      quoteUid: quote.quoteUid,
      idempotencyKey: `gc-trade-idem-${uniq()}`,
      authorizedConfirmed: true,
      code,
    });
    expect(submitted.status).toBe('SUBMITTED');
    expect(JSON.stringify(submitted)).not.toContain(code);
    expect(submittedCredential).toBe(code); // provider received the secret only through its adapter

    const stored = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.giftCardTradeRedemption.findUnique({ where: { redemption_uid: submitted.redemptionId } }),
    );
    expect(stored?.encrypted_credentials).toBeTruthy();
    expect(stored?.encrypted_credentials).not.toContain(code);
    const before = await getWallet(userId);
    expect(Number(before?.balance)).toBe(0);

    const webhookPayload = JSON.stringify({
      eventId: 'mock-settlement-event-1',
      eventType: 'settlement_confirmed',
      data: {
        providerReference: submitted.providerReference,
        status: 'settlement_confirmed',
        settlementReference: 'MOCK-SETTLEMENT-1',
        settlementAmountNgn: '98000.00',
        approvedCardAmount: '100.00',
      },
    });
    const webhookTimestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', providerSecrets.webhookSecret).update(`${webhookTimestamp}.${webhookPayload}`).digest('hex');
    const callback = {
      providerCode: `mock-${providerSecrets.apiKey.split('-').at(-1)}`,
      rawBody: webhookPayload,
      headers: { 'x-provider-signature': signature, 'x-provider-timestamp': webhookTimestamp },
    };
    // Provider code includes a random tag; query it from the created provider.
    const codeRow = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.giftCardTradeProvider.findUnique({ where: { id: providerId }, select: { code: true } }),
    );
    const accepted = await processProviderWebhook({ ...callback, providerCode: codeRow!.code });
    expect((accepted as { redemption?: { status: string } }).redemption?.status).toBe('SETTLED');
    const after = await getWallet(userId);
    expect(Number(after?.balance)).toBe(98000);

    const replay = await processProviderWebhook({ ...callback, providerCode: codeRow!.code });
    expect((replay as { duplicate: boolean }).duplicate).toBe(true);
    const afterReplay = await getWallet(userId);
    expect(Number(afterReplay?.balance)).toBe(98000);
    const ledgerRows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletLedger.count({ where: { reference: `WMPC-GCTR-${submitted.redemptionId}` } }),
    );
    expect(ledgerRows).toBe(1);
  });

  itDb('rejects stale quotes and invalid webhook signatures without issuing any wallet credit', async () => {
    const quote = await createQuote({ userId, productId, cardAmount: '50.00' });
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.giftCardTradeQuote.update({ where: { quote_uid: quote.quoteUid }, data: { expires_at: new Date(Date.now() - 1000) } }),
    );
    await expect(submitRedemption({
      userId,
      quoteUid: quote.quoteUid,
      idempotencyKey: `gc-trade-expired-${uniq()}`,
      authorizedConfirmed: true,
      code: 'ANOTHER-SECRET-CODE',
    })).rejects.toMatchObject({ code: 'QUOTE_EXPIRED' });

    const bogus = JSON.stringify({ eventId: `bad-${uniq()}`, eventType: 'settled', data: { providerReference: 'none', status: 'settled' } });
    const provider = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.giftCardTradeProvider.findUniqueOrThrow({ where: { id: providerId } }));
    await expect(processProviderWebhook({ providerCode: provider.code, rawBody: bogus, headers: { 'x-provider-signature': '00', 'x-provider-timestamp': String(Math.floor(Date.now() / 1000)) } }))
      .rejects.toMatchObject({ code: 'INVALID_WEBHOOK_SIGNATURE' });
    const rejectedWebhookEvents = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.giftCardTradeWebhookEvent.count({ where: { provider_id: providerId, signature_valid: false } }),
    );
    expect(rejectedWebhookEvents).toBeGreaterThan(0);
    const wallet = await getWallet(userId);
    expect(Number(wallet?.balance)).toBe(98000);
  });

  itDb('rejects any attempt to submit third-party account credentials', async () => {
    const quote = await createQuote({ userId, productId, cardAmount: '20.00' });
    await expect(submitRedemption({
      userId,
      quoteUid: quote.quoteUid,
      idempotencyKey: `gc-trade-password-${uniq()}`,
      authorizedConfirmed: true,
      code: 'SAFE-CARD-CODE-9999',
      extraCredentials: { steamPassword: 'must-never-be-stored' },
    })).rejects.toMatchObject({ code: 'FORBIDDEN_ACCOUNT_CREDENTIALS' });
  });

  itDb('verifies a bank beneficiary and debits the existing wallet only after final payout confirmation', async () => {
    process.env.PAYSTACK_SECRET_KEY = 'test-paystack-key';
    process.env.PAYSTACK_API_BASE_URL = apiBaseUrl;
    const account = await addVerifiedBankAccount({
      userId,
      gateway: 'PAYSTACK',
      bankCode: '044',
      bankName: 'Access Bank',
      accountNumber: '0123456789',
      makeDefault: true,
    });
    expect(account.verification_status).toBe('VERIFIED');
    expect(account.masked_account_number).toContain('6789');
    expect(JSON.stringify(account)).not.toContain('0123456789');
    const list = await listMyBankAccounts(userId);
    expect(list).toHaveLength(1);

    const pending = await initiateWalletWithdrawal({
      userId,
      bankAccountId: account.id,
      amountNgn: '10000.00',
      idempotencyKey: `withdraw-idem-${uniq()}`,
      gateway: 'PAYSTACK',
    });
    expect(pending.status).toBe('PROCESSING');
    const held = await getWallet(userId);
    expect(Number(held?.balance)).toBe(98000);
    expect(Number(held?.availableBalance)).toBe(88000);
    const noPrematureDebit = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletLedger.count({ where: { reference: pending.reference } }),
    );
    expect(noPrematureDebit).toBe(0);

    const completed = await verifyWithdrawalStatus({ userId, withdrawalUid: pending.withdrawalId });
    expect(completed.status).toBe('COMPLETED');
    const after = await getWallet(userId);
    expect(Number(after?.balance)).toBe(88000);
    expect(Number(after?.frozenBalance)).toBe(0);
    const debitCount = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletLedger.count({ where: { reference: pending.reference, type: 'DEBIT', category: 'WITHDRAWAL' } }),
    );
    expect(debitCount).toBe(1);

    const reversedPayload = JSON.stringify({
      id: `reverse-${uniq()}`,
      event: 'transfer.reversed',
      data: { reference: pending.reference, transfer_code: 'TRF_mock_123', status: 'reversed', amount: 1000000 },
    });
    const payoutSignature = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!).update(reversedPayload).digest('hex');
    const reversed = await processPayoutWebhook({
      gateway: 'PAYSTACK',
      rawBody: reversedPayload,
      headers: { 'x-paystack-signature': payoutSignature },
    });
    expect((reversed as { withdrawal: { status: string } }).withdrawal.status).toBe('REVERSED');
    const restored = await getWallet(userId);
    expect(Number(restored?.balance)).toBe(98000);
    const reversalCount = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletLedger.count({ where: { reference: `${pending.reference}-REVERSAL`, category: 'ADJUSTMENT' } }),
    );
    expect(reversalCount).toBe(1);
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_API_BASE_URL;
  });
});
