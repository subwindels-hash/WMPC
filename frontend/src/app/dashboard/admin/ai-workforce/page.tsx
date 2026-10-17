'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

// ============================================================
// AI Workforce — admin orchestration console
//
// Every control on this page corresponds to a real backend operation:
//   GET  /ai-workforce/overview
//   GET  /ai-workforce/tasks
//   POST /ai-workforce/tasks
//   POST /ai-workforce/tasks/:id/{approve,reject,run,cancel,handoff}
//   POST /ai-workforce/sessions/:key/resume
//   GET  /ai-workforce/audit
//   GET  /ai-workforce/runtime
//
// There are no local-only switches and no simulated results. If the
// backend does not answer, the page says so instead of inventing state.
// ============================================================

interface ProfileRow {
  key: string;
  name: string;
  agentType: string;
  department: string;
  description: string;
  reportingOnly: boolean;
  tools: string[];
  effectiveTools: string[];
  disabledTools: string[];
  registered: boolean;
  status: string;
  tasksCompleted: number;
}

interface Overview {
  profiles: ProfileRow[];
  counts: Record<string, number>;
  metrics: {
    tasks: number;
    completed: number;
    failed: number;
    failureRate: number;
    totalCostUnits: number;
    avgDurationMs: number | null;
  };
  totalTasks: number;
  pendingApprovals: number;
  openHandoffs: number;
  recentTasks: Array<{ id: number; correlation_id: string | null; status: string; approval_status: string; created_at: string }>;
}

interface TaskRow {
  id: number;
  correlation_id: string | null;
  agent: { name: string; type: string; status: string };
  agentKey: string | null;
  intent: string | null;
  request: string | null;
  steps: string[];
  status: string;
  approval_status: string;
  attempt_count: number;
  max_attempts: number;
  error_code: string | null;
  error_message: string | null;
  summary: string | null;
  degraded: boolean;
  result_count: number;
  session_key: string | null;
  injection_suspected: boolean;
  injection_signals: string[];
  created_at: string;
}

interface AuditRow {
  id: number;
  action: string;
  actor_role: string | null;
  task_id: number | null;
  metadata: Record<string, unknown> | null;
  at: string;
}

interface RuntimeStatus {
  provider: string;
  model: string;
  available: boolean;
  detail: string | null;
  marketplaceImpact: string;
  fallback: string;
}

const STATUS_STYLES: Record<string, string> = {
  COMPLETED: 'bg-green-50 text-green-700 border-green-200',
  FAILED: 'bg-red-50 text-red-700 border-red-200',
  RUNNING: 'bg-blue-50 text-blue-700 border-blue-200',
  PENDING: 'bg-gray-50 text-gray-700 border-gray-200',
  AWAITING_APPROVAL: 'bg-amber-50 text-amber-800 border-amber-200',
  CANCELLED: 'bg-gray-100 text-gray-500 border-gray-200',
};

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status] ?? 'bg-gray-50 text-gray-600 border-gray-200'}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

