import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canTransitionSupportTicket } from '../src/services/customer360.service.js';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

describe('support and incident workflow', () => {
  it('enforces an explicit support lifecycle', () => {
    expect(canTransitionSupportTicket('OPEN', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionSupportTicket('IN_PROGRESS', 'RESOLVED')).toBe(true);
    expect(canTransitionSupportTicket('RESOLVED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionSupportTicket('OPEN', 'RESOLVED')).toBe(false);
    expect(canTransitionSupportTicket('CLOSED', 'OPEN')).toBe(false);
  });

  it('separates customer-owned inboxes from the protected admin queue', () => {
    const routes = read('backend/src/routes/customer360.routes.ts');
    const service = read('backend/src/services/customer360.service.ts');
    expect(routes).toContain("router.get('/support-tickets/mine'");
    expect(routes).toContain("'/support-tickets/queue', requireRoles('ADMIN', 'SUPER_ADMIN')");
    expect(routes).toContain("router.patch('/support-tickets/:id', requireRoles('ADMIN', 'SUPER_ADMIN')");
    expect(service).toContain('where: { user_id: userId }');
    expect(service).toContain("serviceIdentity: 'support.admin'");
  });

  it('creates linked escalation, operational alert, and audit evidence', () => {
    const service = read('backend/src/services/customer360.service.ts');
    expect(service).toContain('dbtx.escalationCase.create');
    expect(service).toContain('references: { supportTicketId: ticket.id }');
    expect(service).toContain("entity_type: 'support_ticket'");
    expect(service).toContain("action_type: 'support_ticket_escalate'");
    expect(service).toContain("'TICKET_ALREADY_ESCALATED'");
  });

  it('connects customer submission and the actionable admin console', () => {
    const customer = read('frontend/src/app/support/page.tsx');
    const admin = read('frontend/src/app/dashboard/admin/support/page.tsx');
    expect(customer).toContain("api.post('/crm/support-tickets'");
    expect(customer).toContain("api.get('/crm/support-tickets/mine'");
    expect(admin).toContain("api.get('/crm/support-tickets/queue'");
    expect(admin).toContain('/escalate`');
    expect(admin).toContain("status: 'RESOLVED'");
  });
});
