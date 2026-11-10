'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Badge from '@/components/ui/Badge';
import Alert from '@/components/ui/Alert';
import api from '@/lib/api';
import type { RootState } from '@/store';
import { GOOGLE_ADS_EVENTS, type GoogleAdsEventKey } from '@/lib/googleAds/events';
import { aggregateGoogleAdsDays, type GoogleAdsDay as Day } from '@/lib/googleAds/reporting';

type EventForm = Record<GoogleAdsEventKey, { enabled: boolean; label: string; conversionActionResource: string }>;
type Form = {
  enabled: boolean; conversionId: string; accountCustomerId: string; googleTagId: string; tagManagerId: string;
  remarketing: boolean; enhancedConversions: boolean; testMode: boolean; crossDomains: string[];
  consent: { adStorage: boolean; analyticsStorage: boolean; adUserData: boolean; adPersonalization: boolean };
  events: EventForm;
};
type Connection = { configured: boolean; connected: boolean; customerId: string | null; connectedAt: string | null; tokenExpiresAt: string | null; scopes: string[]; lastErrorCode: string | null };
type Settings = Form & { active: boolean; health: string; lastVerification: { status: string; at: string | null; detail: string }; connection: Connection };
type Metrics = { impressions: number; clicks: number; cost: number; conversions: number; conversionValue: number; ctr: number | null; conversionRate: number | null; costPerConversion: number | null; roas: number | null };
type Campaign = { id: string; name: string; status: string; impressions: number; clicks: number; cost: number; conversions: number; conversionValue: number };
type Report = { available: boolean; reason?: string; source?: string; currency: string | null; metrics: Metrics | null; daily: Day[]; campaigns: Campaign[] };
const LABELS: Record<GoogleAdsEventKey, string> = {
  page_view: 'Page View', view_item: 'View Item', search: 'Search', add_to_cart: 'Add to Cart', begin_checkout: 'Begin Checkout',
  purchase: 'Purchase (verified)', sign_up: 'Sign Up', generate_lead: 'Generate Lead', contact: 'Contact',
  add_payment_info: 'Add Payment Info', service_purchase: 'Service Purchase', gift_card_purchase: 'Gift Card Purchase', travel_booking: 'Travel Booking',
};
const emptyEvents = () => Object.fromEntries(GOOGLE_ADS_EVENTS.map((key) => [key, { enabled: false, label: '', conversionActionResource: '' }])) as EventForm;
const emptyForm = (): Form => ({
  enabled: false, conversionId: '', accountCustomerId: '', googleTagId: '', tagManagerId: '', remarketing: false,
  enhancedConversions: false, testMode: true, crossDomains: [],
  consent: { adStorage: true, analyticsStorage: true, adUserData: true, adPersonalization: true }, events: emptyEvents(),
});
function asForm(raw: Settings): Form {
  return {
    enabled: raw.enabled, conversionId: raw.conversionId, accountCustomerId: raw.accountCustomerId,
    googleTagId: raw.googleTagId, tagManagerId: raw.tagManagerId, remarketing: raw.remarketing,
    enhancedConversions: raw.enhancedConversions, testMode: raw.testMode, crossDomains: raw.crossDomains,
    consent: raw.consent, events: raw.events,
  };
}
function isoDay(offset = 0) { const date = new Date(); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10); }
function unavailable(reason = 'NOT_CONNECTED'): Report { return { available: false, reason, currency: null, metrics: null, daily: [], campaigns: [] }; }
function money(value: number | null, currency: string | null) { return value === null ? '—' : new Intl.NumberFormat('en', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 2 }).format(value); }
function percent(value: number | null) { return value === null ? '—' : `${(value * 100).toFixed(2)}%`; }

