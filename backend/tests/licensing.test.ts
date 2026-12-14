import { createDecipheriv, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getServiceContext, withTenantContext } from '../src/config/database.js';
import { bindLicenseLines, checkLicenseReplay, issuePaidLicenses, rightWindow, termsDigest } from '../src/services/licensing.service.js';
import { settleGatewayPaymentSuccess } from '../src/services/paymentGateway.service.js';
import { payOrderWithWallet } from '../src/services/order.service.js';

const start = new Date('2024-01-31T09:10:11Z');
it('clamps calendar months and uses an exclusive UTC deadline', () => {
  expect(rightWindow(start, { mode: 'FINITE', unit: 'MONTH', count: 1 }).ends_at?.toISOString()).toBe('2024-02-29T09:10:11.000Z');
  expect(rightWindow(start, { mode: 'FINITE', unit: 'DAY', count: 30 }).ends_at?.toISOString()).toBe('2024-03-01T09:10:11.000Z');
});
it.each([[2024,29],[2025,28]])('restores the monthly UTC support anchor after February %i', (year,last) => {
  const month = {mode:'FINITE',unit:'MONTH',count:1} as const;
  const feb = rightWindow(new Date(`${year}-01-31T23:59:59Z`),month,31).ends_at!;
  expect(feb.getUTCDate()).toBe(last);
  expect(rightWindow(feb,month,31).ends_at?.toISOString()).toBe(`${year}-03-31T23:59:59.000Z`);
});
it('distinguishes excluded from perpetual even though both have no deadline', () => {
  expect(rightWindow(start, { mode: 'NONE' }).starts_at).toBeNull();
  expect(rightWindow(start, { mode: 'PERPETUAL' }).starts_at).toEqual(start);
});
it('acceptance binds nested terms independently of JSONB key order', () => {
  expect(termsDigest({ use: { mode: 'FINITE', count: 12 } })).toBe(termsDigest({ use: { count: 12, mode: 'FINITE' } }));
  expect(termsDigest({ limit: 1 })).not.toBe(termsDigest({ limit: 5 }));
});

