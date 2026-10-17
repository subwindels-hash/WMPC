import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

function registered(router: Router): string[] {
  const stack = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> }).stack;
  const out: string[] = [];
  for (const layer of stack) {
    if (!layer.route) continue;
    for (const method of Object.keys(layer.route.methods)) {
      out.push(`${method.toUpperCase()} ${layer.route.path}`);
    }
  }
  return out;
}

const root = path.resolve('src');

describe('AI workforce HTTP surface', () => {
  it('exposes every orchestration operation the admin console calls', async () => {
    const { aiWorkforceRoutes } = await import('../src/routes/aiWorkforce.routes.js');
    const routes = registered(aiWorkforceRoutes);
    for (const route of [
      'GET /overview',
      'GET /runtime',
      'GET /audit',
      'GET /tasks',
      'POST /tasks',
      'GET /tasks/:id',
      'POST /tasks/:id/approve',
      'POST /tasks/:id/reject',
      'POST /tasks/:id/run',
      'POST /tasks/:id/cancel',
      'POST /tasks/:id/summarize',
      'POST /tasks/:id/handoff',
      'POST /sessions/:sessionKey/resume',
    ]) {
      expect(routes, route).toContain(route);
    }
  });

  it('is mounted under /ai-workforce', () => {
    const source = fs.readFileSync(path.join(root, 'routes/index.ts'), 'utf8');
    expect(source).toContain("router.use('/ai-workforce', aiWorkforceRoutes)");
  });

  it('gates the surface to administrators', () => {
    const source = fs.readFileSync(path.join(root, 'routes/aiWorkforce.routes.ts'), 'utf8');
    expect(source).toContain("requireRoles('ADMIN', 'SUPER_ADMIN')");
    expect(source).toContain('authenticate');
  });
});

describe('human handoff enforcement', () => {
  it('refuses an AI reply after a conversation is escalated to a human', () => {
    const source = fs.readFileSync(path.join(root, 'services/commerceAssistant.service.ts'), 'utf8');
    const start = source.indexOf('export async function sendMessage');
    const end = source.indexOf('export async function submitFeedback');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const sendMessage = source.slice(start, end);

    expect(sendMessage).toContain("session.status === 'ESCALATED'");
    expect(sendMessage).toContain('HUMAN_HANDOFF_ACTIVE');
    expect(sendMessage).toContain('handoffBlocksReply');
    // The guard must run before any message row is written.
    expect(sendMessage.indexOf('HUMAN_HANDOFF_ACTIVE')).toBeLessThan(sendMessage.indexOf('commerceAssistantMessage.create'));
  });

  it('records a durable handoff on the session the AI consults', () => {
    const source = fs.readFileSync(path.join(root, 'services/aiWorkforce.service.ts'), 'utf8');
    expect(source).toContain("status: 'HANDED_OFF'");
    expect(source).toMatch(/handoffBlocksReply\(\s*session\.status\s*\)/);
  });
});

describe('orchestration schema', () => {
  const migration = fs.readFileSync(
    path.join('prisma/migrations/20261017000000_ai_workforce_orchestration/migration.sql'),
    'utf8',
  );

  it('adds every durable field the orchestrator writes', () => {
    for (const column of [
      'correlation_id', 'idempotency_key', 'parent_task_id', 'session_key', 'attempt_count',
      'max_attempts', 'approval_status', 'approved_by', 'approved_at', 'approval_note',
      'error_code', 'error_message', 'started_at', 'cancelled_at',
    ]) {
      expect(migration, column).toContain(`"${column}"`);
    }
  });

  it('enforces uniqueness in the database, not in application code', () => {
    expect(migration).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_tasks_correlation_id_key"');
    expect(migration).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_tasks_idempotency_key_key"');
  });

  it('does not create a second task table', () => {
    expect(migration).not.toMatch(/CREATE TABLE/i);
    expect(migration).toContain('ALTER TABLE "ai_agent_tasks"');
  });
});

describe('provider isolation', () => {
  it('does not call the model from the task execution path', () => {
    const source = fs.readFileSync(path.join(root, 'services/aiWorkforce.service.ts'), 'utf8');
    const runStart = source.indexOf('export async function runTask');
    const runEnd = source.indexOf('BEST-EFFORT PROSE') >= 0 ? source.indexOf('BEST-EFFORT PROSE') : source.indexOf('export async function summarizeTask');
    const runBody = source.slice(runStart, runEnd);
    expect(runStart).toBeGreaterThan(-1);
    expect(runBody).not.toContain('provider.generate');
    expect(runBody).not.toContain('getAiInferenceProvider');
  });

  it('keeps inference confined to the summariser, after the task is durable', () => {
    const source = fs.readFileSync(path.join(root, 'services/aiWorkforce.service.ts'), 'utf8');
    const summarizeStart = source.indexOf('export async function summarizeTask');
    const summarizeEnd = source.indexOf('export async function handoffToHuman');
    const summarizer = source.slice(summarizeStart, summarizeEnd);
    expect(summarizer).toContain('provider.generate');
    expect(summarizer).toContain('degraded: true');
  });
});
