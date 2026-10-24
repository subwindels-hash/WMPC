'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import { useEscapeToClose } from '@/hooks/useEscapeToClose';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import toast from 'react-hot-toast';

// ============================================================
// Super Admin → Platform Controls → Features & Functions
// Centralized Enable/Disable control for every WMPC capability
// (module → feature → function → sub-function / integration),
// with environments, schedules, dependencies and audit.
// ============================================================

type FeatureStatus = 'ENABLED' | 'DISABLED' | 'SUSPENDED' | 'SCHEDULED' | 'MAINTENANCE' | 'BETA' | 'COMING_SOON';

interface FeatureRow {
  key: string;
  name: string;
  description: string | null;
  module: string;
  parentKey: string | null;
  level: 'MODULE' | 'FEATURE' | 'FUNCTION' | 'SUB_FUNCTION' | 'INTEGRATION';
  isFinancial: boolean;
  dependencies: string[];
  dependents: string[];
  status: FeatureStatus;
  effectiveStatus: FeatureStatus;
  displayStatus: FeatureStatus;
  blockedBy: string | null;
  pendingSchedule: { status: FeatureStatus; at: string } | null;
  scheduledEnableAt: string | null;
  scheduledDisableAt: string | null;
  previousStatus: FeatureStatus | null;
  reason: string | null;
  changedByName: string | null;
  changedAt: string | null;
}

interface AuditRow {
  id: number;
  action: string;
  previous_status: string | null;
  new_status: string;
  admin_name: string | null;
  reason: string | null;
  notes: string | null;
  ip_address: string | null;
  ticket_ref: string | null;
  effective_at: string;
  feature?: { key: string; name: string; module: string };
}

type Environment = 'development' | 'staging' | 'production';

const STATUS_META: Record<FeatureStatus, { icon: string; cls: string }> = {
  ENABLED: { icon: '🟢', cls: 'bg-green-100 text-green-800' },
  DISABLED: { icon: '🔴', cls: 'bg-red-100 text-red-800' },
  SCHEDULED: { icon: '🟡', cls: 'bg-yellow-100 text-yellow-800' },
  SUSPENDED: { icon: '🟠', cls: 'bg-orange-100 text-orange-800' },
  MAINTENANCE: { icon: '⚫', cls: 'bg-gray-200 text-gray-800' },
  BETA: { icon: '🔵', cls: 'bg-blue-100 text-blue-800' },
  COMING_SOON: { icon: '🟣', cls: 'bg-slate-100 text-slate-700' },
};

const ENVIRONMENTS: Environment[] = ['development', 'staging', 'production'];

