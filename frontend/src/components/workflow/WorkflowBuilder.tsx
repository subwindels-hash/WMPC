'use client';
import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';

// Admin → Workflow automation.
//
// Lists the platform's workflows and their recent runs, and creates a new workflow
// from a name and a trigger. The backend (GET/POST /workflows, GET /workflows/runs)
// is the source of truth: every failure is shown to the administrator with the
// server's own message instead of being swallowed, and the list is only changed
// after the server has accepted a create.

export const WORKFLOW_TRIGGERS = [
  'ORDER_CREATED',
  'ORDER_PAID',
  'ORDER_DELIVERED',
  'PRODUCT_CREATED',
  'USER_REGISTERED',
  'FRAUD_DETECTED',
  'MANUAL',
  'SCHEDULED',
] as const;

// A new workflow starts with a single action step followed by a condition step.
// The steps are the platform's default starter graph; they are not user-editable here yet.
const STARTER_NODES = [
  { type: 'action', config: { step: 'Start' }, next: 1 },
  { type: 'condition', config: { field: 'total', operator: '>', value: 1000 } },
];

export interface WorkflowSummary {
  id: number;
  name: string;
  trigger: string;
  is_active: boolean;
  version: number;
  nodes: Array<{ type?: string }>;
}

export interface WorkflowRunSummary {
  id: number;
  workflow_id: number;
  status: string;
  started_at: string;
  completed_at: string | null;
  error: string | null;
}

function errorMessage(err: unknown, fallback: string): string {
  const candidate = err as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string };
  return candidate?.response?.data?.error?.message ?? candidate?.response?.data?.message ?? candidate?.message ?? fallback;
}

export default function WorkflowBuilder() {
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [runs, setRuns] = useState<WorkflowRunSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<string>('ORDER_CREATED');
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [wfRes, runRes] = await Promise.all([api.get('/workflows'), api.get('/workflows/runs')]);
      setWorkflows((wfRes.data?.data ?? []) as WorkflowSummary[]);
      setRuns((runRes.data?.data ?? []) as WorkflowRunSummary[]);
    } catch (err) {
      setLoadError(errorMessage(err, 'Could not load workflows. Check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    setNotice(null);
    if (!trimmed) {
      setFormError('Enter a name for the workflow.');
      return;
    }
    setFormError(null);
    setCreating(true);
    try {
      const res = await api.post('/workflows', { name: trimmed, trigger, nodes: STARTER_NODES });
      const created = res.data?.data as WorkflowSummary;
      setWorkflows((current) => [created, ...current]);
      setName('');
      setNotice(`Workflow "${created.name}" was created.`);
    } catch (err) {
      setFormError(errorMessage(err, 'The workflow could not be created.'));
    } finally {
      setCreating(false);
    }
  };

  const workflowName = (id: number) => workflows.find((w) => w.id === id)?.name ?? `Workflow #${id}`;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-base font-semibold text-slate-900">New workflow</h2>
        <p className="mt-1 text-xs text-slate-500">
          Choose the event that starts the workflow. It begins with a starter graph: an action step, then a condition step.
        </p>
        <form onSubmit={create} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
          <div className="min-w-0 flex-1">
            <label htmlFor="workflow-name" className="sr-only">Workflow name</label>
            <input
              id="workflow-name"
              className="w-full rounded-md border border-slate-300 p-2 text-sm"
              placeholder="Workflow name, e.g. Vendor Registration"
              value={name}
              maxLength={200}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={formError ? true : undefined}
              aria-describedby={formError ? 'workflow-form-error' : undefined}
            />
          </div>
          <label htmlFor="workflow-trigger" className="sr-only">Trigger</label>
          <select
            id="workflow-trigger"
            className="rounded-md border border-slate-300 p-2 text-sm"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
          >
            {WORKFLOW_TRIGGERS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <Button type="submit" disabled={creating}>
            {creating ? 'Creating…' : 'Create workflow'}
          </Button>
        </form>
        {formError && (
          <p id="workflow-form-error" role="alert" className="mt-2 text-sm text-rose-700">{formError}</p>
        )}
        {notice && !formError && (
          <p role="status" className="mt-2 text-sm text-emerald-700">{notice}</p>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Workflows ({workflows.length})</h2>
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
        </div>

        {loadError && (
          <div className="mt-3">
            <Alert variant="error" title="Workflows did not load">{loadError}</Alert>
          </div>
        )}

        {loading && !loadError && <p className="mt-3 text-sm text-slate-500">Loading workflows…</p>}

        {!loading && !loadError && workflows.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">No workflows yet. Create one above.</p>
        )}

        {workflows.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100">
            {workflows.map((w) => (
              <li key={w.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-slate-900">{w.name}</p>
                  <p className="text-xs text-slate-500">
                    Trigger {w.trigger} · version {w.version} · {Array.isArray(w.nodes) ? w.nodes.length : 0} steps
                  </p>
                </div>
                <span className={`text-xs font-semibold ${w.is_active ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {w.is_active ? 'Active' : 'Inactive'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Recent runs ({runs.length})</h2>
        {!loading && !loadError && runs.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">No workflow runs yet.</p>
        )}
        {runs.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                <span className="break-words text-slate-800">{workflowName(r.workflow_id)}</span>
                <span className="text-xs text-slate-500">
                  {r.status} · started {new Date(r.started_at).toLocaleString()}
                  {r.error ? ` · ${r.error}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
