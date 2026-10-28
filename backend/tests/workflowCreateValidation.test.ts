import { describe, it, expect, vi, beforeEach } from 'vitest';

// Regression: POST /workflows stored workflows with no steps or unknown step
// types (201), and an unknown trigger reached the database and returned 500.
// The controller must reject these with a 400 before the service runs.

const createWorkflow = vi.fn(async (_creator: number, input: { name: string }) => ({ id: 1, ...input, version: 1 }));

vi.mock('../src/services/workflow.service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/workflow.service.js')>();
  return { ...actual, createWorkflow: (...args: [number, { name: string; trigger: string; nodes?: Array<Record<string, unknown>> }]) => createWorkflow(...args) };
});

import { create } from '../src/controllers/workflow.controller.js';

function run(body: unknown) {
  const req = { body, user: { userId: 7 } } as never;
  const json = vi.fn();
  const res = { status: vi.fn(() => res), json } as never as { status: (n: number) => unknown; json: (b: unknown) => unknown };
  const next = vi.fn();
  return create(req, res as never, next).then(() => ({ next, json, res }));
}

describe('POST /workflows validation', () => {
  beforeEach(() => createWorkflow.mockClear());

  it('rejects a workflow with no steps', async () => {
    const { next } = await run({ name: 'Empty', trigger: 'MANUAL', nodes: [] });
    const err = next.mock.calls[0][0] as { statusCode?: number; code?: string; message?: string };
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.message).toMatch(/at least one node/);
    expect(createWorkflow).not.toHaveBeenCalled();
  });

  it('rejects a workflow with a missing node list', async () => {
    const { next } = await run({ name: 'No nodes', trigger: 'MANUAL' });
    expect((next.mock.calls[0][0] as { statusCode?: number }).statusCode).toBe(400);
    expect(createWorkflow).not.toHaveBeenCalled();
  });

  it('rejects an unknown step type', async () => {
    const { next } = await run({ name: 'Bad step', trigger: 'MANUAL', nodes: [{ type: 'nonsense' }] });
    const err = next.mock.calls[0][0] as { statusCode?: number; message?: string };
    expect(err.statusCode).toBe(400);
    expect(err.message).toMatch(/invalid type "nonsense"/);
    expect(createWorkflow).not.toHaveBeenCalled();
  });

  it('rejects an unknown trigger with a validation error instead of reaching the database', async () => {
    const { next } = await run({ name: 'Bad trigger', trigger: 'NOT_A_TRIGGER', nodes: [{ type: 'action' }] });
    const err = next.mock.calls[0][0] as { name?: string };
    expect(err.name).toBe('ZodError');
    expect(createWorkflow).not.toHaveBeenCalled();
  });

  it('rejects a blank name', async () => {
    const { next } = await run({ name: '   ', trigger: 'MANUAL', nodes: [{ type: 'action' }] });
    expect((next.mock.calls[0][0] as { name?: string }).name).toBe('ZodError');
    expect(createWorkflow).not.toHaveBeenCalled();
  });

  it('creates a workflow with a valid trigger and steps', async () => {
    const { next, json } = await run({
      name: 'Vendor Registration',
      trigger: 'USER_REGISTERED',
      nodes: [{ type: 'action', config: { step: 'Start' } }, { type: 'approval' }],
    });
    expect(next).not.toHaveBeenCalled();
    expect(createWorkflow).toHaveBeenCalledWith(7, expect.objectContaining({ name: 'Vendor Registration', trigger: 'USER_REGISTERED' }));
    expect(json).toHaveBeenCalled();
  });
});