function AiWorkforceAdmin() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [runtime, setRuntime] = useState<RuntimeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyTask, setBusyTask] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [agentKey, setAgentKey] = useState('commerce-assistant');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    const [overviewRes, tasksRes, auditRes, runtimeRes] = await Promise.all([
      api.get('/ai-workforce/overview').catch(() => null),
      api.get(`/ai-workforce/tasks?limit=25${statusFilter ? `&status=${statusFilter}` : ''}`).catch(() => null),
      api.get('/ai-workforce/audit?limit=20').catch(() => null),
      api.get('/ai-workforce/runtime').catch(() => null),
    ]);
    if (!overviewRes) {
      setLoadError('The workforce API did not respond. No local fallback state is shown.');
    }
    if (overviewRes?.data?.data) setOverview(overviewRes.data.data);
    if (tasksRes?.data?.data) setTasks(tasksRes.data.data);
    if (auditRes?.data?.data) setAudit(auditRes.data.data);
    if (runtimeRes?.data?.data) setRuntime(runtimeRes.data.data);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => { void load(); }, [load]);

  async function act(taskId: number, action: string, body?: Record<string, unknown>) {
    setBusyTask(taskId);
    try {
      const res = await api.post(`/ai-workforce/tasks/${taskId}/${action}`, body ?? {});
      const data = res?.data?.data;
      toast.success(`${action} accepted${data?.task?.status ? ` — ${data.task.status}` : ''}`);
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || `${action} failed`);
    } finally {
      setBusyTask(null);
    }
  }

  async function submit() {
    if (!message.trim()) { toast.error('Describe the task first'); return; }
    setSubmitting(true);
    try {
      const res = await api.post('/ai-workforce/tasks', {
        agentKey,
        message,
        // Client reference lets a retried click replay the same task instead
        // of creating a second one.
        idempotencyKey: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      });
      const task = res?.data?.data?.task;
      toast.success(task ? `Task #${task.id} ${task.status === 'AWAITING_APPROVAL' ? 'awaiting approval' : 'queued'}` : 'Task submitted');
      setMessage('');
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || 'Could not submit the task');
    } finally {
      setSubmitting(false);
    }
  }

  async function setAgentStatus(agentType: string, status: 'ACTIVE' | 'PAUSED' | 'RETIRED') {
    try {
      await api.patch(`/ai-workforce/agents/${agentType}`, { status });
      toast.success(`${agentType} → ${status}`);
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || 'Could not change the agent status');
    }
  }

  async function toggleTool(agentType: string, tool: string, enabled: boolean) {
    try {
      await api.put(`/ai-workforce/agents/${agentType}/tools`, { tool, enabled });
      toast.success(`${tool} ${enabled ? 'enabled' : 'disabled'} for ${agentType}`);
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || 'Could not change the tool permission');
    }
  }

  async function resume(sessionKey: string) {
    try {
      await api.post(`/ai-workforce/sessions/${encodeURIComponent(sessionKey)}/resume`, {});
      toast.success('Conversation handed back to AI');
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || 'Could not resume');
    }
  }

  const counts = useMemo(() => overview?.counts ?? {}, [overview]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AI Workforce</h1>
          <p className="text-sm text-gray-500">
            One governed orchestration layer over the existing agents and marketplace services.
            Every task is persisted, authorised, audited and — when it changes something — approved by a person.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2">
          <span className={`h-2.5 w-2.5 rounded-full ${runtime?.available ? 'bg-green-500' : 'bg-amber-500'}`} />
          <div className="text-xs">
            <p className="font-medium text-gray-900">
              {runtime ? `${runtime.provider} · ${runtime.model}` : 'Runtime unknown'}
            </p>
            <p className="text-gray-500">
              {runtime?.available ? 'Model online' : 'Model unavailable — deterministic tool fallback'}
            </p>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: 'Total tasks', value: overview?.totalTasks ?? 0 },
          { label: 'Awaiting approval', value: overview?.pendingApprovals ?? 0 },
          { label: 'Running', value: counts.RUNNING ?? 0 },
          { label: 'Completed', value: counts.COMPLETED ?? 0 },
          { label: 'Human handoffs', value: overview?.openHandoffs ?? 0 },
        ].map((stat) => (
          <Card key={stat.label}>
            <p className="text-xs uppercase tracking-wide text-gray-500">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{loading ? '—' : stat.value}</p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <p className="text-xs uppercase tracking-wide text-gray-500">Cost units (last 200 tasks)</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">{overview?.metrics?.totalCostUnits ?? 0}</p>
          <p className="mt-1 text-xs text-gray-500">One unit per completed tool call — deterministic, never estimated from tokens.</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-gray-500">Average execution</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {overview?.metrics?.avgDurationMs != null ? `${overview.metrics.avgDurationMs} ms` : '—'}
          </p>
          <p className="mt-1 text-xs text-gray-500">Measured across the retained task window.</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-gray-500">Failure rate</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">{overview?.metrics?.failureRate ?? 0}%</p>
          <p className="mt-1 text-xs text-gray-500">
            {overview?.metrics ? `${overview.metrics.failed} failed of ${overview.metrics.tasks} recent tasks` : 'No data yet'}
          </p>
        </Card>
      </div>

      <Card title="Submit a task" subtitle="The router picks the governed agent from the message, or you can pin one.">
        <div className="grid gap-3 md:grid-cols-[240px_1fr_auto] md:items-start">
          <select
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
            value={agentKey}
            onChange={(event) => setAgentKey(event.target.value)}
            aria-label="Agent profile"
          >
            {(overview?.profiles ?? []).map((profile) => (
              <option key={profile.key} value={profile.key}>
                {profile.name}
              </option>
            ))}
          </select>
          <textarea
            className="min-h-[44px] rounded-lg border border-gray-300 px-3 py-2 text-sm"
            placeholder="e.g. Which orders are late and what is blocking fulfilment?"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={2}
          />
          <Button onClick={submit} isLoading={submitting}>Queue task</Button>
        </div>
      </Card>

      <Card
        title="Tasks"
        subtitle="Every row is an ai_agent_tasks record. Approval is attributed to the admin who made it."
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter tasks by status"
          >
            <option value="">All statuses</option>
            {['PENDING', 'AWAITING_APPROVAL', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'].map((status) => (
              <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <Button size="sm" variant="secondary" onClick={() => void load()}>Refresh</Button>
        </div>

        {tasks.length === 0 ? (
          <p className="text-sm text-gray-500">No tasks yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {tasks.map((task) => (
              <div key={task.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      #{task.id} · {task.agent.name}
                      {task.agentKey && <span className="ml-2 text-xs font-normal text-gray-400">{task.agentKey}</span>}
                    </p>
                    <p className="truncate text-xs text-gray-500">{task.request ?? '—'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={task.status} />
                    {task.approval_status === 'PENDING' && (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-800">
                        approval pending
                      </span>
                    )}
                    {task.injection_suspected && (
                      <span
                        className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-700"
                        title={`Signals: ${task.injection_signals.join(', ')}`}
                      >
                        injection flags
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                  <span>steps: {task.steps.join(', ') || '—'}</span>
                  <span>attempts: {task.attempt_count}/{task.max_attempts}</span>
                  <span>results: {task.result_count}</span>
                  {task.correlation_id && <span className="font-mono">{task.correlation_id.slice(0, 8)}…</span>}
                  <span>{formatDate(task.created_at)}</span>
                </div>

                {task.error_message && (
                  <p className="mt-1 rounded bg-red-50 px-2 py-1 text-xs text-red-700">
                    {task.error_code}: {task.error_message}
                  </p>
                )}
                {task.summary && <p className="mt-1 whitespace-pre-line text-xs text-gray-600">{task.summary}</p>}

                <div className="mt-2 flex flex-wrap gap-2">
                  {task.status === 'AWAITING_APPROVAL' && (
                    <>
                      <Button size="sm" isLoading={busyTask === task.id} onClick={() => act(task.id, 'approve', { run: true })}>
                        Approve &amp; run
                      </Button>
                      <Button size="sm" variant="danger" disabled={busyTask === task.id} onClick={() => act(task.id, 'reject')}>
                        Reject
                      </Button>
                    </>
                  )}
                  {(task.status === 'PENDING' || task.status === 'FAILED') && task.approval_status !== 'PENDING' && (
                    <Button size="sm" isLoading={busyTask === task.id} onClick={() => act(task.id, 'run')}>
                      {task.status === 'FAILED' ? 'Retry' : 'Run'}
                    </Button>
                  )}
                  {task.status !== 'COMPLETED' && task.status !== 'CANCELLED' && task.status !== 'FAILED' && (
                    <Button size="sm" variant="secondary" disabled={busyTask === task.id} onClick={() => act(task.id, 'cancel')}>
                      Cancel
                    </Button>
                  )}
                  {task.session_key && task.status !== 'CANCELLED' && (
                    <Button size="sm" variant="ghost" disabled={busyTask === task.id} onClick={() => resume(task.session_key as string)}>
                      Hand back to AI
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Agent roster" subtitle="These are governed task profiles over the existing registry — not a second agent platform.">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="py-2 pr-4">Agent</th>
                <th className="py-2 pr-4">Department</th>
                <th className="py-2 pr-4">Registry</th>
                <th className="py-2 pr-4">Tools</th>
                <th className="py-2">Completed</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.profiles ?? []).map((profile) => (
                <tr key={profile.key} className="border-b border-gray-50 align-top">
                  <td className="py-2 pr-4">
                    <p className="font-medium text-gray-900">{profile.name}</p>
                    <p className="text-xs text-gray-500">{profile.description}</p>
                    {profile.reportingOnly && (
                      <span className="mt-1 inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600">reporting only</span>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-xs text-gray-600">{profile.department}</td>
                  <td className="py-2 pr-4 text-xs">
                    <span className={`rounded px-1.5 py-0.5 ${profile.status === 'ACTIVE' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                      {profile.status}
                    </span>
                    <div className="mt-1 flex gap-1">
                      {profile.status !== 'ACTIVE' && (
                        <button
                          type="button"
                          className="rounded border border-gray-300 px-1.5 py-0.5 text-[11px] text-gray-700 hover:bg-gray-50"
                          onClick={() => void setAgentStatus(profile.agentType, 'ACTIVE')}
                        >
                          Activate
                        </button>
                      )}
                      {profile.status === 'ACTIVE' && (
                        <button
                          type="button"
                          className="rounded border border-gray-300 px-1.5 py-0.5 text-[11px] text-gray-700 hover:bg-gray-50"
                          onClick={() => void setAgentStatus(profile.agentType, 'PAUSED')}
                        >
                          Pause
                        </button>
                      )}
                      {profile.status !== 'RETIRED' && (
                        <button
                          type="button"
                          className="rounded border border-red-200 px-1.5 py-0.5 text-[11px] text-red-700 hover:bg-red-50"
                          onClick={() => void setAgentStatus(profile.agentType, 'RETIRED')}
                        >
                          Retire
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="py-2 pr-4">
                    <div className="flex flex-wrap gap-1">
                      {profile.tools.map((tool) => {
                        const enabled = profile.effectiveTools.includes(tool);
                        return (
                          <button
                            key={tool}
                            type="button"
                            title={enabled ? 'Disable this tool for this agent' : 'Enable this tool for this agent'}
                            onClick={() => void toggleTool(profile.agentType, tool, !enabled)}
                            className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                              enabled
                                ? 'border-green-200 bg-green-50 text-green-800 hover:bg-green-100'
                                : 'border-gray-200 bg-gray-50 text-gray-400 line-through hover:bg-gray-100'
                            }`}
                          >
                            {tool}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="py-2 text-xs text-gray-600">{profile.tasksCompleted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Audit trail" subtitle="Redacted before write: no message bodies, tool arguments or customer identifiers.">
        {audit.length === 0 ? (
          <p className="text-sm text-gray-500">No workforce audit records yet.</p>
        ) : (
          <ul className="space-y-2">
            {audit.map((row) => (
              <li key={row.id} className="rounded-lg border border-gray-100 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-gray-900">{row.action.replace(/_/g, ' ')}</span>
                  <span className="text-gray-400">{formatDate(row.at)}</span>
                </div>
                <p className="mt-1 text-gray-600">
                  task #{row.task_id ?? '—'} · {row.actor_role ?? 'system'}
                  {row.metadata?.status ? ` · ${String(row.metadata.status)}` : ''}
                  {row.metadata?.decision ? ` · ${String(row.metadata.decision)}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function AiWorkforcePage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <AiWorkforceAdmin />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
