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
// AI Operations Command Center — admin orchestration console
//
// Every control on this page corresponds to a real backend operation:
//   GET  /ai-workforce/overview          POST /ai-workforce/tasks
//   GET  /ai-workforce/tasks             POST /ai-workforce/tasks/:id/{approve,reject,run,cancel,handoff}
//   GET  /ai-workforce/audit             POST /ai-workforce/sessions/:key/resume
//   GET  /ai-workforce/runtime           GET/POST /ai-workforce/halt        (emergency stop)
//   GET  /ai-workforce/autonomy          POST /ai-workforce/sweep           (self-monitoring)
//   GET/POST /ai-workforce/goals         POST /ai-workforce/goals/:id/{approve,reject,run,cancel}
//   GET  /ai-workforce/goals/:id
//   GET  /ai-workforce/messages          GET /ai-workforce/findings
//   POST /ai-workforce/findings/:id/resolve
//   GET  /ai-workforce/insights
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
  goal_id?: number | null;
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

interface HaltState {
  halted: boolean;
  source: 'SETTING' | 'ENV' | 'NONE';
  reason: string | null;
}

interface GoalStepRow {
  key: string;
  profileKey: string;
  tool: string;
  description: string;
  taskMessage?: string;
  dependsOn: string[];
  taskId?: number;
  outcome?: string;
  note?: string;
}

interface GoalRow {
  id: number;
  title: string;
  objective: string;
  status: string;
  priority: string;
  source: string;
  playbook_key: string | null;
  plan_approval_status: string;
  steps_total: number;
  steps_completed: number;
  steps_failed: number;
  steps_awaiting: number;
  correlation_id: string | null;
  error_code: string | null;
  error_message: string | null;
  requested_by: number;
  created_at: string;
}

interface GoalDetail extends GoalRow {
  decomposition: GoalStepRow[];
  report: { summary: string; counts: { total: number; completed: number; failed: number; awaiting: number } } | null;
}

interface MessageRow {
  id: number;
  goal_id: number | null;
  task_id: number | null;
  from_agent_type: string;
  to_agent_type: string | null;
  kind: string;
  subject: string;
  body: string;
  created_at: string;
}

interface FindingRow {
  id: number;
  monitor_key: string;
  domain: string;
  severity: string;
  title: string;
  detail: string;
  recommendation: string | null;
  status: string;
  dedupe_key: string;
  goal_id: number | null;
  detected_at: string;
}

interface InsightRow {
  agentKey: string;
  tasks: number;
  completed: number;
  failed: number;
  successRate: number;
  topFailureCodes: Array<{ code: string; count: number }>;
  recommendations: string[];
}

interface PlaybookInsightRow {
  playbookKey: string;
  goals: number;
  completed: number;
  failed: number;
  executing: number;
  awaitingApproval: number;
  successRate: number;
  avgStepCompletion: number | null;
  topErrorCodes: Array<{ code: string; count: number }>;
  recommendations: string[];
}

interface AutonomyOverview {
  halt: HaltState;
  monitors: Array<{ key: string; name: string; domain: string; description: string; autoGoal: boolean }>;
  playbooks: Array<{ key: string; name: string; description: string }>;
  goalCounts: Record<string, number>;
  totalGoals: number;
  openFindings: number;
  recentFindings: FindingRow[];
  recentMessages: MessageRow[];
  insights: InsightRow[];
  playbookInsights: PlaybookInsightRow[];
}

interface SweepResult {
  metrics: Record<string, number>;
  findings: Array<{ monitorKey: string; severity: string; title: string; dedupeKey: string; goalId: number | null; created: boolean }>;
  goalsAutoCreated: number;
  memoriesPurged: number;
  goalsPurged: number;
  messagesPurged: number;
  findingsPurged: number;
}

const STATUS_STYLES: Record<string, string> = {
  COMPLETED: 'bg-green-50 text-green-700 border-green-200',
  FAILED: 'bg-red-50 text-red-700 border-red-200',
  RUNNING: 'bg-blue-50 text-blue-700 border-blue-200',
  EXECUTING: 'bg-blue-50 text-blue-700 border-blue-200',
  PENDING: 'bg-gray-50 text-gray-700 border-gray-200',
  DRAFT: 'bg-gray-50 text-gray-700 border-gray-200',
  AWAITING_APPROVAL: 'bg-amber-50 text-amber-800 border-amber-200',
  MONITORING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  CANCELLED: 'bg-gray-100 text-gray-500 border-gray-200',
};

