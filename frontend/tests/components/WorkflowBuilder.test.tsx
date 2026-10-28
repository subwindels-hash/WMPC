import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import WorkflowBuilder from '@/components/workflow/WorkflowBuilder';

// Admin → Workflow automation. Regression coverage for the silent-failure
// behaviour: load errors, rejected creates and the empty-name check must all be
// visible to the administrator, and the list must only change on a server-accepted create.

const existing = {
  id: 1,
  name: 'Order follow-up',
  trigger: 'ORDER_PAID',
  is_active: true,
  version: 1,
  nodes: [{ type: 'action' }, { type: 'condition' }],
};

function mockGets(workflows: unknown[], runs: unknown[] = []) {
  return vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url === '/workflows') return { data: { success: true, data: workflows } } as never;
    if (url === '/workflows/runs') return { data: { success: true, data: runs } } as never;
    throw new Error(`unexpected GET ${url}`);
  });
}

describe('WorkflowBuilder', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists existing workflows and recent runs', async () => {
    mockGets([existing], [{ id: 9, workflow_id: 1, status: 'COMPLETED', started_at: '2026-10-27T10:00:00.000Z', completed_at: null, error: null }]);

    render(<WorkflowBuilder />);

    // The name shows once in the workflow list and once against its run.
    expect(await screen.findAllByText('Order follow-up')).toHaveLength(2);
    expect(screen.getByText(/Trigger ORDER_PAID · version 1 · 2 steps/)).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText(/COMPLETED/)).toBeInTheDocument();
  });

  it('shows the server message when the workflow list cannot be loaded', async () => {
    vi.spyOn(api, 'get').mockRejectedValue({ response: { data: { error: { message: 'Database unavailable' } } } });

    render(<WorkflowBuilder />);

    expect(await screen.findByText('Workflows did not load')).toBeInTheDocument();
    expect(screen.getByText('Database unavailable')).toBeInTheDocument();
  });

  it('asks for a name instead of sending an empty workflow', async () => {
    mockGets([]);
    const post = vi.spyOn(api, 'post');

    render(<WorkflowBuilder />);
    await screen.findByText('No workflows yet. Create one above.');
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a name for the workflow.');
    expect(post).not.toHaveBeenCalled();
  });

  it('creates a workflow, adds it to the list and clears the name', async () => {
    mockGets([]);
    const created = { ...existing, id: 2, name: 'Vendor Registration', trigger: 'USER_REGISTERED' };
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true, data: created } } as never);

    render(<WorkflowBuilder />);
    await screen.findByText('No workflows yet. Create one above.');

    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: '  Vendor Registration  ' } });
    fireEvent.change(screen.getByLabelText('Trigger'), { target: { value: 'USER_REGISTERED' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }));

    await waitFor(() => expect(screen.getByText('Vendor Registration')).toBeInTheDocument());
    expect(post).toHaveBeenCalledWith('/workflows', expect.objectContaining({ name: 'Vendor Registration', trigger: 'USER_REGISTERED' }));
    expect(screen.getByLabelText('Workflow name')).toHaveValue('');
    expect(screen.getByRole('status')).toHaveTextContent('Workflow "Vendor Registration" was created.');
  });

  it('shows the server rejection and does not add the workflow to the list', async () => {
    mockGets([]);
    vi.spyOn(api, 'post').mockRejectedValue({ response: { data: { error: { message: 'Workflow must have at least one node' } } } });

    render(<WorkflowBuilder />);
    await screen.findByText('No workflows yet. Create one above.');

    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Broken' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Workflow must have at least one node');
    expect(screen.queryByText('Broken')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Broken');
  });
});