export default function GoogleAdsAdminPage() {
  const role = useSelector((state: RootState) => state.auth.user?.roleName);
  const canEdit = role === 'SUPER_ADMIN';
  const [form, setForm] = useState<Form>(emptyForm);
  const [health, setHealth] = useState('DISABLED');
  const [verification, setVerification] = useState({ status: 'NOT_VERIFIED', at: null as string | null, detail: '' });
  const [connection, setConnection] = useState<Connection>({ configured: false, connected: false, customerId: null, connectedAt: null, tokenExpiresAt: null, scopes: [], lastErrorCode: null });
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const [from, setFrom] = useState(isoDay(-29)); const [to, setTo] = useState(isoDay());
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [report, setReport] = useState<Report>(unavailable()); const [reportLoading, setReportLoading] = useState(false);
  const [breakdown, setBreakdown] = useState<Array<{ event: string; deliveryStatus: string; count: number }>>([]);
  const loadReport = useCallback(async () => {
    setReportLoading(true);
    try { const response = await api.get('/admin/google-ads/report', { params: { from, to } }); setReport(response.data.data); }
    catch (cause: unknown) { setReport(unavailable('REQUEST_FAILED')); setError((cause as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Google Ads report could not be loaded.'); }
    finally { setReportLoading(false); }
  }, [from, to]);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [settingsResponse, eventsResponse] = await Promise.all([api.get('/admin/google-ads'), api.get('/admin/google-ads/events')]);
      const data = settingsResponse.data.data as Settings;
      setForm(asForm(data)); setHealth(data.health); setVerification(data.lastVerification); setConnection(data.connection);
      setBreakdown(Array.isArray(eventsResponse.data.data) ? eventsResponse.data.data : []);
      if (data.connection.connected) await loadReport(); else setReport(unavailable());
      const oauth = new URLSearchParams(window.location.search).get('oauth');
      if (oauth === 'connected') toast.success('Google Ads account connected. Run verification to query the account.');
      if (oauth === 'failed') toast.error('Google authorization did not complete. No credentials were saved.');
    } catch { setError('Google Ads configuration could not be loaded.'); }
    finally { setLoading(false); }
  }, [loadReport]);
  useEffect(() => { void load(); }, [load]);
  const setEvent = (key: GoogleAdsEventKey, patch: Partial<EventForm[GoogleAdsEventKey]>) => setForm((old) => ({ ...old, events: { ...old.events, [key]: { ...old.events[key], ...patch } } }));
  async function save() {
    setSaving(true); setError('');
    try { const response = await api.put('/admin/google-ads', form); const data = response.data.data as Settings; setForm(asForm(data)); setHealth(data.health); setVerification(data.lastVerification); toast.success('Google Ads settings saved'); await load(); }
    catch (cause: unknown) { const message = (cause as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Settings could not be saved.'; setError(message); }
    finally { setSaving(false); }
  }
  async function connect() {
    try { const response = await api.post('/admin/google-ads/oauth/start'); window.location.assign(response.data.data.url); }
    catch (cause: unknown) { setError((cause as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'OAuth could not be started.'); }
  }
  async function disconnect() {
    if (!window.confirm('Disconnect Google Ads API reporting and server conversion upload? Tag settings will remain.')) return;
    try { await api.delete('/admin/google-ads/oauth'); toast.success('Google Ads API disconnected'); await load(); }
    catch { setError('Google Ads could not be disconnected.'); }
  }
  async function verify() {
    try { await api.post('/admin/google-ads/verify'); toast.success('Google Ads API query succeeded'); await load(); }
    catch (cause: unknown) { setError((cause as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Verification failed.'); await load(); }
  }
  const rows = useMemo(() => aggregateGoogleAdsDays(report.daily, period), [report.daily, period]);
  const metrics = report.metrics;
  const cards = [
    ['Impressions', metrics?.impressions.toLocaleString()], ['Clicks', metrics?.clicks.toLocaleString()], ['CTR', percent(metrics?.ctr ?? null)],
    ['Spend', metrics ? money(metrics.cost, report.currency) : '—'], ['Conversions', metrics?.conversions.toLocaleString()],
    ['Conversion rate', percent(metrics?.conversionRate ?? null)], ['Cost / conversion', metrics ? money(metrics.costPerConversion, report.currency) : '—'],
    ['Conversion value', metrics ? money(metrics.conversionValue, report.currency) : '—'], ['ROAS', metrics?.roas == null ? '—' : `${metrics.roas.toFixed(2)}×`],
  ];
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><div className="space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Marketing &amp; Advertising</p><h1 className="mt-1 text-3xl font-black text-slate-900">Google Ads</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">Consent-gated Google tag tracking, backend-verified conversions and authorized Google Ads reporting. Disabled by default.</p></div><Badge variant={health === 'VERIFIED' ? 'success' : health === 'DISABLED' ? 'default' : 'warning'}>{health.replaceAll('_', ' ')}</Badge></header>
    {!canEdit && <Alert title="Read-only administrator">Only a Super Admin can change integration settings, connect OAuth, disconnect or verify the account.</Alert>}
    {error && <Alert variant="error" title="Google Ads">{error}</Alert>}
    {form.testMode && <Alert variant="warning" title="Test mode is on">Browser events carry debug_mode. Server-side API uploads are deferred. Tag loading alone is not conversion verification.</Alert>}
    <Card title="Tag and account configuration" subtitle="Public tag identifiers only. OAuth client secrets, developer tokens and refresh tokens remain server-side."><div className="grid gap-4 md:grid-cols-2">
      <Input label="Google Ads Conversion ID" placeholder="AW-123456789" value={form.conversionId} disabled={!canEdit} onChange={(e) => setForm({ ...form, conversionId: e.target.value })} />
      <Input label="Google Ads customer ID" placeholder="1234567890" value={form.accountCustomerId} disabled={!canEdit} onChange={(e) => setForm({ ...form, accountCustomerId: e.target.value })} />
      <Input label="Google Tag ID (optional)" placeholder="G-XXXXXXX or AW-123456789" value={form.googleTagId} disabled={!canEdit} onChange={(e) => setForm({ ...form, googleTagId: e.target.value })} />
      <Input label="Google Tag Manager container (optional)" placeholder="GTM-XXXXXXX" value={form.tagManagerId} disabled={!canEdit} onChange={(e) => setForm({ ...form, tagManagerId: e.target.value })} />
      <div className="md:col-span-2"><Input label="Cross-domain linking hostnames (comma-separated, optional)" placeholder="shop.example.com, checkout.example.com" value={form.crossDomains.join(', ')} disabled={!canEdit} onChange={(e) => setForm({ ...form, crossDomains: e.target.value.split(',').map((v) => v.trim()).filter(Boolean) })} /></div>
    </div><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {([['enabled', 'Enable Google Ads'], ['remarketing', 'Remarketing'], ['enhancedConversions', 'Enhanced conversions'], ['testMode', 'Test mode']] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form[key]} disabled={!canEdit} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />{label}</label>)}
      <Button disabled={!canEdit || saving} isLoading={saving} onClick={save}>Save settings</Button>
    </div></Card>
    <Card title="Consent Mode v2" subtitle="These requirements map the existing WMPC advertising-measurement choice to Google consent signals. Denied remains denied before opt-in."><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {([['adStorage', 'ad_storage'], ['analyticsStorage', 'analytics_storage'], ['adUserData', 'ad_user_data'], ['adPersonalization', 'ad_personalization']] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded border p-3 text-sm"><input type="checkbox" checked={form.consent[key]} disabled={!canEdit} onChange={(e) => setForm({ ...form, consent: { ...form.consent, [key]: e.target.checked } })} />Require {label}</label>)}
    </div><p className="mt-3 text-xs text-slate-500">Users can update choices in the existing Consent Center. Remarketing is disabled unless ad personalization is consented. Enhanced identifiers are normalized and SHA-256 hashed in memory; passwords and payment data are never eligible.</p></Card>
    <Card title="Conversion events" subtitle="Labels configure gtag conversions. API conversion-action resources are optional and required only for server-side click upload."><div className="space-y-3">
      {GOOGLE_ADS_EVENTS.map((key) => <div key={key} className="grid items-center gap-3 rounded-lg border p-3 lg:grid-cols-[220px_1fr_1fr]"><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.events[key].enabled} disabled={!canEdit} onChange={(e) => setEvent(key, { enabled: e.target.checked })} />{LABELS[key]}</label><Input label="Conversion label" value={form.events[key].label} disabled={!canEdit} onChange={(e) => setEvent(key, { label: e.target.value })} /><Input label="API conversion action (optional)" placeholder={`customers/${form.accountCustomerId || '1234567890'}/conversionActions/123`} value={form.events[key].conversionActionResource} disabled={!canEdit} onChange={(e) => setEvent(key, { conversionActionResource: e.target.value })} /></div>)}
    </div><p className="mt-3 text-xs text-slate-500">Purchase and specialist purchase events are created only from verified backend transactions. Page View does not require a conversion label.</p></Card>
    <Card title="Google Ads API connection" subtitle="Official OAuth, encrypted refresh-token storage, reporting and click-conversion upload. No campaign creation or budget controls."><div className="flex flex-wrap items-center gap-3"><Badge variant={connection.connected ? 'success' : 'default'}>{connection.connected ? `Connected: ${connection.customerId}` : 'Not connected'}</Badge>{connection.connected ? <><Button variant="secondary" disabled={!canEdit} onClick={verify}>Verify with Google</Button><Button variant="danger" disabled={!canEdit} onClick={disconnect}>Disconnect</Button></> : <Button disabled={!canEdit || !connection.configured} onClick={connect}>Connect with Google OAuth</Button>}</div>
      {!connection.configured && <p className="mt-3 text-sm text-slate-600">Server OAuth is not configured. Add the documented environment variables; this does not prevent independent tag configuration.</p>}
      <div className="mt-4 rounded bg-slate-50 p-3 text-sm"><p><strong>Last API verification:</strong> {verification.status}{verification.at ? ` · ${new Date(verification.at).toLocaleString()}` : ''}</p><p className="mt-1 text-slate-600">{verification.detail}</p></div>
    </Card>
    <Card title="Advertising performance" subtitle="Real Google Ads API data only. Unavailable values are never replaced with estimates or demo statistics."><div className="mb-5 flex flex-wrap items-end gap-3"><Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} /><label className="text-sm font-medium">Period<select className="mt-1 block rounded border px-3 py-2" value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label><Button variant="secondary" disabled={!connection.connected || reportLoading} isLoading={reportLoading} onClick={loadReport}>Refresh report</Button></div>
      {!report.available ? <Alert title="Metrics unavailable">{report.reason === 'REQUEST_FAILED' ? 'Google did not return an authorized report. Check the error above and reconnect if required.' : 'Connect and authorize a Google Ads account to retrieve impressions, spend, clicks and conversion metrics.'}</Alert> : <>
        <p className="mb-3 text-xs text-slate-500">Source: Google Ads API · Account currency: {report.currency || 'not supplied'}</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{cards.map(([label, value]) => <div key={label} className="rounded-lg border bg-white p-4"><p className="text-xs font-semibold uppercase text-slate-500">{label}</p><p className="mt-2 text-2xl font-black">{value ?? '—'}</p></div>)}</div>
        <h3 className="mb-2 mt-6 font-bold">{period[0].toUpperCase() + period.slice(1)} report</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Period</th><th className="p-2">Impressions</th><th className="p-2">Clicks</th><th className="p-2">Spend</th><th className="p-2">Conversions</th><th className="p-2">Value</th></tr></thead><tbody>{rows.map((day) => <tr className="border-b" key={day.date}><td className="p-2">{day.date}</td><td className="p-2">{day.impressions}</td><td className="p-2">{day.clicks}</td><td className="p-2">{money(day.cost, report.currency)}</td><td className="p-2">{day.conversions}</td><td className="p-2">{money(day.conversionValue, report.currency)}</td></tr>)}</tbody></table></div>
        <h3 className="mb-2 mt-6 font-bold">Campaigns</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Campaign</th><th className="p-2">Status</th><th className="p-2">Impressions</th><th className="p-2">Clicks</th><th className="p-2">Cost</th><th className="p-2">Conversions</th><th className="p-2">Value</th></tr></thead><tbody>{report.campaigns.map((campaign) => <tr className="border-b" key={campaign.id}><td className="p-2">{campaign.name}</td><td className="p-2">{campaign.status}</td><td className="p-2">{campaign.impressions}</td><td className="p-2">{campaign.clicks}</td><td className="p-2">{money(campaign.cost, report.currency)}</td><td className="p-2">{campaign.conversions}</td><td className="p-2">{money(campaign.conversionValue, report.currency)}</td></tr>)}</tbody></table></div>
      </>}
    </Card>
    <Card title="WMPC conversion outbox" subtitle="Internal delivery evidence, not Google Ads campaign statistics. PENDING may mean gtag-only, test mode, missing attribution or awaiting API connection."><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Event</th><th className="p-2">Delivery status</th><th className="p-2">Records</th></tr></thead><tbody>{breakdown.map((row) => <tr className="border-b" key={`${row.event}:${row.deliveryStatus}`}><td className="p-2">{row.event}</td><td className="p-2">{row.deliveryStatus}</td><td className="p-2">{row.count}</td></tr>)}</tbody></table>{!breakdown.length && <p className="p-3 text-sm text-slate-500">No verified conversion records have been created.</p>}</div><p className="mt-3 text-xs text-slate-500">External acceptance requires Google Tag Assistant and Google Ads conversion diagnostics with a real authorized account. API verification does not assert browser conversion delivery.</p></Card>
  </div></DashboardLayout></ProtectedRoute>;
}