const SEVERITY_STYLES: Record<string, string> = {
  INFO: 'bg-gray-50 text-gray-600 border-gray-200',
  LOW: 'bg-gray-50 text-gray-700 border-gray-200',
  MEDIUM: 'bg-amber-50 text-amber-800 border-amber-200',
  HIGH: 'bg-orange-50 text-orange-800 border-orange-200',
  CRITICAL: 'bg-red-50 text-red-700 border-red-200',
};

function Pill({ status, styles }: { status: string; styles: Record<string, string> }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${styles[status] ?? 'bg-gray-50 text-gray-600 border-gray-200'}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'goals', label: 'Goals' },
  { id: 'collaboration', label: 'Collaboration' },
  { id: 'findings', label: 'Findings' },
  { id: 'learning', label: 'Learning' },
  { id: 'controls', label: 'Controls' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function AiWorkforceAdmin() {
  const [tab, setTab] = useState<TabId>('overview');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [runtime, setRuntime] = useState<RuntimeStatus | null>(null);
  const [autonomy, setAutonomy] = useState<AutonomyOverview | null>(null);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [goalDetail, setGoalDetail] = useState<GoalDetail | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [findings, setFindings] = useState<FindingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyTask, setBusyTask] = useState<number | null>(null);
  const [busyGoal, setBusyGoal] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [agentKey, setAgentKey] = useState('commerce-assistant');
  const [message, setMessage] = useState('');
  const [objective, setObjective] = useState('');
  const [playbookKey, setPlaybookKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sweeping, setSweeping] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    const [overviewRes, tasksRes, auditRes, runtimeRes, autonomyRes, goalsRes, messagesRes, findingsRes] = await Promise.all([
      api.get('/ai-workforce/overview').catch(() => null),
      api.get(`/ai-workforce/tasks?limit=25${statusFilter ? `&status=${statusFilter}` : ''}`).catch(() => null),
      api.get('/ai-workforce/audit?limit=20').catch(() => null),
      api.get('/ai-workforce/runtime').catch(() => null),
      api.get('/ai-workforce/autonomy').catch(() => null),
      api.get('/ai-workforce/goals?limit=25').catch(() => null),
      api.get('/ai-workforce/messages?limit=50').catch(() => null),
      api.get('/ai-workforce/findings?limit=50').catch(() => null),
    ]);
    if (!overviewRes) {
      setLoadError('The workforce API did not respond. No local fallback state is shown.');
    }
    if (overviewRes?.data?.data) setOverview(overviewRes.data.data);
    if (tasksRes?.data?.data) setTasks(tasksRes.data.data);
    if (auditRes?.data?.data) setAudit(auditRes.data.data);
    if (runtimeRes?.data?.data) setRuntime(runtimeRes.data.data);
    if (autonomyRes?.data?.data) setAutonomy(autonomyRes.data.data);
    if (goalsRes?.data?.data) setGoals(goalsRes.data.data);
    if (messagesRes?.data?.data) setMessages(messagesRes.data.data);
    if (findingsRes?.data?.data) setFindings(findingsRes.data.data);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => { void load(); }, [load]);

  async function openGoal(goalId: number) {
    try {
      const res = await api.get(`/ai-workforce/goals/${goalId}`);
      setGoalDetail(res?.data?.data ?? null);
    } catch {
      toast.error('Could not load the goal');
    }
  }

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

  async function goalAction(goalId: number, action: string, body?: Record<string, unknown>) {
    setBusyGoal(goalId);
    try {
      const res = await api.post(`/ai-workforce/goals/${goalId}/${action}`, body ?? {});
      const data = res?.data?.data;
      toast.success(`${action} accepted${data?.goal?.status ? ` — ${data.goal.status}` : ''}${data?.queued ? ' (queued)' : ''}`);
      setGoalDetail(null);
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || `${action} failed`);
    } finally {
      setBusyGoal(null);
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

  async function createGoal() {
    if (!objective.trim()) { toast.error('Describe the business objective first'); return; }
    setSubmitting(true);
    try {
      const res = await api.post('/ai-workforce/goals', {
        objective,
        ...(playbookKey ? { playbookKey } : {}),
        idempotencyKey: `ui-goal-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      });
      const goal = res?.data?.data?.goal;
      toast.success(goal ? `Goal #${goal.id} ${goal.status === 'AWAITING_APPROVAL' ? 'awaiting plan approval' : 'ready to run'}` : 'Goal created');
      setObjective('');
      setPlaybookKey('');
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || 'Could not create the goal');
    } finally {
      setSubmitting(false);
    }
  }

  async function resolveFinding(findingId: number, action: string) {
    try {
      await api.post(`/ai-workforce/findings/${findingId}/resolve`, { action });
      toast.success(`Finding ${action.toLowerCase()}`);
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || 'Could not resolve the finding');
    }
  }

  async function runSweep() {
    setSweeping(true);
    try {
      const res = await api.post('/ai-workforce/sweep', {});
      const data = res?.data?.data as SweepResult | undefined;
      toast.success(data
        ? `Sweep complete: ${data.findings.length} finding(s), ${data.goalsAutoCreated} goal(s) auto-raised, retention purged ${data.goalsPurged} goal(s) / ${data.messagesPurged} message(s) / ${data.findingsPurged} finding(s)`
        : 'Sweep complete');
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || 'Sweep failed');
    } finally {
      setSweeping(false);
    }
  }

  async function setHalted(halted: boolean) {
    const reason = halted ? window.prompt('Reason for the emergency halt (recorded in the audit log):') ?? undefined : undefined;
    if (halted && !reason) { toast.error('A reason is required for an emergency halt'); return; }
    try {
      await api.post('/ai-workforce/halt', { halted, ...(reason ? { reason } : {}) });
      toast.success(halted ? 'EMERGENCY HALT ENGAGED — all AI work is stopped' : 'Halt lifted — AI work can resume');
      await load();
    } catch (error: unknown) {
      const messageText = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(messageText || 'Could not change the halt state');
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
  const goalCounts = useMemo(() => autonomy?.goalCounts ?? {}, [autonomy]);
  const halt = autonomy?.halt;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AI Operations Command Center</h1>
          <p className="text-sm text-gray-500">
            One governed multi-agent ecosystem over the existing marketplace services: autonomous goals, agent
            collaboration, self-monitoring and emergency controls. Every action is persisted, authorised, audited
            and — when it changes something — approved by a person.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {halt?.halted && (
            <span className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold uppercase tracking-wide text-red-700">
              Emergency halt active ({halt.source})
            </span>
          )}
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
      </div>

      {loadError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</div>
      )}

      <div className="flex flex-wrap gap-1 rounded-lg border border-gray-200 bg-white p-1">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => setTab(entry.id)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === entry.id ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            {entry.label}
            {entry.id === 'findings' && (autonomy?.openFindings ?? 0) > 0 && (
              <span className="ml-1.5 rounded-full bg-red-100 px-1.5 text-xs text-red-700">{autonomy?.openFindings}</span>
            )}
            {entry.id === 'goals' && (goalCounts.AWAITING_APPROVAL ?? 0) > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-xs text-amber-800">{goalCounts.AWAITING_APPROVAL}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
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

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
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
            <Card>
              <p className="text-xs uppercase tracking-wide text-gray-500">Open findings</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{autonomy?.openFindings ?? 0}</p>
              <p className="mt-1 text-xs text-gray-500">Raised by the autonomous monitors. See the Findings tab.</p>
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
                          {task.goal_id && (
                            <button type="button" className="ml-2 text-xs font-normal text-indigo-600 underline" onClick={() => { setTab('goals'); void openGoal(task.goal_id!); }}>
                              goal #{task.goal_id}
                            </button>
                          )}
                        </p>
                        <p className="truncate text-xs text-gray-500">{task.request ?? '—'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Pill status={task.status} styles={STATUS_STYLES} />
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
        </>
      )}

      {tab === 'goals' && (
        <>
          <Card title="Raise a business objective" subtitle="The orchestrator decomposes it into governed, allowlisted steps. Autonomous sources always require a human plan approval before anything runs.">
            <div className="grid gap-3 md:grid-cols-[1fr_260px_auto] md:items-start">
              <textarea
                className="min-h-[44px] rounded-lg border border-gray-300 px-3 py-2 text-sm"
                placeholder="e.g. Sales are declining in electronics — investigate and coordinate a recovery plan"
                value={objective}
                onChange={(event) => setObjective(event.target.value)}
                rows={2}
              />
              <select
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                value={playbookKey}
                onChange={(event) => setPlaybookKey(event.target.value)}
                aria-label="Collaboration playbook"
              >
                <option value="">Auto-select playbook</option>
                {(autonomy?.playbooks ?? []).map((playbook) => (
                  <option key={playbook.key} value={playbook.key}>{playbook.name}</option>
                ))}
              </select>
              <Button onClick={createGoal} isLoading={submitting}>Create goal</Button>
            </div>
          </Card>

          <Card title="Goals" subtitle="Objectives are decomposed into tasks that run through the same governed runtime as every other AI action.">
            <div className="mb-3 flex flex-wrap gap-2 text-xs text-gray-500">
              {Object.entries(goalCounts).filter(([, value]) => value > 0).map(([status, value]) => (
                <span key={status} className="rounded-full border border-gray-200 px-2 py-0.5">{status.replace(/_/g, ' ')}: {value}</span>
              ))}
            </div>
            {goals.length === 0 ? (
              <p className="text-sm text-gray-500">No goals yet.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {goals.map((goal) => (
                  <div key={goal.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900">
                          #{goal.id} · {goal.title}
                          {goal.playbook_key && <span className="ml-2 text-xs font-normal text-gray-400">{goal.playbook_key}</span>}
                        </p>
                        <p className="truncate text-xs text-gray-500">{goal.objective}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Pill status={goal.priority} styles={SEVERITY_STYLES} />
                        <Pill status={goal.status} styles={STATUS_STYLES} />
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                      <span>steps: {goal.steps_completed}/{goal.steps_total} done</span>
                      {goal.steps_failed > 0 && <span className="text-red-600">{goal.steps_failed} failed</span>}
                      {goal.steps_awaiting > 0 && <span className="text-amber-600">{goal.steps_awaiting} awaiting approval</span>}
                      <span>source: {goal.source.toLowerCase()}</span>
                      <span>plan: {goal.plan_approval_status.toLowerCase()}</span>
                      <span>{formatDate(goal.created_at)}</span>
                    </div>
                    {goal.error_message && (
                      <p className="mt-1 rounded bg-red-50 px-2 py-1 text-xs text-red-700">{goal.error_code}: {goal.error_message}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={() => void openGoal(goal.id)}>Inspect</Button>
                      {goal.status === 'AWAITING_APPROVAL' && (
                        <>
                          <Button size="sm" isLoading={busyGoal === goal.id} onClick={() => goalAction(goal.id, 'approve')}>Approve plan</Button>
                          <Button size="sm" variant="danger" isLoading={busyGoal === goal.id} onClick={() => goalAction(goal.id, 'reject')}>Reject plan</Button>
                        </>
                      )}
                      {(goal.status === 'DRAFT' || goal.status === 'EXECUTING') && goal.plan_approval_status !== 'PENDING' && (
                        <Button size="sm" isLoading={busyGoal === goal.id} onClick={() => goalAction(goal.id, 'run')}>
                          {goal.status === 'EXECUTING' ? 'Resume' : 'Run goal'}
                        </Button>
                      )}
                      {goal.status !== 'COMPLETED' && goal.status !== 'CANCELLED' && goal.status !== 'FAILED' && (
                        <Button size="sm" variant="secondary" isLoading={busyGoal === goal.id} onClick={() => goalAction(goal.id, 'cancel')}>Cancel</Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {goalDetail && (
            <Card title={`Goal #${goalDetail.id} — plan`} subtitle={goalDetail.title}>
              <div className="space-y-2">
                {(goalDetail.decomposition ?? []).map((step, index) => (
                  <div key={step.key} className="rounded-lg border border-gray-100 px-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-gray-900">{index + 1}. {step.description}</span>
                      <span className="rounded border border-gray-200 px-1.5 py-0.5 font-mono text-[11px] text-gray-600">
                        {step.profileKey} · {step.tool}
                      </span>
                    </div>
                    <p className="mt-1 text-gray-500">
                      {step.outcome ?? 'NOT_STARTED'}
                      {step.taskId ? ` · task #${step.taskId}` : ''}
                      {step.note ? ` — ${step.note}` : ''}
                      {step.dependsOn.length ? ` · after: ${step.dependsOn.join(', ')}` : ''}
                    </p>
                  </div>
                ))}
                {goalDetail.report?.summary && (
                  <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">{goalDetail.report.summary}</p>
                )}
              </div>
            </Card>
          )}
        </>
      )}

      {tab === 'collaboration' && (
        <Card
          title="Agent-to-agent communication"
          subtitle="Durable collaboration ledger. Payloads are redacted with the same allowlist as audit records — no customer text, no tool arguments."
        >
          {messages.length === 0 ? (
            <p className="text-sm text-gray-500">No agent messages yet. Run a goal or a sweep to see collaboration.</p>
          ) : (
            <ul className="space-y-2">
              {messages.map((entry) => (
                <li key={entry.id} className="rounded-lg border border-gray-100 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-gray-900">
                      <span className={`mr-2 rounded px-1.5 py-0.5 text-[11px] ${entry.kind === 'REPORT' ? 'bg-indigo-50 text-indigo-700' : entry.kind === 'HANDOFF' ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                        {entry.kind}
                      </span>
                      {entry.subject}
                    </span>
                    <span className="text-gray-400">{formatDate(entry.created_at)}</span>
                  </div>
                  <p className="mt-1 text-gray-600">{entry.body}</p>
                  <p className="mt-1 text-gray-400">
                    {entry.from_agent_type} → {entry.to_agent_type ?? 'coordinator'}
                    {entry.goal_id ? ` · goal #${entry.goal_id}` : ''}
                    {entry.task_id ? ` · task #${entry.task_id}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'findings' && (
        <>
          <Card
            title="Autonomous monitors"
            subtitle="The ecosystem watches the marketplace AND itself. A sweep evaluates every monitor and raises deduplicated findings; triggered playbooks still require a human plan approval."
          >
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Button onClick={runSweep} isLoading={sweeping}>Run sweep now</Button>
              <span className="text-xs text-gray-500">
                Sweeps are read-only over marketplace data; writes are confined to findings, goals and agent memory.
              </span>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              {(autonomy?.monitors ?? []).map((monitor) => (
                <div key={monitor.key} className="rounded-lg border border-gray-100 px-3 py-2 text-xs">
                  <p className="font-medium text-gray-900">{monitor.name}</p>
                  <p className="mt-0.5 text-gray-500">{monitor.description}</p>
                  <p className="mt-1 text-gray-400">domain: {monitor.domain}{monitor.autoGoal ? ' · can auto-raise a playbook goal' : ''}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Findings" subtitle="One open finding per monitor subject — sweeps refresh instead of flooding.">
            {findings.length === 0 ? (
              <p className="text-sm text-gray-500">No findings recorded yet.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {findings.map((finding) => (
                  <div key={finding.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-gray-900">{finding.title}</p>
                      <div className="flex items-center gap-2">
                        <Pill status={finding.severity} styles={SEVERITY_STYLES} />
                        <Pill status={finding.status} styles={STATUS_STYLES} />
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-gray-600">{finding.detail}</p>
                    {finding.recommendation && <p className="mt-1 text-xs text-gray-500">Recommendation: {finding.recommendation}</p>}
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
                      <span>{finding.monitor_key}</span>
                      <span>{finding.domain}</span>
                      {finding.goal_id && <button type="button" className="text-indigo-600 underline" onClick={() => { setTab('goals'); void openGoal(finding.goal_id!); }}>goal #{finding.goal_id}</button>}
                      <span>{formatDate(finding.detected_at)}</span>
                    </div>
                    {finding.status === 'OPEN' && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => void resolveFinding(finding.id, 'ACKNOWLEDGE')}>Acknowledge</Button>
                        <Button size="sm" variant="secondary" onClick={() => void resolveFinding(finding.id, 'ACT')}>Mark acted</Button>
                        <Button size="sm" onClick={() => void resolveFinding(finding.id, 'ESCALATE')}>Escalate to humans</Button>
                        <Button size="sm" variant="danger" onClick={() => void resolveFinding(finding.id, 'DISMISS')}>Dismiss</Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'learning' && (
        <>
          <Card
            title="Learning & improvement insights"
            subtitle="Deterministic per-agent analysis of the retained task window. Recommendations are advisory — an administrator applies them through the agent roster controls."
          >
            {(autonomy?.insights ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">No task history yet — insights appear as agents complete work.</p>
            ) : (
              <div className="space-y-3">
                {(autonomy?.insights ?? []).map((insight) => (
                  <div key={insight.agentKey} className="rounded-lg border border-gray-100 px-3 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-gray-900">{insight.agentKey}</p>
                      <span className={`rounded px-2 py-0.5 ${insight.successRate >= 70 ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-800'}`}>
                        {insight.successRate}% success
                      </span>
                    </div>
                    <p className="mt-1 text-gray-500">
                      {insight.completed} completed · {insight.failed} failed of {insight.tasks} retained tasks
                      {insight.topFailureCodes.length ? ` · top failures: ${insight.topFailureCodes.map((code) => `${code.code}×${code.count}`).join(', ')}` : ''}
                    </p>
                    {insight.recommendations.length > 0 && (
                      <ul className="mt-2 list-inside list-disc text-gray-600">
                        {insight.recommendations.map((recommendation) => (
                          <li key={recommendation}>{recommendation}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title="Playbook effectiveness"
            subtitle="Per-playbook outcomes across the retained goal ledger — which collaboration flows finish, which stall in approval, and which keep failing a step."
          >
            {(autonomy?.playbookInsights ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">No goals recorded yet — playbook insights appear after goals run.</p>
            ) : (
              <div className="space-y-3">
                {(autonomy?.playbookInsights ?? []).map((insight) => (
                  <div key={insight.playbookKey} className="rounded-lg border border-gray-100 px-3 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-gray-900">{insight.playbookKey}</p>
                      <span className={`rounded px-2 py-0.5 ${insight.successRate >= 80 ? 'bg-green-50 text-green-700' : insight.successRate >= 50 ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-700'}`}>
                        {insight.successRate}% goals finished
                      </span>
                    </div>
                    <p className="mt-1 text-gray-500">
                      {insight.completed} completed · {insight.failed} failed · {insight.executing} executing · {insight.awaitingApproval} awaiting approval
                      {insight.avgStepCompletion != null ? ` · ${insight.avgStepCompletion}% of steps completed across finished goals` : ''}
                      {insight.topErrorCodes.length ? ` · top errors: ${insight.topErrorCodes.map((code) => `${code.code}×${code.count}`).join(', ')}` : ''}
                    </p>
                    {insight.recommendations.length > 0 && (
                      <ul className="mt-2 list-inside list-disc text-gray-600">
                        {insight.recommendations.map((recommendation) => (
                          <li key={recommendation}>{recommendation}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'controls' && (
        <>
          <Card
            title="Emergency shutdown"
            subtitle="One switch that stops task submission, queued execution, goal runs and autonomous sweeps. Engaging it requires a reason and is written to the audit log."
          >
            <div className="flex flex-wrap items-center gap-3">
              {halt?.halted ? (
                <>
                  <span className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                    Halted ({halt.source}){halt.reason ? `: ${halt.reason}` : ''}
                  </span>
                  <Button onClick={() => void setHalted(false)}>Lift halt</Button>
                </>
              ) : (
                <>
                  <span className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-semibold text-green-700">
                    Workforce running normally
                  </span>
                  <Button variant="danger" onClick={() => void setHalted(true)}>Engage emergency halt</Button>
                </>
              )}
            </div>
            <p className="mt-3 text-xs text-gray-500">
              The environment override AI_WORKFORCE_EMERGENCY_HALT=true can force a halt even when this setting is
              unreachable; the env override can only ADD a halt, never remove one.
            </p>
          </Card>

          <Card title="Collaboration playbooks" subtitle="Deterministic multi-agent flows. Every step is a read tool owned by the assigned governed profile.">
            <div className="grid gap-2 md:grid-cols-2">
              {(autonomy?.playbooks ?? []).map((playbook) => (
                <div key={playbook.key} className="rounded-lg border border-gray-100 px-3 py-2 text-xs">
                  <p className="font-medium text-gray-900">{playbook.name}</p>
                  <p className="mt-0.5 text-gray-500">{playbook.description}</p>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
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
