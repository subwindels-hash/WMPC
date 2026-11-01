'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Alert from '@/components/ui/Alert';
import Loading from '@/components/ui/Loading';
import {
  getTripGicOverview, getTripGicLogs, getTripGicMonitoring, setTripGicService,
  saveTripGicCredentials, selectTripGicEnvironment, testTripGicConnection, retryTripGicConnection,
  tripgicError, type TripGicOverview, type TripGicEnvironment, type TripGicLog, type TripGicMonitoring,
} from '@/lib/tripgic';

const CREDENTIAL_LABELS: Record<string, string> = {
  baseUrl: 'Supplier-issued base URL', partnerId: 'Partner ID', apikey: 'API key', secretecode: 'Secret code',
};

export default function TripGicManagement() {
  const [overview, setOverview] = useState<TripGicOverview | null>(null);
  const [logs, setLogs] = useState<TripGicLog[]>([]);
  const [monitoring, setMonitoring] = useState<TripGicMonitoring | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'services' | 'logs' | 'bookings'>('services');
  const [credentialEnvironment, setCredentialEnvironment] = useState<TripGicEnvironment>('sandbox');
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [productionAcknowledged, setProductionAcknowledged] = useState(false);
  const [logService, setLogService] = useState('');
  const [logStatus, setLogStatus] = useState('');
  const [expandedLog, setExpandedLog] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [next, nextLogs, nextMonitoring] = await Promise.all([getTripGicOverview(), getTripGicLogs(), getTripGicMonitoring()]);
    setOverview(next); setLogs(nextLogs); setMonitoring(nextMonitoring);
    setCredentialEnvironment((current) => current || next.activeEnvironment);
  }, []);
  useEffect(() => {
    load().catch((e) => setError(tripgicError(e))).finally(() => setLoading(false));
  }, [load]);

  async function run(key: string, action: () => Promise<unknown>, message: string) {
    setBusy(key); setError(''); setNotice('');
    try { await action(); await load(); setNotice(message); }
    catch (e) { setError(tripgicError(e)); }
    finally { setBusy(''); }
  }
  async function filterLogs(service: string, status: string) {
    setLogService(service); setLogStatus(status);
    try { setLogs(await getTripGicLogs(service, status)); } catch (e) { setError(tripgicError(e)); }
  }

  if (loading) return <Loading text="Loading TripGic controls…" />;
  if (!overview) return <Alert variant="error">{error || 'TripGic configuration is unavailable'}</Alert>;
  const selectedCredentials = overview.environments.find((e) => e.environment === credentialEnvironment);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">TripGic API</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-500">Super Admin control plane for the 12 advertised travel services. Flight Aggregation is primary; every optional service starts disabled.</p>
      </div>
      {error && <Alert variant="error" onClose={() => setError('')}>{error}</Alert>}
      {notice && <Alert variant="success" onClose={() => setNotice('')}>{notice}</Alert>}
      <Alert variant="warning">
        <strong>Booking certification is pending.</strong> The public supplier reference does not contain complete transaction schemas.
        Connection checks use the real flight search endpoint, but no service is certified to accept bookings yet.
        Missing documentation and credentials fail closed—there is no demo inventory or simulated checkout.
      </Alert>

      <Card title="Connection & environments" subtitle="Sandbox and production credentials are encrypted separately. Switching environments never copies credentials and never enables a service.">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Badge variant="info">Active: {overview.activeEnvironment === 'live' ? 'Production' : 'Sandbox'}</Badge>
          <Badge variant={overview.connection.status === 'OK' ? 'success' : 'warning'}>Connection: {overview.connection.status ?? 'Not tested'}</Badge>
          <Badge variant="warning">Bookings: not certified</Badge>
          {overview.connection.checkedAt && <span className="text-gray-500">Checked {new Date(overview.connection.checkedAt).toLocaleString()}</span>}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <form className="space-y-3 rounded-lg border border-gray-200 p-4" onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(Object.entries(credentials).filter(([, value]) => value.trim()));
            void run('credentials', () => saveTripGicCredentials(credentialEnvironment, values), 'Credentials encrypted. Test this environment before relying on it.')
              .then(() => setCredentials({}));
          }}>
            <h3 className="font-semibold text-gray-900">Write-only credentials</h3>
            <label className="block text-sm font-medium text-gray-700">Credential environment
              <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={credentialEnvironment} onChange={(e) => { setCredentialEnvironment(e.target.value as TripGicEnvironment); setCredentials({}); }}>
                <option value="sandbox">Sandbox</option><option value="live">Production</option>
              </select>
            </label>
            {selectedCredentials?.fields.map((field) => (
              <label key={field.name} className="block text-sm font-medium text-gray-700">{CREDENTIAL_LABELS[field.name]}
                <input
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  type={field.secret ? 'password' : 'text'}
                  autoComplete="off" spellCheck={false}
                  value={credentials[field.name] ?? ''}
                  placeholder={field.configured ? 'Configured — leave blank to keep' : 'Not configured'}
                  onChange={(e) => setCredentials((current) => ({ ...current, [field.name]: e.target.value }))}
                />
              </label>
            ))}
            <p className="text-xs text-gray-500">Secrets are never returned to this browser or written to API logs. Blank fields keep stored values. All four fields are required for a new environment.</p>
            <Button type="submit" disabled={Boolean(busy)} isLoading={busy === 'credentials'}>Save {credentialEnvironment === 'live' ? 'production' : 'sandbox'} credentials</Button>
          </form>
          <div className="space-y-3 rounded-lg border border-gray-200 p-4">
            <h3 className="font-semibold text-gray-900">Select active environment</h3>
            {overview.environments.map((environment) => (
              <div key={environment.environment} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{environment.environment === 'live' ? 'Production' : 'Sandbox'}</span>
                <Badge variant={environment.configured ? 'success' : 'warning'}>{environment.configured ? 'Credentials complete' : environment.readable ? 'Incomplete' : 'Not configured / unreadable'}</Badge>
              </div>
            ))}
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input className="mt-1" type="checkbox" checked={productionAcknowledged} onChange={(e) => setProductionAcknowledged(e.target.checked)} />
              I understand production selection uses real supplier credentials. It does not authorize deployment or certify bookings.
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void run('environment', () => selectTripGicEnvironment('sandbox', false), 'Sandbox selected. Run a connection check.')}>Use sandbox</Button>
              <Button variant="secondary" disabled={Boolean(busy) || !productionAcknowledged} onClick={() => void run('environment', () => selectTripGicEnvironment('live', true), 'Production selected. No service was enabled.')}>Use production</Button>
            </div>
            <p className="text-xs text-gray-500">The base URL must be the HTTPS TripGic URL issued for your account. Authentication headers follow the supplier reference; confirm them during onboarding.</p>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap gap-2" aria-label="TripGic administration sections">
        {(['services', 'logs', 'bookings'] as const).map((value) => <Button key={value} variant={tab === value ? 'primary' : 'secondary'} onClick={() => setTab(value)}>{value === 'services' ? 'Services & availability' : value === 'logs' ? 'API logs & retries' : 'Bookings & transactions'}</Button>)}
      </div>

      {tab === 'services' && <div className="grid gap-4 xl:grid-cols-2">
        {overview.services.map((service) => <Card key={service.key} title={service.label} subtitle={service.primary ? 'Primary travel integration' : 'Optional — disabled by default'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 text-sm font-medium text-gray-800">
              <input type="checkbox" role="switch" aria-label={`Enable ${service.label}`} checked={service.enabled} disabled={Boolean(busy)} onChange={(e) => void run(service.key, () => setTripGicService(service.key, e.target.checked), `${service.label} ${e.target.checked ? 'enabled' : 'disabled'}. Availability gates still apply.`)} />
              {service.enabled ? 'Enabled' : 'Disabled'}
            </label>
            <Badge variant={service.available ? 'success' : service.enabled ? 'warning' : 'default'}>{service.available ? 'Available' : service.state.replaceAll('_', ' ')}</Badge>
          </div>
          <p className="mt-3 text-sm text-gray-600">{service.reason}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={Boolean(busy) || !service.enabled || !service.connectionTestSupported} isLoading={busy === `test-${service.key}`} onClick={() => void run(`test-${service.key}`, async () => {
              const result = await testTripGicConnection(service.key);
              setNotice(result.ok ? 'Real search endpoint connected. Booking certification is still pending.' : 'Connection failed. Review the redacted API log.');
            }, 'Connection check recorded.')}>Test connection</Button>
            <details className="w-full text-sm">
              <summary className="cursor-pointer text-teal-700">Contract status & documented endpoints</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-gray-600">{service.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
              {service.documentedPaths.length ? <ul className="mt-2 space-y-1 font-mono text-xs text-gray-500">{service.documentedPaths.map((path) => <li key={path}>POST {path}</li>)}</ul> : <p className="mt-2 text-xs text-amber-700">No endpoints invented. Supplier specification required.</p>}
            </details>
          </div>
        </Card>)}
      </div>}

      {tab === 'logs' && <Card title="Redacted API request/response logs" subtitle="Only operation metadata, structural summaries and hashes are retained. Credentials, traveller details and raw supplier bodies are excluded.">
        <div className="mb-4 flex flex-wrap gap-3">
          <label className="text-sm">Service <select className="ml-2 rounded border border-gray-300 p-2" value={logService} onChange={(e) => void filterLogs(e.target.value, logStatus)}><option value="">All services</option>{overview.services.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
          <label className="text-sm">Status <select className="ml-2 rounded border border-gray-300 p-2" value={logStatus} onChange={(e) => void filterLogs(logService, e.target.value)}><option value="">All</option><option value="SUCCESS">Success</option><option value="FAILED">Failed</option><option value="PENDING">Pending</option></select></label>
          <Button size="sm" variant="secondary" onClick={() => void filterLogs(logService, logStatus)}>Refresh logs</Button>
        </div>
        {!logs.length ? <p className="text-sm text-gray-500">No API requests recorded. Disabled services do not call TripGic.</p> : <div className="space-y-3">
          {logs.map((log) => <div key={log.id} className="rounded-lg border border-gray-200 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2"><Badge variant={log.status === 'SUCCESS' ? 'success' : log.status === 'FAILED' ? 'danger' : 'warning'}>{log.status}</Badge><strong>{log.operation}</strong><span>{log.environment}</span><span className="text-gray-500">{new Date(log.created_at).toLocaleString()} · {log.latency_ms ?? '—'} ms</span></div>
            <p className="mt-1 break-all font-mono text-xs text-gray-500">POST {log.endpoint} {log.http_status ? `· HTTP ${log.http_status}` : ''} {log.error_code ? `· ${log.error_code}` : ''}</p>
            <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="ghost" onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}>{expandedLog === log.id ? 'Hide' : 'Show'} redacted details</Button>{log.retryable && <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void run(`retry-${log.id}`, () => retryTripGicConnection(log.id), 'A new connection check was recorded.')}>Retry connection check</Button>}</div>
            {expandedLog === log.id && <div className="mt-2 grid gap-2 md:grid-cols-2"><pre className="max-w-full overflow-auto rounded bg-gray-50 p-2 text-xs">{JSON.stringify({ request: log.request_summary, requestHash: log.request_hash }, null, 2)}</pre><pre className="max-w-full overflow-auto rounded bg-gray-50 p-2 text-xs">{JSON.stringify({ response: log.response_summary, responseHash: log.response_hash }, null, 2)}</pre></div>}
          </div>)}
        </div>}
        <p className="mt-3 text-xs text-gray-500">Only failed connection checks can be retried (maximum three). Booking, ticketing, cancellation and payment POSTs are never automatically replayed.</p>
      </Card>}

      {tab === 'bookings' && <div className="space-y-4">
        <Card title="Booking & transaction monitoring" subtitle="Reuses WMPC flight orders, verified payments, supplier transactions and refund requests. Optional services cannot create orders until their workflows are certified.">
          <div className="flex flex-wrap gap-3"><Badge variant="info">{monitoring?.bookingCount ?? 0} TripGic bookings</Badge><Badge variant="warning">{monitoring?.failedRequests ?? 0} failed API requests</Badge><Link className="text-sm text-teal-700 underline" href="/admin/flights">Open flight operations console</Link></div>
          {!monitoring?.bookings.length ? <p className="mt-4 text-sm text-gray-500">No TripGic bookings. A connection test does not create a booking or charge.</p> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Reference</th><th className="p-2">Booking</th><th className="p-2">Payment</th><th className="p-2">Amount</th><th className="p-2">Supplier</th></tr></thead><tbody>{monitoring.bookings.map((b) => <tr key={b.booking_ref} className="border-b"><td className="p-2 font-mono">{b.booking_ref}</td><td className="p-2">{b.status}</td><td className="p-2">{b.payment_status}</td><td className="p-2">{b.charge_currency} {b.charge_amount}</td><td className="p-2">{b.supplier_order_id ?? 'Not confirmed'}</td></tr>)}</tbody></table></div>}
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Verified payment records">{monitoring?.payments.length ? <ul className="space-y-2 text-sm">{monitoring.payments.map((p) => <li key={p.reference}>{p.reference} · {p.status} · {p.currency} {p.amount} · {p.verified_at ? 'Verified' : 'Unverified'}</li>)}</ul> : <p className="text-sm text-gray-500">No payment records.</p>}</Card>
          <Card title="Refunds & reconciliation">{monitoring?.refunds.length ? <ul className="space-y-2 text-sm">{monitoring.refunds.map((r) => <li key={r.id}>#{r.id} · {r.type} · {r.status} · {r.currency} {r.approved_amount ?? '—'}</li>)}</ul> : <p className="text-sm text-gray-500">No refund requests.</p>}<p className="mt-3 text-xs text-gray-500">Supplier transactions: {monitoring?.transactions.length ?? 0}. Financial review and refund decisions remain in the existing flight operations console.</p></Card>
        </div>
      </div>}
      <p className="text-xs text-gray-500">{overview.policy}</p>
    </div>
  );
}
