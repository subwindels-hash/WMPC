// ============================================================
// WMPC — Barcode & Label Studio: DB-backed template, history
// and bulk-job lifecycle tests (RLS on).
//
// Gated behind WMPC_RUN_DB_TESTS=1 like every other WMPC DB
// suite; offline they are SKIPPED, not faked.
// ============================================================

import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  tenantPrisma,
  uniq,
  runInTenant,
} from './dbGate.js';
import type { RequestContext } from '../src/config/database.js';
import {
  saveTemplate,
  listSavedTemplates,
  deleteTemplate,
  recordGeneration,
  listHistory,
  createBulkJob,
  processBulkJob,
  claimQueuedBulkJobs,
} from '../src/services/labelStudio.service.js';

const db = tenantPrisma();

const TENANT_B: RequestContext = {
  tenantId: 2,
  userId: 2,
  platformRole: 'CUSTOMER',
  tenantRole: 'CUSTOMER',
  serviceIdentity: 'test.barcode-studio',
  requestId: 'studio-b',
};

const LABEL_DEF = {
  width_mm: 50,
  height_mm: 30,
  elements: [{ type: 'text', x: 2, y: 2, w: 46, text: 'Hello' }],
};

describeDb('barcode studio templates (RLS)', () => {
  beforeAllDb(async () => {
    await db.barcodeLabelTemplate.deleteMany({ where: { name: { startsWith: 'Test tpl' } } }).catch(() => {});
  });

  afterAllDb(async () => {
    await db.barcodeLabelTemplate.deleteMany({ where: { name: { startsWith: 'Test tpl' } } }).catch(() => {});
  });

  itDb('saves, lists, re-saves (same name updates) and deletes a tenant template', async () => {
    const name = `Test tpl ${uniq()}`;
    const saved = await saveTemplate(1, { name, kind: 'LABEL', definition: LABEL_DEF, scope: 'PRIVATE' });
    expect(saved.name).toBe(name);
    expect(saved.kind).toBe('LABEL');

    const list1 = await listSavedTemplates(1);
    expect(list1.some((t) => t.name === name)).toBe(true);

    // Same name again → update, not a duplicate row.
    const again = await saveTemplate(1, {
      name,
      kind: 'LABEL',
      definition: { ...LABEL_DEF, width_mm: 60 },
      scope: 'PRIVATE',
    });
    expect(again.id).toBe(saved.id);
    expect(again.definition).toMatchObject({ width_mm: 60 });
    const count = await db.barcodeLabelTemplate.count({ where: { user_id: 1, name } });
    expect(count).toBe(1);

    await deleteTemplate(1, saved.id, false);
    const list2 = await listSavedTemplates(1);
    expect(list2.some((t) => t.id === saved.id)).toBe(false);
  });

  itDb('SHARED scope is reserved for Super Admin at the service layer', async () => {
    // Ambient context here is TENANT_A / CUSTOMER — not Super Admin.
    await expect(saveTemplate(1, {
      name: `Test shared ${uniq()}`,
      kind: 'BARCODE',
      definition: LABEL_DEF,
      scope: 'SHARED',
    })).rejects.toMatchObject({ statusCode: 403, code: 'SHARED_TEMPLATE_FORBIDDEN' });
  });

  itDb('tenant B cannot list or delete tenant A private templates', async () => {
    const name = `Test isolation ${uniq()}`;
    const saved = await saveTemplate(1, { name, kind: 'LABEL', definition: LABEL_DEF, scope: 'PRIVATE' });

    const visibleToB = await runInTenant(() => listSavedTemplates(2), TENANT_B);
    expect(visibleToB.some((t) => t.id === saved.id)).toBe(false);

    // Deletion is scoped by owner + tenant — the row is invisible to B.
    await expect(runInTenant(() => deleteTemplate(2, saved.id, false), TENANT_B))
      .rejects.toMatchObject({ statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });

    await deleteTemplate(1, saved.id, false);
  });
});

