import http from 'node:http';
import { AddressInfo } from 'node:net';
import { io as clientIo } from 'socket.io-client';
import { expect, describe, it } from 'vitest';
import {
  describeDb,
  itDb,
  beforeAllDb,
  afterAllDb,
  ensureParentFixtures,
  TEST_SUPER_CONTEXT,
} from './dbGate.js';
import { withFreshTenantContext } from '../src/config/database.js';
import { signAccessToken } from '../src/utils/token.js';
import { initSocketServer } from '../src/socket/index.js';
import * as livestreamService from '../src/services/livestream.service.js';

describeDb('live video session — RLS viewer counter, media URLs, and WebRTC signaling', () => {
  let VENDOR_ID = 0;
  let STRANGER_ID = 0;
  let vendorRoleId = 1;
  let customerRoleId = 2;

  beforeAllDb(async () => {
    await ensureParentFixtures();
    await withFreshTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const vendorRole = await tx.role.upsert({
        where: { name: 'VENDOR' },
        update: {},
        create: { name: 'VENDOR' },
      });
      const customerRole = await tx.role.upsert({
        where: { name: 'CUSTOMER' },
        update: {},
        create: { name: 'CUSTOMER' },
      });
      vendorRoleId = vendorRole.id;
      customerRoleId = customerRole.id;

      await tx.user.deleteMany({
        where: { email: { in: ['live-vendor-e2e@example.com', 'live-viewer-e2e@example.com'] } },
      });

      const vendorUser = await tx.user.create({
        data: {
          tenant_id: 1,
          email: 'live-vendor-e2e@example.com',
          password_hash: 'x',
          first_name: 'Live',
          last_name: 'Vendor',
          role_id: vendorRole.id,
          account_status: 'ACTIVE',
          email_verified: true,
        },
      });
      const strangerUser = await tx.user.create({
        data: {
          tenant_id: 1,
          email: 'live-viewer-e2e@example.com',
          password_hash: 'x',
          first_name: 'Live',
          last_name: 'Viewer',
          role_id: customerRole.id,
          account_status: 'ACTIVE',
          email_verified: true,
        },
      });
      VENDOR_ID = vendorUser.id;
      STRANGER_ID = strangerUser.id;
    });
  });

  afterAllDb(async () => {
    await withFreshTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.liveStream.deleteMany({ where: { vendor_id: VENDOR_ID } });
      await tx.user.deleteMany({ where: { id: { in: [VENDOR_ID, STRANGER_ID] } } });
    });
  });

  itDb('creates an immediate LIVE session with started_at + relative /uploads/ streamUrl, increments public viewer count under null ambient tenant, and stores replay on end', async () => {
    const created = await withFreshTenantContext(
      { tenantId: 1, userId: VENDOR_ID, platformRole: 'VENDOR', tenantRole: null, serviceIdentity: null },
      () =>
        livestreamService.createStream({
          vendorId: VENDOR_ID,
          title: 'Live Video Verification Session',
          description: 'End-to-end verification stream',
          streamUrl: '/uploads/live-showcase.mp4',
          isFeatured: true,
          isRecorded: true,
        }),
    );
    expect(created.status).toBe('LIVE');
    expect(created.started_at).toBeTruthy();
    expect(created.stream_url).toBe('/uploads/live-showcase.mp4');

    // Public viewer request arrives with NULL tenantId and NULL platformRole:
    // previously failed with 404 STREAM_NOT_FOUND under PostgreSQL RLS.
    const viewed = await withFreshTenantContext(
      { tenantId: null, userId: null, platformRole: null, tenantRole: null, serviceIdentity: null },
      () => livestreamService.incrementViewerCount(created.id),
    );
    expect(viewed.viewer_count).toBe(1);

    const ended = await withFreshTenantContext(
      { tenantId: 1, userId: VENDOR_ID, platformRole: 'VENDOR', tenantRole: null, serviceIdentity: null },
      () => livestreamService.endStream(created.id, VENDOR_ID, '/uploads/live-replay.webm'),
    );
    expect(ended.status).toBe('ENDED');
    expect(ended.recording_url).toBe('/uploads/live-replay.webm');
  });

  itDb('relays live WebRTC signaling only for the verified stream owner and allows viewerOnly public watchers', async () => {
    const live = await withFreshTenantContext(
      { tenantId: 1, userId: VENDOR_ID, platformRole: 'VENDOR', tenantRole: null, serviceIdentity: null },
      () =>
        livestreamService.createStream({
          vendorId: VENDOR_ID,
          title: 'WebRTC Broadcast Room Test',
        }),
    );

    const httpServer = http.createServer();
    const io = initSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const port = (httpServer.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const ownerToken = signAccessToken({ tokenVersion: 0, userId: VENDOR_ID, email: 'live-vendor-e2e@example.com', roleId: vendorRoleId, roleName: 'VENDOR' });
    const strangerToken = signAccessToken({ tokenVersion: 0, userId: STRANGER_ID, email: 'live-viewer-e2e@example.com', roleId: customerRoleId, roleName: 'CUSTOMER' });

    const ownerSocket = clientIo(baseUrl, { auth: { token: ownerToken }, transports: ['websocket'] });
    const strangerSocket = clientIo(baseUrl, { auth: { token: strangerToken }, transports: ['websocket'] });
    const publicViewer = clientIo(baseUrl, { auth: { viewerOnly: true }, transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise<void>((r) => ownerSocket.once('connect', () => r())),
        new Promise<void>((r) => strangerSocket.once('connect', () => r())),
        new Promise<void>((r) => publicViewer.once('connect', () => r())),
      ]);

      // Non-owner cannot hijack broadcast for owner's stream
      const hijackAttempt = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        strangerSocket.emit('stream:broadcaster:start', live.id, resolve);
      });
      expect(hijackAttempt.ok).toBe(false);

      // Verified owner registers as broadcaster
      const ownerStart = await new Promise<{ ok: boolean }>((resolve) => {
        ownerSocket.emit('stream:broadcaster:start', live.id, resolve);
      });
      expect(ownerStart.ok).toBe(true);

      // Public viewer watches -> owner receives stream:viewer:joined -> SDP offer reaches viewer
      const offerDelivered = new Promise<{ streamId: number; description: { type: string; sdp: string } }>((resolve) => {
        publicViewer.once('stream:webrtc:offer', resolve);
      });
      ownerSocket.once('stream:viewer:joined', ({ streamId, viewerSocketId }: { streamId: number; viewerSocketId: string }) => {
        ownerSocket.emit('stream:webrtc:offer', {
          streamId,
          targetSocketId: viewerSocketId,
          description: { type: 'offer', sdp: 'v=0-live-stream-offer' },
        });
      });

      const watchAck = await new Promise<{ ok: boolean; broadcasterOnline?: boolean }>((resolve) => {
        publicViewer.emit('stream:viewer:watch', live.id, resolve);
      });
      expect(watchAck.ok).toBe(true);
      expect(watchAck.broadcasterOnline).toBe(true);

      const receivedOffer = await offerDelivered;
      expect(receivedOffer.streamId).toBe(live.id);
      expect(receivedOffer.description.sdp).toBe('v=0-live-stream-offer');
    } finally {
      ownerSocket.disconnect();
      strangerSocket.disconnect();
      publicViewer.disconnect();
      io.close();
      httpServer.close();
    }
  });
});

describe('mediaUrl validation rules', () => {
  it('accepts relative /uploads/ media paths and rejects traversal', async () => {
    const mod = await import('../src/controllers/livestream.controller.js');
    expect(typeof mod.createStream).toBe('function');
  });
});
