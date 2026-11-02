import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

describe('event ticket cleanup destructive-safety architecture', () => {
  it('never deletes purchases, orders, payments, refunds, settlements or check-in history', () => {
    const source = read('backend/src/services/eventTicketCleanup.service.ts');
    expect(source).not.toMatch(/ticketPurchase\.(?:delete|deleteMany)/);
    expect(source).not.toMatch(/(?:order|paymentTransaction|paymentIntent|refund|dispute|vendorSettlement|escrowLedger)\.(?:delete|deleteMany)/);
    expect(source).toContain('qr_code: null');
    expect(source).toContain("outcome = 'ARCHIVED'");
    expect(source).toContain('financialRecordsPreserved: true');
  });

  it('keeps cleanup history independent from event/ticket cascades', () => {
    const schema = readPrismaSchema();
    const model = schema.match(/model EventTicketCleanup \{([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(model).toContain('ticket_id');
    expect(model).not.toContain('@relation');
    expect(model).not.toContain('onDelete: Cascade');
    const migration = read('backend/prisma/migrations/20261022120000_event_ticket_retention/migration.sql');
    const table = migration.match(/CREATE TABLE IF NOT EXISTS "event_ticket_cleanups" \(([\s\S]*?)\n\);/)?.[1] ?? '';
    expect(table).not.toContain('FOREIGN KEY');
  });

  it('delists first and blocks access destruction on safety holds', () => {
    const source = read('backend/src/services/eventTicketCleanup.service.ts');
    const archive = source.indexOf('const listings = await archivePublicListings');
    const safetyDefer = source.indexOf('if (safety) {', archive);
    const revoke = source.indexOf('const revoked = await tx.ticketPurchase.updateMany', safetyDefer);
    expect(archive).toBeGreaterThan(-1);
    expect(safetyDefer).toBeGreaterThan(archive);
    expect(revoke).toBeGreaterThan(safetyDefer);
    expect(source).toContain("where: { ticket_id: job.ticket_id, access_revoked_at: null }");
  });

  it('starts the durable scheduler automatically with the hosted workers', () => {
    const queue = read('backend/src/queue/queue.ts');
    expect(queue).toContain("import('../jobs/eventTicketCleanup.job.js')");
    expect(queue).toContain('eventTicketCleanup.startEventTicketCleanupWorker()');
    const job = read('backend/src/jobs/eventTicketCleanup.job.ts');
    expect(job).toContain('void tick();');
    expect(job).toContain('setInterval');
  });

  it('closes every sale path and public read against delisted listings', () => {
    const events = read('backend/src/services/event.service.ts');
    const checkout = read('backend/src/services/checkoutEntitlement.service.ts');
    expect(events).toContain("listing_status: 'ACTIVE'");
    expect(events).toContain('TICKET_ACCESS_REVOKED');
    expect(checkout).toContain("listing_status: 'ACTIVE'");
    const routes = read('backend/src/routes/event.routes.ts');
    expect(routes.indexOf("'/admin/ticket-cleanup'")).toBeLessThan(routes.indexOf("'/:id'"));
    expect(routes).toContain("requireRoles('SUPER_ADMIN')");
  });
});