function Badge({ status }: { status: FeatureStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.ENABLED;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${meta.cls}`}>
      <span>{meta.icon}</span>
      <span>{status.replace('_', ' ')}</span>
    </span>
  );
}

function Manager() {
  const realtimeRevision = useRealtimeRevision('settings.', 'featureFlag.');
  const [env, setEnv] = useState<Environment>('development');
  const [features, setFeatures] = useState<FeatureRow[]>([]);
  const [modules, setModules] = useState<Array<{ key: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [actionTarget, setActionTarget] = useState<{ feature: FeatureRow; action: 'enable' | 'disable' | 'suspend' | 'maintenance' | 'restore' } | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<FeatureRow | null>(null);
  const [auditTarget, setAuditTarget] = useState<FeatureRow | null>(null);
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [ticketRef, setTicketRef] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [enableAt, setEnableAt] = useState('');
  const [disableAt, setDisableAt] = useState('');
  const [busy, setBusy] = useState(false);

  // Each overlay below dismisses on backdrop click, which is pointer-only.
  // Escape is what makes them reachable-and-leavable from the keyboard, and
  // is why the backdrops can be marked role="presentation".
  const closeAction = useCallback(() => { if (!busy) setActionTarget(null); }, [busy]);
  const closeSchedule = useCallback(() => { if (!busy) setScheduleTarget(null); }, [busy]);
  const closeAudit = useCallback(() => setAuditTarget(null), []);
  useEscapeToClose(Boolean(actionTarget), closeAction);
  useEscapeToClose(Boolean(scheduleTarget), closeSchedule);
  useEscapeToClose(Boolean(auditTarget), closeAudit);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/admin/features', { params: { environment: env } });
      const payload = res.data?.data;
      setFeatures(Array.isArray(payload?.features) ? payload.features : []);
      setModules(Array.isArray(payload?.modules) ? payload.modules : []);
    } catch (err: any) {
      // Persistent inline alert: a transient toast alone let an outage look
      // like "no features registered".
      setLoadError(err?.response?.data?.error?.message || 'Failed to load feature controls');
      toast.error(err?.response?.data?.error?.message || 'Failed to load feature controls');
      setFeatures([]);
    } finally {
      setLoading(false);
    }
  }, [env]);

  useEffect(() => {
    load();
  }, [load, realtimeRevision]);

  const filtered = useMemo(() => {
    return features.filter((f) => {
      if (moduleFilter && f.module !== moduleFilter) return false;
      if (statusFilter && f.displayStatus !== statusFilter && f.effectiveStatus !== statusFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        return f.key.toLowerCase().includes(q) || f.name.toLowerCase().includes(q);
      }
      return true;
    });
  }, [features, moduleFilter, statusFilter, search]);

  const byModule = useMemo(() => {
    const groups = new Map<string, FeatureRow[]>();
    for (const f of filtered) {
      const list = groups.get(f.module) ?? [];
      list.push(f);
      groups.set(f.module, list);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  const stats = useMemo(() => {
    const count = (s: FeatureStatus) => features.filter((f) => f.displayStatus === s || (!STATUS_META[f.displayStatus] && f.effectiveStatus === s)).length;
    return {
      total: features.length,
      enabled: features.filter((f) => f.effectiveStatus === 'ENABLED' || f.effectiveStatus === 'BETA').length,
      disabled: count('DISABLED'),
      suspended: count('SUSPENDED'),
      scheduled: features.filter((f) => f.pendingSchedule).length,
    };
  }, [features]);

  function openAction(feature: FeatureRow, action: 'enable' | 'disable' | 'suspend' | 'maintenance' | 'restore') {
    setActionTarget({ feature, action });
    setReason('');
    setNotes('');
    setTicketRef('');
    setConfirmed(false);
  }

  async function submitAction() {
    if (!actionTarget) return;
    const { feature, action } = actionTarget;
    if (feature.isFinancial && action !== 'enable' && action !== 'restore' && reason.trim().length < 3) {
      toast.error('Financial feature changes require a reason (min 3 characters)');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/admin/features/${encodeURIComponent(feature.key)}/${action}`, {
        environment: env,
        reason: reason || undefined,
        notes: notes || undefined,
        ticketRef: ticketRef || undefined,
        confirmation: feature.isFinancial ? confirmed : undefined,
        confirmDependents: confirmed || undefined,
      });
      toast.success(`${feature.name} — ${action} applied (${env})`);
      setActionTarget(null);
      load();
    } catch (err: any) {
      const data = err?.response?.data?.error;
      if (data?.code === 'FEATURE_HAS_DEPENDENTS' || data?.code === 'FINANCIAL_CONFIRMATION_REQUIRED' || data?.code === 'FEATURE_DEPENDENCY_DISABLED') {
        toast.error(data.message);
      } else {
        toast.error(data?.message || `Failed to ${action}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitSchedule() {
    if (!scheduleTarget) return;
    if (!enableAt && !disableAt) {
      toast.error('Set an enable and/or disable date-time');
      return;
    }
    if (scheduleTarget.isFinancial && disableAt && reason.trim().length < 3) {
      toast.error('Scheduling a financial feature OFF requires a reason');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/admin/features/${encodeURIComponent(scheduleTarget.key)}/schedule`, {
        environment: env,
        enableAt: enableAt ? new Date(enableAt).toISOString() : undefined,
        disableAt: disableAt ? new Date(disableAt).toISOString() : undefined,
        reason: reason || undefined,
        notes: notes || undefined,
        confirmation: scheduleTarget.isFinancial ? confirmed : undefined,
        confirmDependents: confirmed || undefined,
      });
      toast.success(`Schedule saved for ${scheduleTarget.name}`);
      setScheduleTarget(null);
      setEnableAt('');
      setDisableAt('');
      setReason('');
      setConfirmed(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to schedule');
    } finally {
      setBusy(false);
    }
  }

  async function openAudit(feature: FeatureRow) {
    setAuditTarget(feature);
    setAuditRows([]);
    try {
      const res = await api.get(`/admin/features/${encodeURIComponent(feature.key)}/audit`, { params: { environment: env } });
      setAuditRows(res.data?.data ?? []);
    } catch {
      toast.error('Failed to load audit history');
    }
  }

  const depthOf = (key: string) => key.split('.').length - 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">🎛️ Platform Controls — Features &amp; Functions</h1>
          <p className="text-sm text-gray-500">Central control for every WMPC module, feature, function, integration and AI capability. Safe-disable: stops new usage only — existing records are never touched.</p>
        </div>
        <div className="flex items-center gap-2">
          {ENVIRONMENTS.map((e) => (
            <button
              key={e}
              onClick={() => setEnv(e)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border ${env === e ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}
            >
              {e === 'production' ? '🔒 ' : ''}{e}
            </button>
          ))}
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Capabilities', value: stats.total, icon: '🧩' },
          { label: 'Usable (On/Beta)', value: stats.enabled, icon: '🟢' },
          { label: 'Disabled', value: stats.disabled, icon: '🔴' },
          { label: 'Suspended', value: stats.suspended, icon: '🟠' },
          { label: 'Scheduled changes', value: stats.scheduled, icon: '🟡' },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <div className="text-2xl">{s.icon}</div>
            <div className="text-2xl font-bold text-gray-900">{s.value}</div>
            <div className="text-xs text-gray-500">{s.label}</div>
          </Card>
        ))}
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-3">
          <div className="flex-1 min-w-[220px]">
            <Input placeholder="Search features (name or key)…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="border border-gray-300 rounded-lg px-3 py-2 text-sm" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
            <option value="">All modules</option>
            {modules.map((m) => (
              <option key={m.key} value={m.key}>{m.name}</option>
            ))}
          </select>
          <select className="border border-gray-300 rounded-lg px-3 py-2 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {(Object.keys(STATUS_META) as FeatureStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_META[s].icon} {s.replace('_', ' ')}</option>
            ))}
          </select>
          <Button variant="secondary" onClick={load}>↻ Refresh</Button>
        </div>
      </Card>

      {loading ? (
        <Card className="p-10 text-center text-gray-500">Loading platform feature controls…</Card>
      ) : (
        byModule.map(([moduleKey, rows]) => {
          const moduleName = modules.find((m) => m.key === moduleKey)?.name ?? moduleKey;
          return (
            <Card key={moduleKey} className="overflow-hidden">
              <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                <h2 className="font-semibold text-gray-900">{moduleName} <span className="text-xs text-gray-400 font-normal">({rows.length})</span></h2>
                <span className="text-xs text-gray-400 font-mono">{moduleKey}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-gray-400 border-b border-gray-100">
                      <th className="px-4 py-2">Feature</th>
                      <th className="px-4 py-2">Level</th>
                      <th className="px-4 py-2">Status</th>
                      <th className="px-4 py-2">Dependencies</th>
                      <th className="px-4 py-2">Last changed</th>
                      <th className="px-4 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((f) => (
                      <tr key={f.key} className="border-b border-gray-50 hover:bg-gray-50/50">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2" style={{ paddingLeft: `${depthOf(f.key) * 16}px` }}>
                            {depthOf(f.key) > 0 && <span className="text-gray-300">└</span>}
                            <div>
                              <div className="font-medium text-gray-900">
                                {f.name}
                                {f.isFinancial && <span title="Financial safeguard tier" className="ml-1.5">💰</span>}
                              </div>
                              <div className="text-xs text-gray-400 font-mono">{f.key}</div>
                              {f.description && <div className="text-xs text-gray-500">{f.description}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-gray-500">{f.level.replace('_', ' ')}</td>
                        <td className="px-4 py-2.5">
                          <Badge status={f.displayStatus} />
                          {f.blockedBy && <div className="text-xs text-orange-600 mt-1" title={`Blocked by ${f.blockedBy}`}>⛔ via {f.blockedBy}</div>}
                          {f.pendingSchedule && (
                            <div className="text-xs text-yellow-700 mt-1">
                              ⏱ {f.pendingSchedule.status === 'DISABLED' ? 'OFF' : 'ON'} at {new Date(f.pendingSchedule.at).toLocaleString()} UTC
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          {f.dependencies.length === 0 ? (
                            <span className="text-xs text-gray-300">—</span>
                          ) : (
                            <span className="text-xs text-gray-500" title={`Depends on:\n${f.dependencies.join('\n')}${f.dependents.length ? `\n\nRequired by:\n${f.dependents.join('\n')}` : ''}`}>
                              🔗 {f.dependencies.length} {f.dependents.length > 0 && <span className="text-amber-600">· ⚠ {f.dependents.length} dependents</span>}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-gray-500">
                          {f.changedAt ? (
                            <>
                              <div>{new Date(f.changedAt).toLocaleDateString()}</div>
                              <div className="text-gray-400">{f.changedByName ?? '—'}</div>
                            </>
                          ) : (
                            <span className="text-gray-300">never</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex justify-end gap-1.5 flex-wrap">
                            {f.effectiveStatus !== 'ENABLED' ? (
                              <button className="px-2 py-1 text-xs rounded bg-green-50 text-green-700 hover:bg-green-100" onClick={() => openAction(f, 'enable')}>Enable</button>
                            ) : (
                              <button className="px-2 py-1 text-xs rounded bg-red-50 text-red-700 hover:bg-red-100" onClick={() => openAction(f, 'disable')}>Disable</button>
                            )}
                            <button className="px-2 py-1 text-xs rounded bg-orange-50 text-orange-700 hover:bg-orange-100" onClick={() => openAction(f, 'suspend')}>Suspend</button>
                            <button className="px-2 py-1 text-xs rounded bg-yellow-50 text-yellow-700 hover:bg-yellow-100" onClick={() => { setScheduleTarget(f); setReason(''); setConfirmed(false); setEnableAt(''); setDisableAt(''); }}>Schedule</button>
                            {f.previousStatus && <button className="px-2 py-1 text-xs rounded bg-blue-50 text-blue-700 hover:bg-blue-100" onClick={() => openAction(f, 'restore')}>Restore</button>}
                            <button className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-700 hover:bg-gray-200" onClick={() => openAudit(f)}>Audit</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          );
        })
      )}

      {/* ---- Action confirmation modal ---- */}
      {actionTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) setActionTarget(null); }}>
          <div className="max-w-lg w-full" role="dialog" aria-modal="true" aria-label={`${actionTarget.action} ${actionTarget.feature.name}`}>
          <Card className="p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 capitalize">
              {actionTarget.action} — {actionTarget.feature.name}
            </h3>
            <p className="font-mono text-xs text-gray-400">{actionTarget.feature.key} · {env}</p>

            {(actionTarget.action === 'disable' || actionTarget.action === 'suspend' || actionTarget.action === 'maintenance') && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800 space-y-2">
                <p><strong>Safe-disable:</strong> stops new usage only. Existing data, records and in-progress lifecycles are never deleted, cancelled or modified.</p>
                {actionTarget.feature.dependents.length > 0 && (
                  <p><strong>⚠ Active dependents:</strong> {actionTarget.feature.dependents.slice(0, 6).join(', ')}{actionTarget.feature.dependents.length > 6 ? ` +${actionTarget.feature.dependents.length - 6} more` : ''}</p>
                )}
              </div>
            )}
            {actionTarget.feature.isFinancial && actionTarget.action !== 'enable' && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-800">
                💰 <strong>Financial safeguard:</strong> this is a financial control. The change is audited and requires a reason + explicit confirmation. Ledger history, payments, wallets, escrow and settlements are never rewritten.
              </div>
            )}

            <div className="space-y-3">
              <Input placeholder={actionTarget.feature.isFinancial && actionTarget.action !== 'enable' ? 'Reason (required for financial controls)' : 'Reason (optional)'} value={reason} onChange={(e) => setReason(e.target.value)} />
              <Input placeholder="Internal notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
              <Input placeholder="Ticket / change-request ref (optional)" value={ticketRef} onChange={(e) => setTicketRef(e.target.value)} />
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                <span>
                  {actionTarget.feature.isFinancial && actionTarget.action !== 'enable'
                    ? 'I confirm this financial control change and understand it is audited.'
                    : 'I confirm this change, including its effect on dependent features.'}
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setActionTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={submitAction} disabled={busy || ((actionTarget.feature.isFinancial || actionTarget.feature.dependents.length > 0) && actionTarget.action !== 'enable' && !confirmed)}>
                {busy ? 'Applying…' : `Confirm ${actionTarget.action}`}
              </Button>
            </div>
          </Card>
          </div>
        </div>
      )}

      {/* ---- Schedule modal ---- */}
      {scheduleTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) setScheduleTarget(null); }}>
          <div className="max-w-lg w-full" role="dialog" aria-modal="true" aria-label={`Schedule ${scheduleTarget.name}`}>
          <Card className="p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Schedule — {scheduleTarget.name}</h3>
            <p className="font-mono text-xs text-gray-400">{scheduleTarget.key} · {env} · times are stored server-side as UTC</p>
            {scheduleTarget.pendingSchedule && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800">
                🟡 Currently scheduled: <strong>{scheduleTarget.pendingSchedule.status}</strong> at {new Date(scheduleTarget.pendingSchedule.at).toLocaleString()} — saving replaces it.
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm text-gray-700 space-y-1">
                <span>Enable at</span>
                <input type="datetime-local" className="border border-gray-300 rounded-lg px-3 py-2 w-full" value={enableAt} onChange={(e) => setEnableAt(e.target.value)} />
              </label>
              <label className="text-sm text-gray-700 space-y-1">
                <span>Disable at</span>
                <input type="datetime-local" className="border border-gray-300 rounded-lg px-3 py-2 w-full" value={disableAt} onChange={(e) => setDisableAt(e.target.value)} />
              </label>
            </div>
            <Input placeholder={scheduleTarget.isFinancial && disableAt ? 'Reason (required when scheduling a financial feature off)' : 'Reason (optional)'} value={reason} onChange={(e) => setReason(e.target.value)} />
            {(scheduleTarget.isFinancial || scheduleTarget.dependents.length > 0) && (
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                <span>I confirm this scheduled change{scheduleTarget.dependents.length > 0 ? ` (${scheduleTarget.dependents.length} dependents affected)` : ''}.</span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setScheduleTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={submitSchedule} disabled={busy}>{busy ? 'Saving…' : 'Save schedule'}</Button>
            </div>
          </Card>
          </div>
        </div>
      )}

      {/* ---- Audit drawer ---- */}
      {auditTarget && (
        <div className="fixed inset-0 bg-black/40 z-50" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setAuditTarget(null); }}>
          <div className="absolute right-0 top-0 h-full w-full max-w-xl bg-white shadow-xl overflow-y-auto" role="dialog" aria-modal="true" aria-label={`Audit ${auditTarget.name}`}>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Audit — {auditTarget.name}</h3>
                <button onClick={() => setAuditTarget(null)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
              </div>
              <p className="font-mono text-xs text-gray-400">{auditTarget.key} · {env} · immutable, append-only</p>
              {auditRows.length === 0 ? (
                <p className="text-sm text-gray-400 py-10 text-center">No changes recorded for this feature yet.</p>
              ) : (
                <div className="space-y-3">
                  {auditRows.map((a) => (
                    <div key={a.id} className="border border-gray-200 rounded-lg p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-gray-900">{a.action}</span>
                        <span className="text-xs text-gray-400">{new Date(a.effective_at).toLocaleString()}</span>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {a.previous_status ?? '—'} → <strong>{a.new_status}</strong> · by {a.admin_name ?? 'unknown'}
                        {a.ip_address ? ` · ${a.ip_address}` : ''}
                      </div>
                      {a.reason && <div className="text-xs text-gray-600 mt-1">📋 {a.reason}</div>}
                      {a.notes && <div className="text-xs text-gray-400 mt-0.5">{a.notes}</div>}
                      {a.ticket_ref && <div className="text-xs text-blue-500 mt-0.5">🎫 {a.ticket_ref}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PlatformFeaturesPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Manager />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
