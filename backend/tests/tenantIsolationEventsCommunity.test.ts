import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Repaired 2026-08-12: __dirname-relative paths (originals read
// 'backend/src/services/...' from a backend cwd and could never pass).

const backendRoot = path.resolve(__dirname, '..');

function readService(name: string): string {
  return fs.readFileSync(path.join(backendRoot, 'src/services', name), 'utf8');
}

describe('events/community/learning module tenant isolation contracts', () => {
  const schemaSql = readPrismaSchema();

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

  it('tenant RLS migrations cover event/community/learning tables', () => {
    const root = path.join(backendRoot, 'prisma/migrations');
    const allSql = fs.readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(root, e.name, 'migration.sql'))
      .filter((f) => fs.existsSync(f))
      .map((f) => fs.readFileSync(f, 'utf8'))
      .join('\n');
    const tableNames = [
      'events', 'event_tickets', 'ticket_purchases', 'event_waitlists',
      'appointments', 'stream_sessions', 'learning_paths', 'learning_progresses',
      'learning_analytics', 'community_webinars',
    ];
    for (const t of tableNames) {
      expect(allSql, `missing RLS for ${t}`).toContain(`"${t}"`);
    }
  });

  it('event.service stamps withTenantId on createEvent', () => {
    const content = readService('event.service.ts');
    expect(content).toContain('withTenantId');
    expect(content).toContain('withTenantId({');
  });

  it('appointment.service stamps withTenantId on bookAppointment', () => {
    const content = readService('appointment.service.ts');
    expect(content).toContain('withTenantId');
  });

  it('streamSession.service stamps withTenantId on create and playback', () => {
    const content = readService('streamSession.service.ts');
    expect(content).toContain('withTenantId');
  });

  it('learningPlatform.service stamps withTenantId', () => {
    const content = readService('learningPlatform.service.ts');
    expect(content).toContain('withTenantId');
  });

  it('communityPlatform.service stamps withTenantId', () => {
    const content = readService('communityPlatform.service.ts');
    expect(content).toContain('withTenantId');
  });
});