describeDb('barcode studio generation history (RLS)', () => {
  afterAllDb(async () => {
    await db.barcodeGenerationRecord
      .deleteMany({ where: { user_id: { in: [1, 2] }, barcode_type: 'CODE_128' } })
      .catch(() => {});
  });

  itDb('records metadata only and scopes history to the owner and tenant', async () => {
    await recordGeneration(1, 'BARCODE', 'CODE_128', { format: 'CODE_128', length: 11 }, 'PNG', 'SUCCESS');

    const mine = await listHistory(1, 50);
    expect(mine.length).toBeGreaterThan(0);
    const first = mine[0]!;
    expect(first.kind).toBe('BARCODE');
    expect(first.symbology).toBe('CODE_128');

    const otherUser = await listHistory(2, 50);
    expect(otherUser.some((r) => r.id === first.id)).toBe(false);

    const fromTenantB = await runInTenant(() => listHistory(2, 50), TENANT_B);
    expect(fromTenantB.some((r) => r.id === first.id)).toBe(false);
  });
});

describeDb('bulk job lifecycle (RLS)', () => {
  const csv = 'data,note\nBULK-1,ok\n,missing\nBULK-3,ok';

  afterAllDb(async () => {
    await db.barcodeBulkJob.deleteMany({ where: { user_id: { in: [1, 2] } } }).catch(() => {});
  });

  itDb('creates a job, runs it inline and reports every row', async () => {
    const created = await createBulkJob(1, { kind: 'BARCODE', symbology: 'CODE_128', csv, dataColumn: 'data' });
    expect(created.job.id).toBeGreaterThan(0);
    expect(created.results).toBeDefined();
    expect(created.job.status).toBe('COMPLETED');
    expect(created.job.totalRows).toBe(3);

    const ok = created.results!.filter((r) => r.status === 'OK');
    const invalid = created.results!.filter((r) => r.status === 'INVALID');
    expect(ok).toHaveLength(2);
    expect(invalid).toHaveLength(1);
    expect(invalid[0]!.row).toBe(3); // empty data row — reported, never dropped
    expect(created.job.processedRows).toBe(3);
    expect(created.job.failedRows).toBe(1);
  });

  itDb('a completed job refuses a second interactive run (no double execution)', async () => {
    const created = await createBulkJob(1, { kind: 'BARCODE', symbology: 'CODE_128', csv, dataColumn: 'data' });
    expect(created.job.status).toBe('COMPLETED');
    await expect(processBulkJob(created.job.id, 1)).rejects.toMatchObject({
      statusCode: 409,
      code: 'BULK_JOB_RUNNING',
    });
    const count = await db.barcodeBulkJob.count({ where: { id: created.job.id } });
    expect(count).toBe(1);
  });

  itDb('refuses to let another user process my job', async () => {
    const created = await createBulkJob(1, { kind: 'BARCODE', symbology: 'CODE_128', csv, dataColumn: 'data' });
    await expect(processBulkJob(created.job.id, 2)).rejects.toMatchObject({
      statusCode: 403,
      code: 'BULK_JOB_FORBIDDEN',
    });
  });

  itDb('the platform worker claims a QUEUED job exactly once and completes it', async () => {
    const created = await createBulkJob(1, { kind: 'BARCODE', symbology: 'CODE_128', csv, dataColumn: 'data' });
    // Force the deferred state a >500-row CSV would leave behind.
    await db.barcodeBulkJob.update({
      where: { id: created.job.id },
      data: { status: 'QUEUED', processed_rows: 0, failed_rows: 0 },
    });

    const firstClaim = await claimQueuedBulkJobs(5);
    expect(firstClaim).toContain(created.job.id);

    // Conditional flip: a second claim can no longer see this job as QUEUED.
    const secondClaim = await claimQueuedBulkJobs(5);
    expect(secondClaim).not.toContain(created.job.id);

    const processed = await processBulkJob(created.job.id); // worker path: no requester
    expect(processed.job.status).toBe('COMPLETED');
    expect(processed.results).toHaveLength(3);
    expect(processed.results.filter((r) => r.status === 'OK')).toHaveLength(2);
  });

  itDb("tenant B cannot even SEE tenant A's job (RLS hides it → 404, not a data leak)", async () => {
    const created = await createBulkJob(1, { kind: 'BARCODE', symbology: 'CODE_128', csv, dataColumn: 'data' });
    await expect(runInTenant(() => processBulkJob(created.job.id, 2), TENANT_B))
      .rejects.toMatchObject({ statusCode: 404, code: 'BULK_JOB_NOT_FOUND' });
  });
});