// Run against a migrated, seeded development database only. The enclosing
// transaction is always rolled back, including the wallet debit and escrow.
describe.skipIf(process.env.WMPC_LICENSE_DB_TESTS !== '1')('managed issuance on PostgreSQL', () => {
  afterEach(() => vi.unstubAllEnvs());
  it.each(['WALLET', 'PAYSTACK'] as const)('settles %s once, rejects unpaid grants, and isolates rights', async payment_method => {
    const encryption = randomBytes(32);
    const lookup = randomBytes(32);
    vi.stubEnv('LICENSE_ENCRYPTION_KEY_V1', encryption.toString('hex'));
    vi.stubEnv('LICENSE_LOOKUP_KEY', lookup.toString('hex'));
    const rollback = new Error('rollback fixture');
    const context = getServiceContext('licensing.test', { tenantId: 1 });
    try {
      await withTenantContext(context, async tx => {
        const tenant_id = 1;
        const dp = await tx.digitalProduct.findFirstOrThrow({ where: { tenant_id }, include: { product: true } });
        const vendor_id = dp.product.vendor_id;
        const buyer = await tx.user.findFirstOrThrow({ where: { tenant_id, id: { not: vendor_id }, wallet: null } });
        const customer_id = buyer.id;
        await tx.wallet.create({ data: { tenant_id, user_id: customer_id, balance: 1000 } });
        await tx.digitalProduct.update({ where: { id: dp.id }, data: { managed_licensing: true } });
        const terms = {
          offer: 'BASE', type: 'LIFETIME', activation: { limit: 5, unlimited: false },
          terms: 'Five sites', refundPolicy: 'Marketplace', price: { currency: 'NGN', amount: '49.00' },
          use: { mode: 'PERPETUAL' }, support: { mode: 'FINITE', unit: 'MONTH', count: 12 }, updates: { mode: 'NONE' },
        };
        const plan = await tx.licensePlanRevision.create({ data: {
          tenant_id, digital_product_id: dp.id, seller_id: vendor_id, plan_id: randomUUID(), revision: 1, terms,
        } });
        const order = await tx.order.create({ data: {
          tenant_id, vendor_id, customer_id, payment_method, order_number: randomUUID(),
          subtotal: 98, total_amount: 98,
          items: { create: { tenant_id, product_id: dp.product_id, product_name: 'License test', quantity: 2, unit_price: 49, total_price: 98 } },
        }, include: { items: true } });
        const selection = { licenseAcceptance: 'PERSONAL_V1' as const, quantity: 2, productId: dp.product_id, licenseRevisionId: plan.id, acceptedTermsDigest: termsDigest(terms) };
        vi.stubEnv('LICENSE_SALES_ALLOWLIST','');
        await expect(bindLicenseLines(tx, order, [selection])).rejects.toMatchObject({code:'LICENSE_SALES_PAUSED'});
        vi.stubEnv('LICENSE_SALES_ALLOWLIST',`${tenant_id}:${dp.product_id}:${payment_method}`);
        await expect(bindLicenseLines(tx, order, [{ ...selection, acceptedTermsDigest: 'changed' }])).rejects.toMatchObject({ code: 'REQUOTE_REQUIRED' });
        await bindLicenseLines(tx, order, [selection]);
        vi.stubEnv('LICENSE_SALES_ALLOWLIST',''); // accepted orders must still settle and replay
        await tx.licensePlanRevision.update({ where: { id: plan.id }, data: { retired_at: new Date() } });
        const replay={...selection,quantity:2};
        await checkLicenseReplay(tx,order,[replay]);
        await expect(checkLicenseReplay(tx,order,[{...replay,licenseRevisionId:plan.id+1}])).rejects.toMatchObject({code:'IDEMPOTENCY_KEY_CONFLICT'});
        await expect(checkLicenseReplay(tx,order,[{...replay,acceptedTermsDigest:'changed'}])).rejects.toMatchObject({code:'IDEMPOTENCY_KEY_CONFLICT'});
        await expect(issuePaidLicenses(tx, order.id, { kind: 'wallet', id: 1 })).rejects.toMatchObject({ code: 'LICENSE_PAYMENT_REQUIRED' });
        let evidence;
        if (payment_method === 'WALLET') {
          await payOrderWithWallet({ orderId: order.id, customerId: customer_id, vendorId: vendor_id, amount: 98 });
          const debit = await tx.walletLedger.findFirstOrThrow({ where: { related_entity: 'order', related_entity_id: order.id, type: 'DEBIT' } });
          await issuePaidLicenses(tx, order.id, { kind: 'wallet', id: debit.id });
          evidence = { wallet_ledger_id: debit.id };
        } else {
          // Exercise the real settlement transaction with a fixture at the provider boundary.
          const reference = randomUUID();
          const payment = await tx.paymentTransaction.create({ data: {
            tenant_id, user_id: customer_id, order_id: order.id, gateway: payment_method, gateway_reference: reference, amount: 98,
          } });
          for (let i = 0; i < 2; i++) {
            await settleGatewayPaymentSuccess(customer_id, payment_method, reference, { status: 'SUCCESS', reference, amount: 98, currency: 'NGN' });
          }
          evidence = { payment_transaction_id: payment.id };
        }
        await expect(issuePaidLicenses(tx, order.id, { kind: 'wallet', id: -1 })).rejects.toMatchObject({ code: 'LICENSE_PAYMENT_REQUIRED' });
        await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
        const line = await tx.licenseLine.findFirstOrThrow({ where: { order_id: order.id } });
        const keys = await tx.licenseKey.findMany({ where: { base_line_id: line.id } });
        expect(keys).toHaveLength(2);
        const ledger =
          () => tx.$queryRaw`SELECT payer_id,holder_id,epoch,unit_ordinal,effective_until FROM license_ownership_history
          WHERE line_id=${line.id} ORDER BY unit_ordinal`;
        expect(await ledger()).toEqual(
          [1, 2].map((unit_ordinal) => ({
            unit_ordinal,
            payer_id: customer_id,
            holder_id: customer_id,
            epoch: 1,
            effective_until: null,
          })),
        );
        expect(new Set(keys.map(k => k.key_digest)).size).toBe(2);
        for (const key of keys) {
          expect(key).toMatchObject({ key: null, assigned_to_user_id: customer_id, digital_product_id: dp.id, seller_id: vendor_id, activation_cap: 5 });
          const sealed = Buffer.from(key.key_envelope!, 'base64');
          const decipher = createDecipheriv('aes-256-gcm', encryption, sealed.subarray(0, 12));
          decipher.setAuthTag(sealed.subarray(12, 28));
          decipher.setAAD(Buffer.from(`license:1:${tenant_id}:${key.public_id}`));
          const original = Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString();
          expect(original).toMatch(/^WIND(-[A-Z2-7]{4}){8}$/);
          expect(createHmac('sha256', lookup).update(original).digest('hex')).toBe(key.key_digest);
          const rights = await tx.licenseRight.findMany({ where: { license_id: key.id } });
          expect(rights).toHaveLength(3);
          expect(rights.find(r => r.kind === 'USE')?.mode).toBe('PERPETUAL');
          expect(rights.find(r => r.kind === 'UPDATE')?.mode).toBe('NONE');
          expect(rights.find(r => r.kind === 'SUPPORT')?.ends_at).toEqual(rightWindow(key.purchased_at!, { mode: 'FINITE', unit: 'MONTH', count: 12 }).ends_at);
          expect(await tx.licenseChange.count({ where: { license_id: key.id, ...evidence } })).toBe(1);
        }
        for (const scope of ['2', '']) {
          await tx.$queryRaw`SELECT set_config('app.tenant_id', ${scope}, true)`;
          expect(await ledger()).toEqual([]);
          expect(await tx.licenseKey.count({ where: { base_line_id: line.id } })).toBe(0);
          expect(await tx.licenseRight.count({ where: { license_id: keys[0].id } })).toBe(0);
          expect(await tx.licenseChange.count({ where: { license_id: keys[0].id } })).toBe(0);
        }
        throw rollback;
      }, { timeout: 15000 });
    } catch (err) { if (err !== rollback) throw err; }
  });
});
