/**
 * Real-database regression test for eventService.updateEvent and the website
 * content sync it schedules.
 *
 * Why this exists: the website AI index must be re-synced on every event edit,
 * and a cancellation must withdraw the event (action UNPUBLISH). The sync call
 * sits inside the tenant transaction, so if its arguments are wrong (for
 * example an undeclared identifier), the whole update rolls back and the event
 * is never edited or cancelled. Source-text checks and mocked services did not
 * catch this. These tests run the real service against Postgres and assert the
 * committed row, not only the call.
 *
 * Only scheduleWebsiteContentSync is replaced, so the test can read the exact
 * arguments. Everything else is the real code path.
 *
 * Offline these tests are skipped (see dbGate.ts). Run with:
 *   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npx vitest run tests/eventUpdateWebsiteSyncDb.test.ts
 */
import { beforeEach, expect, vi } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  runInTenant,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { updateEvent } from '../src/services/event.service.js';

const sync = vi.hoisted(() => ({ scheduleWebsiteContentSync: vi.fn() }));

vi.mock('../src/services/websiteContentIndex.service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/websiteContentIndex.service.js')>();
  return { ...actual, scheduleWebsiteContentSync: sync.scheduleWebsiteContentSync };
});

let tenantId = 0;
let vendorId = 0;
let editEventId = 0;
let cancelEventId = 0;
const eventIds: number[] = [];

/** The vendor's own request context, as the HTTP layer would set it (RLS applies). */
function asVendor<T>(fn: () => Promise<T>): Promise<T> {
  return runInTenant(
    () => fn(),
    { tenantId, userId: vendorId, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.event-sync', requestId: 'test-event-sync' },
  ) as Promise<T>;
}

describeDb('updateEvent persists and schedules website sync (real database)', () => {
  beforeAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const suffix = uniq();
      const tenant = await tx.tenant.create({
        data: { name: `Event sync ${suffix}`, slug: `event-sync-${suffix}` },
      });
      tenantId = tenant.id;
      const vendorRole = await tx.role.upsert({
        where: { name: 'VENDOR' }, update: {}, create: { name: 'VENDOR' },
      });
      const vendor = await tx.user.create({
        data: {
          tenant_id: tenantId,
          email: `event-sync-vendor-${suffix}@example.test`,
          password_hash: 'test-only',
          first_name: 'Event',
          last_name: 'Sync',
          role_id: vendorRole.id,
        },
      });
      vendorId = vendor.id;

      for (const label of ['edit', 'cancel']) {
        const event = await tx.event.create({
          data: {
            tenant_id: tenantId,
            vendor_id: vendorId,
            title: `Sync ${label} ${suffix}`,
            slug: `sync-${label}-${suffix}`,
            start_time: new Date('2030-03-10T16:00:00.000Z'),
            end_time: new Date('2030-03-10T18:00:00.000Z'),
            time_zone: 'Africa/Lagos',
            status: 'DRAFT',
          },
        });
        eventIds.push(event.id);
        if (label === 'edit') editEventId = event.id;
        else cancelEventId = event.id;
      }
    });
  }, 60_000);

  beforeEach(() => {
    sync.scheduleWebsiteContentSync.mockClear();
  });

  afterAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      if (eventIds.length) {
        await tx.auditLog.deleteMany({ where: { entity_type: 'event', entity_id: { in: eventIds } } });
        await tx.event.deleteMany({ where: { id: { in: eventIds } } });
      }
    });
  }, 60_000);

  itDb('an edit commits and schedules an UPSERT for the edited event id', async () => {
    const title = `Edited ${uniq()}`;
    const updated = await asVendor(() => updateEvent(editEventId, vendorId, { title }));

    expect(updated.id).toBe(editEventId);
    expect(updated.title).toBe(title);

    const committed = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.event.findUnique({ where: { id: editEventId } }),
    );
    expect(committed?.title).toBe(title);

    expect(sync.scheduleWebsiteContentSync).toHaveBeenCalledTimes(1);
    expect(sync.scheduleWebsiteContentSync).toHaveBeenCalledWith({
      entityType: 'EVENT',
      entityId: editEventId,
      action: 'UPSERT',
      tenantId,
    });
  });

  itDb('a cancellation commits and schedules an UNPUBLISH so the website withdraws the event', async () => {
    const updated = await asVendor(() => updateEvent(cancelEventId, vendorId, { status: 'CANCELLED' }));

    expect(updated.status).toBe('CANCELLED');
    expect(updated.cancelled_at).not.toBeNull();

    const committed = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.event.findUnique({ where: { id: cancelEventId } }),
    );
    expect(committed?.status).toBe('CANCELLED');
    expect(committed?.cancelled_at).not.toBeNull();

    expect(sync.scheduleWebsiteContentSync).toHaveBeenCalledTimes(1);
    expect(sync.scheduleWebsiteContentSync).toHaveBeenCalledWith({
      entityType: 'EVENT',
      entityId: cancelEventId,
      action: 'UNPUBLISH',
      tenantId,
    });
  });
});
