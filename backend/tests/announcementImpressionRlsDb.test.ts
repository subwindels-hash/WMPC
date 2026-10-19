import { describe, expect } from 'vitest';
import { runWithTenantContext, withTenantContext, type RequestContext } from '../src/config/database.js';
import { recordImpression } from '../src/services/announcement.service.js';
import { afterAllDb, beforeAllDb, describeDb, itDb, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';

let ownerTenantId = 0;
let viewerTenantId = 0;
let viewerUserId = 0;
let tenantAnnouncementId = 0;
let globalAnnouncementId = 0;

function tenantContext(tenantId: number, userId: number | null): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: 'CUSTOMER',
    tenantRole: 'CUSTOMER',
    serviceIdentity: 'announcement.impression.rls-test',
    requestId: 'announcement-impression-rls-test',
  };
}

async function seedAnnouncements() {
  const suffix = uniq();
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const ownerTenant = await tx.tenant.create({
      data: { name: `Announcement owner ${suffix}`, slug: `announcement-owner-${suffix}` },
    });
    const viewerTenant = await tx.tenant.create({
      data: { name: `Announcement viewer ${suffix}`, slug: `announcement-viewer-${suffix}` },
    });
    const customerRole = await tx.role.upsert({
      where: { name: 'CUSTOMER' },
      update: {},
      create: { name: 'CUSTOMER' },
    });
    const viewer = await tx.user.create({
      data: {
        tenant_id: viewerTenant.id,
        email: `announcement-viewer-${suffix}@example.test`,
        password_hash: 'test-only-hash',
        first_name: 'Announcement',
        last_name: 'Viewer',
        role_id: customerRole.id,
      },
    });
    const ownedAnnouncement = await tx.announcement.create({
      data: {
        tenant_id: ownerTenant.id,
        title: `Tenant announcement ${suffix}`,
        message: 'Tenant-owned announcement used by the RLS regression test.',
        status: 'ACTIVE',
        moderation_status: 'APPROVED',
      },
    });
    const globalAnnouncement = await tx.announcement.create({
      data: {
        title: `Platform announcement ${suffix}`,
        message: 'Platform announcement used by the RLS regression test.',
        status: 'ACTIVE',
        moderation_status: 'APPROVED',
      },
    });

    ownerTenantId = ownerTenant.id;
    viewerTenantId = viewerTenant.id;
    viewerUserId = viewer.id;
    tenantAnnouncementId = ownedAnnouncement.id;
    globalAnnouncementId = globalAnnouncement.id;
  });
}

describeDb('announcement impression tenant attribution', () => {
  beforeAllDb(seedAnnouncements);

  afterAllDb(async () => {
    if (!tenantAnnouncementId && !globalAnnouncementId && !viewerTenantId && !ownerTenantId) return;
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const announcementIds = [tenantAnnouncementId, globalAnnouncementId].filter((id) => id > 0);
      if (announcementIds.length) {
        await tx.announcementImpression.deleteMany({ where: { announcement_id: { in: announcementIds } } });
        await tx.announcement.deleteMany({ where: { id: { in: announcementIds } } });
      }
      if (viewerUserId) await tx.user.deleteMany({ where: { id: viewerUserId } });
      const tenantIds = [ownerTenantId, viewerTenantId].filter((id) => id > 0);
      if (tenantIds.length) await tx.tenant.deleteMany({ where: { id: { in: tenantIds } } });
    });
  });

  itDb('attributes a public impression to the announcement owner and isolates it from the viewer tenant', async () => {
    const impression = await runWithTenantContext(tenantContext(viewerTenantId, viewerUserId), () =>
      recordImpression(tenantAnnouncementId, viewerUserId, 'HOMEPAGE', `viewer-${uniq()}`),
    );

    expect(impression).toMatchObject({
      announcement_id: tenantAnnouncementId,
      tenant_id: ownerTenantId,
      user_id: viewerUserId,
      location: 'HOMEPAGE',
    });

    const ownerCanRead = await withTenantContext(tenantContext(ownerTenantId, viewerUserId), (tx) =>
      tx.announcementImpression.findUnique({ where: { id: impression.id } }),
    );
    expect(ownerCanRead?.tenant_id).toBe(ownerTenantId);

    const viewerCannotRead = await withTenantContext(tenantContext(viewerTenantId, viewerUserId), (tx) =>
      tx.announcementImpression.findUnique({ where: { id: impression.id } }),
    );
    expect(viewerCannotRead).toBeNull();
  });

  itDb('writes a platform announcement impression with a null tenant using the platform RLS context', async () => {
    const impression = await runWithTenantContext(tenantContext(viewerTenantId, viewerUserId), () =>
      recordImpression(globalAnnouncementId, undefined, 'MARKETPLACE', `anonymous-${uniq()}`),
    );

    expect(impression).toMatchObject({
      announcement_id: globalAnnouncementId,
      tenant_id: null,
      user_id: null,
      location: 'MARKETPLACE',
    });

    const tenantCannotRead = await withTenantContext(tenantContext(viewerTenantId, viewerUserId), (tx) =>
      tx.announcementImpression.findUnique({ where: { id: impression.id } }),
    );
    expect(tenantCannotRead).toBeNull();

    const platformCanRead = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.announcementImpression.findUnique({ where: { id: impression.id } }),
    );
    expect(platformCanRead?.tenant_id).toBeNull();
  });
});
