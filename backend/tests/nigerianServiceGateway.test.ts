import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  NIGERIAN_SERVICE_GATEWAYS,
  gatewayServiceIntentKey,
  gatewayServiceMetadata,
  isGatewayServiceMetadata,
} from '../src/services/nigerianService.service.js';
import { gatewayServiceOrderId } from '../src/services/paymentGateway.service.js';

describe('Nigerian Services gateway checkout contracts', () => {
  it('uses deterministic intent references and explicit purpose metadata', () => {
    expect(gatewayServiceIntentKey(42)).toBe('NGSVC-PI-42');
    const metadata = gatewayServiceMetadata(42);
    expect(metadata).toEqual({ purpose: 'NIGERIAN_SERVICE', nigerian_service_order_id: 42 });
    expect(isGatewayServiceMetadata(metadata)).toBe(true);
    expect(gatewayServiceOrderId(metadata)).toBe(42);
  });

  it('rejects unrelated or malformed payment metadata', () => {
    expect(isGatewayServiceMetadata(null)).toBe(false);
    expect(isGatewayServiceMetadata({ purpose: 'NIGERIAN_SERVICE', nigerian_service_order_id: 0 })).toBe(false);
    expect(gatewayServiceOrderId({ purpose: 'WALLET_TOPUP', nigerian_service_order_id: 42 })).toBeNull();
    expect(gatewayServiceOrderId({ purpose: 'NIGERIAN_SERVICE', nigerian_service_order_id: 'bad' })).toBeNull();
  });

  it('supports only existing signed gateway adapters', () => {
    expect([...NIGERIAN_SERVICE_GATEWAYS]).toEqual(['PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL', 'BLOCKONOMICS']);
  });
});

describe('gateway settlement source contracts', () => {
  const serviceSource = fs.readFileSync(path.resolve('src/services/nigerianService.service.ts'), 'utf8');
  const gatewaySource = fs.readFileSync(path.resolve('src/services/paymentGateway.service.ts'), 'utf8');
  const intentSource = fs.readFileSync(path.resolve('src/services/paymentIntentEngine.service.ts'), 'utf8');
  const executionSource = fs.readFileSync(path.resolve('src/services/paymentExecution.service.ts'), 'utf8');
  const schema = readPrismaSchema();
  const migration = fs.readFileSync(path.resolve('prisma/migrations/20260811034500_nigerian_service_gateway_checkout/migration.sql'), 'utf8');

  it('persists encrypted async checkout input and payment linkage', () => {
    for (const field of ['payment_status', 'payment_transaction_id', 'payment_reference', 'payment_authorization_url', 'checkout_payload']) {
      expect(schema).toContain(field);
      expect(migration).toContain(`"${field}"`);
    }
    expect(serviceSource).toContain('encryptCheckoutPayload');
    expect(serviceSource).toContain('decryptCheckoutPayload');
  });

  it('preserves purpose metadata from intent through PaymentTransaction', () => {
    expect(intentSource).toContain('metadata?: Record<string, unknown>');
    expect(intentSource).toContain('metadata: (input.metadata ?? {})');
    expect(executionSource).toContain('intent.metadata as Record<string, unknown>');
    expect(gatewaySource).toContain('provider_initialize');
    expect(gatewaySource).toContain('provider_verify');
  });

  it('routes verified funds through canonical wallet credit then deterministic service debit', () => {
    expect(gatewaySource).toContain("await import('./wallet.service.js')");
    expect(gatewaySource).toContain('resumeGatewayServiceAfterWalletCredit');
    expect(serviceSource).toContain('PAYMENT_NOT_CONFIRMED');
    expect(serviceSource).toContain('PAYMENT_TRANSACTION_NOT_CONFIRMED');
    expect(serviceSource).toContain('WALLET_CREDIT_NOT_CONFIRMED');
    expect(serviceSource).toContain('payServiceWithWallet');
  });

  it('allows provider pinning only inside existing geo/payment execution', () => {
    expect(executionSource).toContain('preferredProvider?: string');
    expect(executionSource).toContain('PREFERRED_PROVIDER_UNAVAILABLE');
    expect(serviceSource).toContain('executePaymentIntent');
    expect(serviceSource).not.toContain("status: 'PAID'");
  });

  it('never trusts a client paid flag or bypasses signed verification', () => {
    expect(serviceSource).not.toMatch(/paid\s*:\s*z\.boolean/i);
    expect(serviceSource).toContain('confirmPaymentIntent');
    expect(executionSource).toContain('verifyWebhook');
    expect(executionSource).toContain('signature verification');
  });
});
