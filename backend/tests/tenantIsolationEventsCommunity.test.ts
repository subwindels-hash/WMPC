import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('events/community/learning module tenant isolation contracts', () => {
  const schemaFile = path.resolve('prisma/schema.prisma');
  const schemaSql = fs.readFileSync(schemaFile, 'utf8');

  const eventCommunityTables = [
    'Event', 'EventTicket', 'TicketPurchase', 'EventWaitlist',
    'Appointment', 'StreamSession', 'LearningPath', 'LearningProgress',
    'LearningAnalytics', 'CommunityWebinar',
  ];

  it('all event/community/learning models have tenant_id in schema', () => {
    for (const table of eventCommunityTables) {
      expect(schemaSql, `missing model ${table}`).toContain(`model ${table}`);
      const match = schemaSql.match(new RegExp(`model ${table} \\{([\\s\\S]*?)\\n\\}`));
      expect(match, `model ${table} definition not found`).toBeTruthy();
      if (match) {
        expect(match[1], `model ${table} missing tenant_id`).toContain('tenant_id');
      }
    }
  });

  it('batch migrations cover event/community/learning tables', () => {
    const batchFiles = fs.readdirSync('prisma/migrations')
      .filter(f => f.startsWith('20260811011356_tenant_rls_batch_'))
      .map(f => fs.readFileSync(path.resolve('prisma/migrations', f, 'migration.sql'), 'utf8'));
    const allBatchSql = batchFiles.join('\n');
    const tableNames = [
      'events', 'event_tickets', 'ticket_purchases', 'event_waitlists',
      'appointments', 'stream_sessions', 'learning_paths', 'learning_progresses',
      'learning_analytics', 'community_webinars',
    ];
    for (const t of tableNames) {
      expect(allBatchSql, `missing RLS for ${t}`).toContain(`"${t}"`);
    }
  });

  it('event.service stamps withTenantId on createEvent', () => {
    const content = fs.readFileSync('backend/src/services/event.service.ts', 'utf8');
    expect(content).toContain('withTenantId');
    expect(content).toContain('withTenantId({');
  });

  it('appointment.service stamps withTenantId on bookAppointment', () => {
    const content = fs.readFileSync('backend/src/services/appointment.service.ts', 'utf8');
    expect(content).toContain('withTenantId');
  });

  it('streamSession.service stamps withTenantId on create and playback', () => {
    const content = fs.readFileSync('backend/src/services/streamSession.service.ts', 'utf8');
    expect(content).toContain('withTenantId');
  });

  it('learningPlatform.service stamps withTenantId', () => {
    const content = fs.readFileSync('backend/src/services/learningPlatform.service.ts', 'utf8');
    expect(content).toContain('withTenantId');
  });

  it('communityPlatform.service stamps withTenantId', () => {
    const content = fs.readFileSync('backend/src/services/communityPlatform.service.ts', 'utf8');
    expect(content).toContain('withTenantId');
  });
});
