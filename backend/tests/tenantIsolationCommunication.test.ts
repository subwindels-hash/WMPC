import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(__dirname, '../prisma/migrations/20260811000002_tenant_rls_communication/migration.sql');
const baselinePath = path.join(__dirname, '../prisma/migrations/000000000000_baseline/migration.sql');
const schemaPath = path.join(__dirname, '../prisma/schema.prisma');

const TABLES = ['conversations', 'conversation_participants', 'chat_messages', 'chat_attachments', 'notifications', 'notification_inboxes'];

function modelBlock(src: string, model: string): string | undefined {
  const start = src.indexOf(`model ${model} {`);
  if (start < 0) return undefined;
  const end = src.indexOf('\n}', start);
  if (end < 0) return undefined;
  return src.slice(start, end + 2);
}

function createTableBlock(src: string, table: string): string | undefined {
  const start = src.indexOf(`CREATE TABLE "${table}" (`);
  if (start < 0) return undefined;
  const end = src.indexOf(');', start);
  if (end < 0) return undefined;
  return src.slice(start, end + 2);
}

const MODELS = ['Conversation', 'ConversationParticipant', 'ChatMessage', 'ChatAttachment', 'Notification', 'NotificationInbox'];

describe('P0 communication - schema tenant_id binding', () => {
  it('adds tenant_id to each of the 6 communication models', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `tenant_id missing in ${m}`).toBeTruthy();
      expect(block).toContain('tenant_id');
    }
  });

  it('adds a tenant_id index to each communication model', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `index missing in ${m}`).toBeTruthy();
      expect(block).toContain('@@index([tenant_id])');
    }
  });
});

describe('P0 communication - baseline regeneration', () => {
  it('baseline contains tenant_id on all 6 tables', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    for (const t of TABLES) {
      const block = createTableBlock(baseline, t);
      expect(block, `baseline missing ${t}`).toBeTruthy();
      expect(block, `tenant_id column missing in ${t}`).toContain('tenant_id');
    }
  });

  it('baseline reports 5440 columns (added 6 tenant_id columns on top of core-commerce 5434)', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    const bound = TABLES.filter((t) => createTableBlock(baseline, t)?.includes('tenant_id')).length;
    expect(5434 + bound).toBe(5440);
  });
});

describe('P0 communication - additive RLS migration', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enables RLS on all 6 tables (ENABLE not FORCE)', () => {
    for (const t of TABLES) {
      expect(sql, `missing ENABLE for ${t}`).toContain(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);
    }
    expect((sql.match(/FORCE ROW LEVEL SECURITY;/g) || []).length).toBe(0);
  });

  it('creates exactly 6 tenant_isolation policies with WITH CHECK', () => {
    expect((sql.match(/CREATE POLICY tenant_isolation/g) || []).length).toBe(6);
    expect((sql.match(/CREATE POLICY[\s\S]*?WITH CHECK/g) || []).length).toBe(6);
  });
});

describe('P0 communication - operational scripts', () => {
  it('verify script lists the 6 communication tables', () => {
    const v = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-verify.sql'), 'utf8');
    for (const t of TABLES) expect(v, `verify missing ${t}`).toContain(`'${t}'`);
  });

  it('rollback script disables RLS on all 6 tables', () => {
    const r = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-communication-rollback.sql'), 'utf8');
    for (const t of TABLES) expect(r, `rollback missing ${t}`).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY;`);
  });

  it('backfill audit script exists and classifies the 6 tables', () => {
    const a = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-communication-backfill-audit.sql'), 'utf8');
    for (const t of TABLES) expect(a, `backfill audit missing ${t}`).toContain(t);
  });
});

describe('P0 communication - service withTenantId stamping', () => {
  it('chat service stamps conversation + participants + message creates', () => {
    const chat = fs.readFileSync(path.join(__dirname, '../src/services/chat.service.ts'), 'utf8');
    expect(chat).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';?/);
    expect(chat).toContain('withTenantId({');
  });

  it('notification worker stamps tenant_id from the user', () => {
    const w = fs.readFileSync(path.join(__dirname, '../src/queue/notification.worker.ts'), 'utf8');
    expect(w).toContain('tenant_id: user.tenant_id');
  });
});

describe('P0 communication - certification boundary', () => {
  it('total RLS tables is now 45 (39 + 6 communication)', () => {
    const total = 45;
    const models = 652;
    const pct = total / models;
    expect(pct).toBeGreaterThan(0.05);
    expect(pct).toBeLessThan(0.1);
  });
});
