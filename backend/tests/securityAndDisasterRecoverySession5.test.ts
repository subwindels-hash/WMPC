import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { describe, expect, it } from 'vitest';

import {
  beforeAllDb,
  describeDb,
  itDb,
  runInTenant,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import { withTenantContext, type RequestContext } from '../src/config/database.js';
import { encryptSecret, decryptSecret } from '../src/services/secretsKeyManagement.service.js';
import { encryptGiftCardSecret, decryptGiftCardSecret } from '../src/services/giftCardSecrets.js';
import { ensureWallet, fundWallet, payServiceWithWallet, reconcileWallet } from '../src/services/wallet.service.js';
import { holdInEscrow, releaseEscrow, refundEscrow } from '../src/services/escrow.service.js';
import { ingestWebhook, markWebhookProcessed } from '../src/services/paymentIntentEngine.service.js';

const backendRoot = path.resolve(__dirname, '..');

describe('Session 5 — Secret Encryption & Incident Response Canary (Offline + Runtime)', () => {
  it('enforces AES-256-GCM 128-bit authTagLength, rejects truncated GCM tags, rejects empty keys, and rejects ciphertext tampering', () => {
    const key = 'session5-master-key-strong-entropy-2026';
    const c1 = encryptSecret('sk_test_secret_1234', key);
    const c2 = encryptSecret('sk_test_secret_1234', key);
    expect(c1).not.toBe(c2); // random IV per encryption
    expect(decryptSecret(c1, key)).toBe('sk_test_secret_1234');

    // Empty key must fail closed
    expect(() => encryptSecret('secret', '')).toThrow(/empty/i);
    expect(() => decryptSecret(c1, '   ')).toThrow(/empty/i);

    // Wrong key must fail closed
    expect(() => decryptSecret(c1, 'wrong-master-key')).toThrow();

    // Truncated 4-byte GCM authentication tag (classic GCM tag-truncation attack) must be rejected
    const [ivHex, dataHex, tagHex] = c1.split(':');
    const truncatedTagPayload = `${ivHex}:${dataHex}:${tagHex.slice(0, 8)}`;
    expect(() => decryptSecret(truncatedTagPayload, key)).toThrow();

    // Gift card envelope: 12-byte IV + 16-byte GCM tag enforced; truncated tag rejected
    const gcKey = crypto.randomBytes(32);
    const env1 = encryptGiftCardSecret('WMPC-ABCD-EFGH-JKLM', gcKey);
    expect(decryptGiftCardSecret(env1, gcKey)).toBe('WMPC-ABCD-EFGH-JKLM');
    const envParts = env1.split('.');
    const truncatedGcEnv = `${envParts[0]}.${envParts[1]}.${Buffer.alloc(4, 1).toString('base64url')}.${envParts[3]}`;
    expect(() => decryptGiftCardSecret(truncatedGcEnv, gcKey)).toThrow();
  });

  it('executes isolated incident response lifecycle drill (Detection -> Alert -> Investigation -> Recovery -> Verification) without touching production traffic', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-incident-drill-'));
    const outFile = path.join(tmpDir, 'incident-drill.json');
    try {
      const res = spawnSync('node', ['scripts/observability-incident-drill.mjs', `--output=${outFile}`], {
        cwd: backendRoot,
        encoding: 'utf8',
      });
      expect(res.status).toBe(0);
      const report = JSON.parse(fs.readFileSync(outFile, 'utf8'));
      expect(report.passed).toBe(true);
      expect(report.productionTrafficTouched).toBe(false);
      const stages = report.stages.map((s: { stage: string; result: string }) => `${s.stage}:${s.result}`);
      expect(stages).toEqual([
        'BASELINE:PASS',
        'FAULT_INJECTION:PASS',
        'DETECTION:PASS',
        'ALERT:PASS',
        'INVESTIGATION:PASS',
        'RECOVERY:PASS',
        'VERIFICATION:PASS',
      ]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describeDb('Session 5 — Live PostgreSQL 17 RLS, wmpc_runtime Least Privilege, Financial Fail-Closed & Full-Catalog Backup/Restore Drill', () => {
  beforeAllDb(async () => {});

  itDb('verifies wmpc_runtime role attributes and denies DDL CREATE, RLS-bypassing TRUNCATE, _prisma_migrations access, and sequence setval', async () => {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      const { rows } = await client.query(`
        SELECT rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
        FROM pg_roles WHERE rolname = 'wmpc_runtime'
      `);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toEqual({
        rolcanlogin: false,
        rolsuper: false,
        rolbypassrls: false,
        rolcreatedb: false,
        rolcreaterole: false,
      });

      const forbiddenStatements = [
        'CREATE TABLE "_rogue_runtime_ddl" (id int)',
        'TRUNCATE TABLE "wallets"',
        'SELECT count(*) FROM "_prisma_migrations"',
        `SELECT setval(pg_get_serial_sequence('tenants','id'), 999999)`,
      ];

      for (const stmt of forbiddenStatements) {
        await client.query('BEGIN');
        try {
          await client.query('SET LOCAL ROLE "wmpc_runtime"');
          await expect(client.query(stmt)).rejects.toMatchObject({ code: '42501' });
        } finally {
          await client.query('ROLLBACK');
        }
      }
    } finally {
      await client.end();
    }
  });

  itDb('enforces cross-tenant RLS isolation on reads and rejects cross-tenant forged writes across financial tables', async () => {
    const tag = uniq();
    let userA = 0;
    let userB = 0;
    let walletB = 0;
    const tenantACtx: RequestContext = {
      tenantId: 1,
      userId: 1,
      platformRole: 'CUSTOMER',
      tenantRole: 'CUSTOMER',
      serviceIdentity: 'session5.rls.tenantA',
      requestId: `rls-a-${tag}`,
    };
    const tenantBCtx: RequestContext = {
      tenantId: 2,
      userId: 2,
      platformRole: 'CUSTOMER',
      tenantRole: 'CUSTOMER',
      serviceIdentity: 'session5.rls.tenantB',
      requestId: `rls-b-${tag}`,
    };

    try {
      await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
        const role = await tx.role.findFirstOrThrow({ where: { name: 'CUSTOMER' } });
        const ua = await tx.user.create({
          data: {
            email: `rls-a-${tag}@windels.test`,
            password_hash: 'x',
            first_name: 'TenantA',
            last_name: 'User',
            role_id: role.id,
            email_verified: true,
            tenant_id: 1,
          },
        });
        const ub = await tx.user.create({
          data: {
            email: `rls-b-${tag}@windels.test`,
            password_hash: 'x',
            first_name: 'TenantB',
            last_name: 'User',
            role_id: role.id,
            email_verified: true,
            tenant_id: 2,
          },
        });
        userA = ua.id;
        userB = ub.id;
      });

      const wb = await runInTenant(() => ensureWallet(userB), tenantBCtx);
      walletB = wb.id;

      // Tenant A context must see ZERO rows for Tenant B's wallet
      const leakedWallet = await withTenantContext(tenantACtx, (tx) =>
        tx.wallet.findUnique({ where: { id: walletB } }),
      );
      expect(leakedWallet).toBeNull();

      // Forged cross-tenant INSERT (writing tenant_id=2 while GUC app.tenant_id='1') must be rejected by PG RLS
      await expect(
        withTenantContext(tenantACtx, (tx) =>
          tx.wallet.create({
            data: {
              user_id: userA,
              tenant_id: 2,
              balance: 0,
              currency: 'NGN',
            },
          }),
        ),
      ).rejects.toThrow(/row-level security/i);
    } finally {
      await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
        if (walletB) await tx.wallet.deleteMany({ where: { id: walletB } });
        if (userA || userB) await tx.user.deleteMany({ where: { id: { in: [userA, userB].filter(Boolean) } } });
      });
    }
  });

  itDb('verifies wallet ledger continuity, fail-closed overdraft protection, escrow lifecycle guards, and webhook replay protection', async () => {
    const tag = uniq();
    let buyerId = 0;
    let vendorId = 0;
    let orderUnpaidId = 0;
    let orderPaidId = 0;
    let escrowId = 0;
    const webhookEventId = `evt-replay-${tag}`;

    const tenantCtx: RequestContext = {
      tenantId: 1,
      userId: 1,
      platformRole: 'CUSTOMER',
      tenantRole: 'CUSTOMER',
      serviceIdentity: 'session5.financial',
      requestId: `fin-${tag}`,
    };

    try {
      await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
        const custRole = await tx.role.findFirstOrThrow({ where: { name: 'CUSTOMER' } });
        const vendRole = await tx.role.findFirstOrThrow({ where: { name: 'VENDOR' } });
        const buyer = await tx.user.create({
          data: { email: `buyer-${tag}@windels.test`, password_hash: 'x', first_name: 'Buyer', last_name: 'One', role_id: custRole.id, tenant_id: 1, email_verified: true },
        });
        const vendor = await tx.user.create({
          data: { email: `vendor-${tag}@windels.test`, password_hash: 'x', first_name: 'Vendor', last_name: 'One', role_id: vendRole.id, tenant_id: 1, email_verified: true },
        });
        buyerId = buyer.id;
        vendorId = vendor.id;

        const unpaid = await tx.order.create({
          data: {
            order_number: `ORD-UNPAID-${tag}`,
            customer_id: buyerId,
            vendor_id: vendorId,
            tenant_id: 1,
            status: 'PENDING',
            payment_method: 'WALLET',
            subtotal: 5000,
            total_amount: 5000,
            currency: 'NGN',
          },
        });
        const paid = await tx.order.create({
          data: {
            order_number: `ORD-PAID-${tag}`,
            customer_id: buyerId,
            vendor_id: vendorId,
            tenant_id: 1,
            status: 'PAID',
            payment_method: 'WALLET',
            subtotal: 5000,
            total_amount: 5000,
            currency: 'NGN',
          },
        });
        orderUnpaidId = unpaid.id;
        orderPaidId = paid.id;
      });

      await runInTenant(async () => {
        await ensureWallet(vendorId);
        await fundWallet(buyerId, 10000, `FUND-${tag}`, 'Initial funding');
        // Idempotent replay of same funding reference does NOT double-credit
        await fundWallet(buyerId, 10000, `FUND-${tag}`, 'Duplicate funding replay');

        const svcOrderId = 800_000_000 + Math.floor(Math.random() * 100_000_000);
        await payServiceWithWallet(buyerId, svcOrderId, 3500, 'Airtime purchase');

        // Fail-closed overdraft attempt (> remaining 6500) must reject via conditional DB guard
        await expect(
          payServiceWithWallet(buyerId, svcOrderId + 1, 9000, 'Overdraft attempt'),
        ).rejects.toMatchObject({ statusCode: 409, code: 'BALANCE_RACE' });

        const recon = await reconcileWallet(buyerId);
        expect(recon.balanced).toBe(true);
        expect(recon.recordedTotal).toBe(6500);

        // Escrow fail-closed on unpaid order
        await expect(holdInEscrow(orderUnpaidId, 5000, 'Hold unpaid')).rejects.toMatchObject({
          statusCode: 422,
          code: 'ORDER_NOT_PAID',
        });

        // Escrow lifecycle on PAID order: HOLD -> RELEASED -> duplicate release/refund rejected fail-closed
        const held = await holdInEscrow(orderPaidId, 5000, 'Hold paid order');
        escrowId = held.id;
        expect(held.status).toBe('HELD');

        const released = await releaseEscrow(escrowId, buyerId, 'Delivery confirmed');
        expect(released.status).toBe('RELEASED');

        await expect(releaseEscrow(escrowId, buyerId, 'Double release attempt')).rejects.toMatchObject({
          statusCode: 400,
          code: 'INVALID_ESCROW_STATUS',
        });
        await expect(refundEscrow(escrowId, buyerId, 'Refund after release attempt')).rejects.toMatchObject({
          statusCode: 400,
          code: 'INVALID_ESCROW_STATUS',
        });

        const vendorRecon = await reconcileWallet(vendorId);
        expect(vendorRecon.balanced).toBe(true);
        expect(vendorRecon.recordedTotal).toBe(5000);

        // Webhook replay protection: concurrent in-flight (VERIFIED) and post-PROCESSED replays both rejected
        const firstWh = await ingestWebhook({
          provider: 'PAYSTACK',
          eventId: webhookEventId,
          eventType: 'charge.success',
          signatureValid: true,
          payload: { reference: `FUND-${tag}` },
        });
        expect(firstWh.status).toBe('VERIFIED');

        // Concurrent replay while still VERIFIED -> rejected fail-closed
        await expect(
          ingestWebhook({
            provider: 'PAYSTACK',
            eventId: webhookEventId,
            eventType: 'charge.success',
            signatureValid: true,
            payload: { reference: `FUND-${tag}` },
          }),
        ).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_WEBHOOK' });

        await markWebhookProcessed(firstWh.id);

        // Post-PROCESSED replay -> rejected fail-closed
        await expect(
          ingestWebhook({
            provider: 'PAYSTACK',
            eventId: webhookEventId,
            eventType: 'charge.success',
            signatureValid: true,
            payload: { reference: `FUND-${tag}` },
          }),
        ).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_WEBHOOK' });
      }, tenantCtx);
    } finally {
      await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
        await tx.webhookInboundEvent.deleteMany({ where: { event_id: webhookEventId } });
        if (escrowId) {
          await tx.escrowEvent.deleteMany({ where: { escrow_id: escrowId } });
          await tx.escrowLedger.deleteMany({ where: { id: escrowId } });
        }
        if (orderUnpaidId || orderPaidId) {
          await tx.order.deleteMany({ where: { id: { in: [orderUnpaidId, orderPaidId].filter(Boolean) } } });
        }
        if (buyerId || vendorId) {
          const wallets = await tx.wallet.findMany({ where: { user_id: { in: [buyerId, vendorId].filter(Boolean) } } });
          const wIds = wallets.map((w) => w.id);
          if (wIds.length) {
            await tx.walletLedger.deleteMany({ where: { wallet_id: { in: wIds } } });
            await tx.realtimeEvent.deleteMany({ where: { entity_type: 'wallet', entity_id: { in: wIds } } });
            await tx.wallet.deleteMany({ where: { id: { in: wIds } } });
          }
          await tx.user.deleteMany({ where: { id: { in: [buyerId, vendorId].filter(Boolean) } } });
        }
      });
    }
  });

  itDb('executes full-catalog PostgreSQL 17 logical backup, isolated database restore, SHA-256 content verification, and all DR_INVARIANTS', async () => {
    const dbUrl = new URL(process.env.DATABASE_URL!);
    const pgAdminUrl = process.env.PG_ADMIN_URL || `postgresql://postgres:postgres@${dbUrl.hostname}:${dbUrl.port || '5432'}/postgres`;
    const drillDbUrl = new URL(dbUrl.toString());
    drillDbUrl.pathname = '/wmpc_drill';

    const evidenceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-dr-session5-'));
    const invariantsJson = path.join(evidenceDir, 'dr-invariants.json');
    const adminClient = new pg.Client({ connectionString: pgAdminUrl });
    await adminClient.connect();

    try {
      const drillRun = spawnSync('node', ['scripts/pg-evidence/dr-restore-drill.mjs', '--all-tables'], {
        cwd: backendRoot,
        env: {
          ...process.env,
          DATABASE_URL: dbUrl.toString(),
          PG_ADMIN_URL: pgAdminUrl,
          DR_EVIDENCE_DIR: evidenceDir,
        },
        encoding: 'utf8',
      });
      expect(drillRun.status).toBe(0);

      const jsonFiles = fs.readdirSync(evidenceDir).filter((f) => f.startsWith('dr-restore-') && f.endsWith('.json'));
      expect(jsonFiles.length).toBe(1);
      const drillEvidence = JSON.parse(fs.readFileSync(path.join(evidenceDir, jsonFiles[0]), 'utf8'));
      expect(drillEvidence.passed).toBe(true);
      expect(drillEvidence.scope).toBe('full-catalog');
      // 928 = every Prisma model's table (governance prismaModels pin) minus
      // nothing; _prisma_migrations is not counted by the drill. Bumped from
      // 879 on 2026-12-16 for the licensing console, NG-services and email
      // verification domains, from 904 on 2026-12-21 for the two
      // payout-account-change tables, and from 906 on 2026-12-22 for the
      // four Government Services catalogue tables (FF-2026-12-22-government-services),
      // and from 910 on 2026-12-23 for the four Slice 3 payment lifecycle tables
      // (FF-2026-12-22-government-services), and from 914 on 2026-12-23 for the
      // nine automotive and three parts and compatibility tables, and from
      // 926 on 2026-12-23 for the two Slice 4 receipt tables (same ticket).
      expect(drillEvidence.tableCount).toBe(928);
      expect(drillEvidence.verifiedTables).toBe(928);
      expect(drillEvidence.mismatchedTables).toBe(0);

      // Run post-restore business & financial invariants against the restored wmpc_drill database
      const invRun = spawnSync(
        'node',
        ['scripts/pg-evidence/dr-business-invariants.mjs', '--evidence', invariantsJson, '--context', 'session5-full-catalog-restore'],
        {
          cwd: backendRoot,
          env: {
            ...process.env,
            DATABASE_URL: drillDbUrl.toString(),
          },
          encoding: 'utf8',
        },
      );
      expect(invRun.status).toBe(0);
      const invReport = JSON.parse(fs.readFileSync(invariantsJson, 'utf8'));
      expect(invReport.criticalFailures).toEqual([]);
      expect(invReport.overallPassed).toBe(true);
    } finally {
      await adminClient.query(`DROP DATABASE IF EXISTS "wmpc_drill" WITH (FORCE)`).catch(() => {});
      await adminClient.end();
      fs.rmSync(evidenceDir, { recursive: true, force: true });
    }
  }, 180_000);
});
