import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import { runWithTenantContext, withTenantContext } from '../src/config/database.js';
import { submitTransfer } from '../src/services/vendorSettlement.service.js';

let tenantId: number | null = null;
let settlementId: number | null = null;
let transferId: number | null = null;
let eventKey: string | null = null;
let transferRef: string | null = null;

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (eventKey) await tx.financialDomainEvent.deleteMany({ where: { event_key: eventKey } });
    if (transferId !== null) {
      await tx.settlementAuditEntry.deleteMany({ where: { transfer_id: transferId } });
      await tx.bankTransferInstruction.deleteMany({ where: { id: transferId } });
    }
    if (settlementId !== null) {
      await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: settlementId } });
      await tx.vendorSettlement.deleteMany({ where: { id: settlementId } });
    }
    if (tenantId !== null) await tx.tenant.deleteMany({ where: { id: tenantId } });

    tenantId = null;
    settlementId = null;
    transferId = null;
    eventKey = null;
    transferRef = null;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const tenant = await tx.tenant.create({
      data: { name: `submitted-transfer-event-${suffix}`, slug: `submitted-transfer-event-${suffix}` },
      select: { id: true },
    });
    tenantId = tenant.id;

    const settlement = await tx.vendorSettlement.create({
      data: {
        settlement_ref: `RLS-SUBMITTED-${suffix}`,
        vendor_id: 930_000_001,
        tenant_id: tenant.id,
        vendor_category: 'GENERAL',
        gross_amount: 100,
        net_amount: 95,
        status: 'TRANSFER_CREATED',
      },
      select: { id: true },
    });
    settlementId = settlement.id;

    transferRef = `RLS-TRANSFER-${suffix}`;
    eventKey = `trf:${transferRef}:submitted`;
    const transfer = await tx.bankTransferInstruction.create({
      data: {
        settlement_id: settlement.id,
        tenant_id: tenant.id,
        transfer_ref: transferRef,
        idempotency_key: `rls-idem-${suffix}`,
        provider: 'BANK_TRANSFER',
        vendor_id: 930_000_001,
        amount: 95,
        status: 'CREATED',
      },
      select: { id: true },
    });
    transferId = transfer.id;
  });
}

describeDb('transfer.submitted event retains the persisted settlement tenant', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('attributes a platform-admin submission event to the transfer tenant', async () => {
    const targetTenantId = tenantId;
    const targetSettlementId = settlementId;
    const targetTransferId = transferId;
    const targetEventKey = eventKey;
    if (
      targetTenantId === null ||
      targetSettlementId === null ||
      targetTransferId === null ||
      targetEventKey === null
    ) {
      throw new Error('Submitted-transfer fixtures were not seeded');
    }

    // The route permits SUPER_ADMIN, whose request context can be platform-wide
    // (tenantId=null). The event must still use the persisted transfer tenant.
    await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      submitTransfer(targetTransferId, 'provider-reference-test'),
    );

    const result = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const [event, settlement, transfer] = await Promise.all([
        tx.financialDomainEvent.findUnique({ where: { event_key: targetEventKey } }),
        tx.vendorSettlement.findUnique({ where: { id: targetSettlementId } }),
        tx.bankTransferInstruction.findUnique({ where: { id: targetTransferId } }),
      ]);
      return { event, settlement, transfer };
    });

    expect(result.transfer?.status).toBe('SUBMITTED');
    expect(result.settlement?.status).toBe('PROCESSING');
    expect(result.event?.event_type).toBe('transfer.submitted');
    expect(result.event?.tenant_id).toBe(targetTenantId);
    expect(result.event?.payload).toMatchObject({ tenant_id: targetTenantId });
  }, 60_000);
});
