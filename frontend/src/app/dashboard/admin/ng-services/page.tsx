'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

interface CatalogEntry {
  id: number; service_type: string; provider: string; label: string; category: string;
  is_enabled: boolean; price_markup: string;
}
interface Usage {
  byStatus: Array<{ status: string; _count: number; _sum: { amount: string | null } }>;
  byType: Array<{ service_type: string; _count: number; _sum: { amount: string | null } }>;
  totalVolume: number; totalCount: number;
  recent: Array<{ id: number; service_type: string; destination: string; amount: string; status: string; created_at: string }>;
}
interface VtpassConfig {
  enabled: boolean; environment: 'sandbox' | 'live'; timeoutMs: number; baseUrl: string;
  configured: boolean; hasApiKey: boolean; hasPublicKey: boolean; hasSecretKey: boolean;
}
interface TwilioConfig {
  enabled: boolean; timeoutMs: number; configured: boolean; hasAccountSid: boolean; hasAuthToken: boolean;
  senderNumber?: string; messagingServiceSid?: string; verifyServiceSid?: string;
  whatsappFrom?: string; voiceFrom?: string; voiceAnswerUrl?: string; webhookUrl?: string;
}
interface VonageConfig {
  enabled: boolean; timeoutMs: number; senderId: string; brand: string; configured: boolean; voiceConfigured: boolean;
  hasApiKey: boolean; hasApiSecret: boolean; hasPrivateKey: boolean; hasSignatureSecret: boolean;
  applicationId?: string; voiceFrom?: string; voiceAnswerUrl?: string; webhookUrl?: string;
}
interface AiraloConfig { enabled: boolean; environment: 'sandbox' | 'production'; timeoutMs: number; brandSettingsName?: string; configured: boolean; hasClientId: boolean; hasClientSecret: boolean; baseUrl: string }
interface TruphoneConfig { enabled: boolean; timeoutMs: number; activationMode: 'first_usage' | 'immediate'; configured: boolean; hasClientId: boolean; hasClientSecret: boolean; hasWebhookUsername: boolean; hasWebhookPassword: boolean; apiBase: string; webhookUrl?: string }
interface HerosmsConfig { enabled: boolean; timeoutMs: number; configured: boolean; hasApiKey: boolean }

const SERVICE_TYPES = [
  'AIRTIME', 'DATA', 'VTU', 'ELECTRICITY', 'WATER', 'GAS', 'CABLE_TV', 'INTERNET',
  'EDUCATION', 'FLIGHT', 'NIN_BVN', 'CAC', 'TRADEMARK', 'BULK_SMS', 'SMM',
  'BANK_WITHDRAWAL', 'VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP', 'WHATSAPP', 'EMAIL',
  'ESIM', 'USAGE_MONITORING',
];
const PROVIDERS = ['SANDBOX', 'VTPASS', 'TWILIO', 'VONAGE', 'AIRALO', 'TRUPHONE', 'RELOADLY', 'HEROSMS'];

function NgServices() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [draft, setDraft] = useState({ serviceType: 'AIRTIME', provider: 'SANDBOX', label: '', category: 'telecom', priceMarkup: '0', isEnabled: true });
  const [vtpass, setVtpass] = useState<VtpassConfig | null>(null);
  const [vtpassSecrets, setVtpassSecrets] = useState({ apiKey: '', publicKey: '', secretKey: '' });
  const [savingVtpass, setSavingVtpass] = useState(false);
  const [testingVtpass, setTestingVtpass] = useState(false);
  const [twilio, setTwilio] = useState<TwilioConfig | null>(null);
  const [twilioSecrets, setTwilioSecrets] = useState({ accountSid: '', authToken: '' });
  const [savingTwilio, setSavingTwilio] = useState(false);
  const [testingTwilio, setTestingTwilio] = useState(false);
  const [vonage, setVonage] = useState<VonageConfig | null>(null);
  const [vonageSecrets, setVonageSecrets] = useState({ apiKey: '', apiSecret: '', privateKey: '', signatureSecret: '' });
  const [savingVonage, setSavingVonage] = useState(false);
  const [testingVonage, setTestingVonage] = useState(false);
  const [airalo, setAiralo] = useState<AiraloConfig | null>(null);
  const [airaloSecrets, setAiraloSecrets] = useState({ clientId: '', clientSecret: '' });
  const [truphone, setTruphone] = useState<TruphoneConfig | null>(null);
  const [truphoneSecrets, setTruphoneSecrets] = useState({ clientId: '', clientSecret: '', webhookUsername: '', webhookPassword: '' });
  const [savingEsim, setSavingEsim] = useState<string | null>(null);
  const [reconciliation, setReconciliation] = useState<any>(null);
  const [health, setHealth] = useState<Array<{ provider: string; period: string; successRate: number; availability: number; avgLatencyMs: number | null; severity: string }>>([]);
  const [certification, setCertification] = useState<{
    summary: { status: string; ready: number; attention: number; blocked: number; total: number };
    checks: Array<{ id: string; label: string; status: string; detail: string; action?: string }>;
  } | null>(null);
  const [runningReconciliation, setRunningReconciliation] = useState(false);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);

  async function load() {
    setLoadErrors([]);
    const labels = ['service catalog', 'usage', 'VTPass', 'Twilio', 'Vonage', 'Airalo', '1GLOBAL', 'reconciliation', 'provider health', 'certification'];
    const paths = [
      '/ng/admin/services',
      '/ng/admin/usage',
      '/ng/admin/providers/vtpass',
      '/ng/admin/providers/twilio',
      '/ng/admin/providers/vonage',
      '/ng/admin/providers/airalo',
      '/ng/admin/providers/truphone',
      '/ng/admin/reconciliation',
      '/ng/admin/provider-health',
      '/ng/admin/certification',
    ];
    const applyResults: Array<(data: any) => void> = [
      (data) => setCatalog(Array.isArray(data) ? data : []),
      (data) => setUsage(data && typeof data === 'object' && !Array.isArray(data) ? data : null),
      (data) => setVtpass(data ?? null),
      (data) => setTwilio(data ?? null),
      (data) => setVonage(data ?? null),
      (data) => setAiralo(data ?? null),
      (data) => setTruphone(data ?? null),
      (data) => setReconciliation(data && typeof data === 'object' && !Array.isArray(data) ? data : null),
      (data) => setHealth(Array.isArray(data) ? data : []),
      (data) => setCertification(data && typeof data === 'object' && !Array.isArray(data) && data.summary && Array.isArray(data.checks) ? data : null),
    ];
    // Each request updates its panel as soon as it settles. Deferring invocation
    // also captures synchronous adapter throws; a failed feed cannot block the
    // remaining panels or leave its own status pending.
    await Promise.all(paths.map((path, index) =>
      Promise.resolve()
        .then(() => api.get(path))
        .then((response) => applyResults[index](response.data?.data))
        .catch(() => {
          const label = labels[index];
          setLoadErrors((current) => current.includes(label) ? current : [...current, label]);
        }),
    ));
  }
  useEffect(() => { load(); loadReloadly(); loadGds(); loadAirlines(); loadHerosms(); }, []);

  const [reloadly, setReloadly] = useState<{ enabled: boolean; environment: string; configured: boolean } | null>(null);
  const [reloadlyLoading, setReloadlyLoading] = useState(true);
  const [reloadlyError, setReloadlyError] = useState('');
  const [reloadlyForm, setReloadlyForm] = useState({ enabled: true, environment: 'sandbox', clientId: '', clientSecret: '' });
  const [herosms, setHerosms] = useState<HerosmsConfig | null>(null);
  const [herosmsLoading, setHerosmsLoading] = useState(true);
  const [herosmsError, setHerosmsError] = useState('');
  const [herosmsForm, setHerosmsForm] = useState({ enabled: true, apiKey: '' });
  const [airlines, setAirlines] = useState<Array<{ id: number; code: string; name: string; country_code: string }>>([]);
  const [airlinesError, setAirlinesError] = useState('');
  const [gds, setGds] = useState<{ enabled: boolean; environment: string; configured: boolean; baseUrl: string } | null>(null);
  const [gdsLoading, setGdsLoading] = useState(true);
  const [gdsError, setGdsError] = useState('');
  const [gdsForm, setGdsForm] = useState({ enabled: true, environment: 'sandbox', clientId: '', clientSecret: '', baseUrl: 'https://test.api.amadeus.com' });

  async function loadReloadly() {
    setReloadlyError('');
    setReloadlyLoading(true);
    try {
      const res = await api.get('/ng/admin/providers/reloadly');
      setReloadly(res.data?.data ?? null);
    } catch (err: any) {
      setReloadly(null);
      setReloadlyError(err?.response?.data?.error?.message || 'Reloadly configuration could not be loaded.');
    } finally {
      setReloadlyLoading(false);
    }
  }
  async function saveReloadly() {
    try {
      await api.put('/ng/admin/providers/reloadly', { ...reloadlyForm, timeoutMs: 10000 });
      toast.success('Reloadly configuration saved');
      loadReloadly();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to save Reloadly configuration');
    }
  }
  async function testReloadly() {
    try {
      const res = await api.post('/ng/admin/providers/reloadly/test');
      toast(res.data?.data?.message || 'Configuration check only; no provider connection was tested.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Reloadly test failed');
    }
  }
  async function loadHerosms() {
    setHerosmsError('');
    setHerosmsLoading(true);
    try {
      const res = await api.get('/ng/admin/providers/herosms');
      setHerosms(res.data?.data ?? null);
    } catch (err: any) {
      setHerosms(null);
      setHerosmsError(err?.response?.data?.error?.message || 'HeroSMS configuration could not be loaded.');
    } finally {
      setHerosmsLoading(false);
    }
  }
  async function saveHerosms() {
    try {
      await api.put('/ng/admin/providers/herosms', { ...herosmsForm, timeoutMs: 10000 });
      toast.success('HeroSMS configuration saved');
      loadHerosms();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to save HeroSMS configuration');
    }
  }
  async function testHerosms() {
    try {
      const res = await api.post('/ng/admin/providers/herosms/test');
      toast(res.data?.data?.message || 'HeroSMS balance request completed.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'HeroSMS test failed');
    }
  }
  async function loadGds() {
    setGdsError('');
    setGdsLoading(true);
    try {
      const res = await api.get('/ng/admin/providers/gds');
      setGds(res.data?.data ?? null);
    } catch (err: any) {
      setGds(null);
      setGdsError(err?.response?.data?.error?.message || 'GDS configuration could not be loaded.');
    } finally {
      setGdsLoading(false);
    }
  }
  async function saveGds() {
    try {
      await api.put('/ng/admin/providers/gds', { ...gdsForm, timeoutMs: 10000 });
      toast.success('GDS configuration saved');
      loadGds();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to save GDS configuration');
    }
  }
  async function testGds() {
    try {
      const res = await api.post('/ng/admin/providers/gds/test');
      toast.success(`GDS test: ${res.data?.data?.environment} · ${res.data?.data?.offers} offer(s) (${res.data?.data?.sample ?? 'n/a'})`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'GDS test failed');
    }
  }
  async function loadAirlines() {
    setAirlinesError('');
    try {
      const res = await api.get('/ng/flights/airlines');
      setAirlines(res.data?.data ?? []);
    } catch (err: any) {
      setAirlines([]);
      setAirlinesError(err?.response?.data?.error?.message || 'Airline partners could not be loaded.');
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.label.trim()) { toast.error('Label required'); return; }
    try {
      await api.put('/ng/admin/services', { ...draft, priceMarkup: Number(draft.priceMarkup) });
      toast.success('Service saved');
      setDraft({ ...draft, label: '' });
      load();
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Failed'); }
  }

  async function saveVtpass(e: React.FormEvent) {
    e.preventDefault();
    if (!vtpass) return;
    setSavingVtpass(true);
    try {
      const response = await api.put('/ng/admin/providers/vtpass', {
        enabled: vtpass.enabled,
        environment: vtpass.environment,
        timeoutMs: vtpass.timeoutMs,
        ...(vtpassSecrets.apiKey ? { apiKey: vtpassSecrets.apiKey } : {}),
        ...(vtpassSecrets.publicKey ? { publicKey: vtpassSecrets.publicKey } : {}),
        ...(vtpassSecrets.secretKey ? { secretKey: vtpassSecrets.secretKey } : {}),
      });
      setVtpass(response.data.data);
      setVtpassSecrets({ apiKey: '', publicKey: '', secretKey: '' });
      toast.success('VTPass configuration saved securely');
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'VTPass configuration failed'); }
    finally { setSavingVtpass(false); }
  }

  async function testVtpass() {
    setTestingVtpass(true);
    try {
      const response = await api.post('/ng/admin/providers/vtpass/test');
      toast.success(`VTPass connected · wallet ${formatNaira(Number(response.data.data.balance))}`);
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'VTPass connection failed'); }
    finally { setTestingVtpass(false); }
  }

  async function saveTwilio(e: React.FormEvent) {
    e.preventDefault();
    if (!twilio) return;
    setSavingTwilio(true);
    try {
      const response = await api.put('/ng/admin/providers/twilio', {
        enabled: twilio.enabled, timeoutMs: twilio.timeoutMs,
        senderNumber: twilio.senderNumber || undefined,
        messagingServiceSid: twilio.messagingServiceSid || undefined,
        verifyServiceSid: twilio.verifyServiceSid || undefined,
        whatsappFrom: twilio.whatsappFrom || undefined,
        voiceFrom: twilio.voiceFrom || undefined,
        voiceAnswerUrl: twilio.voiceAnswerUrl || undefined,
        webhookUrl: twilio.webhookUrl || undefined,
        ...(twilioSecrets.accountSid ? { accountSid: twilioSecrets.accountSid } : {}),
        ...(twilioSecrets.authToken ? { authToken: twilioSecrets.authToken } : {}),
      });
      setTwilio(response.data.data);
      setTwilioSecrets({ accountSid: '', authToken: '' });
      toast.success('Twilio configuration saved securely');
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Twilio configuration failed'); }
    finally { setSavingTwilio(false); }
  }

  async function testTwilio() {
    setTestingTwilio(true);
    try { await api.post('/ng/admin/providers/twilio/test'); toast.success('Twilio account connection verified'); }
    catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Twilio connection failed'); }
    finally { setTestingTwilio(false); }
  }

  async function saveVonage(e: React.FormEvent) {
    e.preventDefault();
    if (!vonage) return;
    setSavingVonage(true);
    try {
      const response = await api.put('/ng/admin/providers/vonage', {
        enabled: vonage.enabled, timeoutMs: vonage.timeoutMs, senderId: vonage.senderId, brand: vonage.brand,
        applicationId: vonage.applicationId || undefined, voiceFrom: vonage.voiceFrom || undefined,
        voiceAnswerUrl: vonage.voiceAnswerUrl || undefined, webhookUrl: vonage.webhookUrl || undefined,
        ...(vonageSecrets.apiKey ? { apiKey: vonageSecrets.apiKey } : {}),
        ...(vonageSecrets.apiSecret ? { apiSecret: vonageSecrets.apiSecret } : {}),
        ...(vonageSecrets.privateKey ? { privateKey: vonageSecrets.privateKey } : {}),
        ...(vonageSecrets.signatureSecret ? { signatureSecret: vonageSecrets.signatureSecret } : {}),
      });
      setVonage(response.data.data);
      setVonageSecrets({ apiKey: '', apiSecret: '', privateKey: '', signatureSecret: '' });
      toast.success('Vonage configuration saved securely');
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Vonage configuration failed'); }
    finally { setSavingVonage(false); }
  }

  async function testVonage() {
    setTestingVonage(true);
    try { await api.post('/ng/admin/providers/vonage/test'); toast.success('Vonage account connection verified'); }
    catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Vonage connection failed'); }
    finally { setTestingVonage(false); }
  }

  async function saveAiralo(e: React.FormEvent) {
    e.preventDefault(); if (!airalo) return; setSavingEsim('airalo');
    try {
      const response = await api.put('/ng/admin/providers/airalo', { enabled: airalo.enabled, environment: airalo.environment, timeoutMs: airalo.timeoutMs, brandSettingsName: airalo.brandSettingsName || undefined, ...(airaloSecrets.clientId ? { clientId: airaloSecrets.clientId } : {}), ...(airaloSecrets.clientSecret ? { clientSecret: airaloSecrets.clientSecret } : {}) });
      setAiralo(response.data.data); setAiraloSecrets({ clientId: '', clientSecret: '' }); toast.success('Airalo configuration saved securely');
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Airalo configuration failed'); } finally { setSavingEsim(null); }
  }
  async function saveTruphone(e: React.FormEvent) {
    e.preventDefault(); if (!truphone) return; setSavingEsim('truphone');
    try {
      const response = await api.put('/ng/admin/providers/truphone', { enabled: truphone.enabled, timeoutMs: truphone.timeoutMs, activationMode: truphone.activationMode, webhookUrl: truphone.webhookUrl || undefined, ...(truphoneSecrets.clientId ? { clientId: truphoneSecrets.clientId } : {}), ...(truphoneSecrets.clientSecret ? { clientSecret: truphoneSecrets.clientSecret } : {}), ...(truphoneSecrets.webhookUsername ? { webhookUsername: truphoneSecrets.webhookUsername } : {}), ...(truphoneSecrets.webhookPassword ? { webhookPassword: truphoneSecrets.webhookPassword } : {}) });
      setTruphone(response.data.data); setTruphoneSecrets({ clientId: '', clientSecret: '', webhookUsername: '', webhookPassword: '' }); toast.success('1GLOBAL configuration saved securely');
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || '1GLOBAL configuration failed'); } finally { setSavingEsim(null); }
  }
  async function testEsim(provider: 'airalo' | 'truphone') {
    setSavingEsim(`test-${provider}`);
    try { await api.post(`/ng/admin/providers/${provider}/test`); toast.success(`${provider === 'airalo' ? 'Airalo' : '1GLOBAL'} connection verified`); }
    catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Provider connection failed'); } finally { setSavingEsim(null); }
  }

  async function runReconciliation() {
    setRunningReconciliation(true);
    try { const response = await api.post('/ng/admin/reconciliation/run', { limit: 100 }); toast.success(`${response.data.data.processed} pending orders checked`); await load(); }
    catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Reconciliation failed'); } finally { setRunningReconciliation(false); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Other services — super admin</h1>
        {loadErrors.length > 0 && <div role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Some data feeds could not be loaded: {loadErrors.join(', ')}. <button type="button" onClick={() => { void load(); void loadReloadly(); void loadGds(); void loadAirlines(); void loadHerosms(); }} className="font-semibold underline">Retry all</button></div>}
        <p className="text-sm text-gray-500">Enable/disable services, set pricing/markup, monitor usage & transactions.</p>
      </div>

      {usage && (
        <div className="grid grid-cols-3 gap-3">
          <Card title="Total volume"><p className="text-2xl font-bold text-gray-900">{formatNaira(usage.totalVolume)}</p></Card>
          <Card title="Total orders"><p className="text-2xl font-bold text-gray-900">{usage.totalCount ?? 0}</p></Card>
          <Card title="By type"><p className="text-xs text-gray-500">{(usage.byType ?? []).map((t) => `${t.service_type}:${t._count}`).join(' · ') || '—'}</p></Card>
        </div>
      )}

      {reconciliation && <Card title="Provider reconciliation" subtitle="Authenticated callbacks where supported; polling with persisted backoff everywhere else.">
        <div className="flex flex-wrap items-center gap-4 text-sm"><span>Due: <strong>{reconciliation.due}</strong></span><span>Errors: <strong>{reconciliation.errors}</strong></span><span>Oldest pending: <strong>{reconciliation.oldest?.length ?? 0}</strong></span><Button size="sm" isLoading={runningReconciliation} onClick={runReconciliation}>Run now</Button></div>
      </Card>}

      {vtpass && (
        <Card title="VTPass provider" subtitle={`${vtpass.configured ? 'Credentials configured' : 'Credentials incomplete'} · ${vtpass.baseUrl}`}>
          <form onSubmit={saveVtpass} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1 text-sm font-medium text-gray-700">
                <span className="block">Environment</span>
                <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={vtpass.environment} onChange={(e) => setVtpass({ ...vtpass, environment: e.target.value as 'sandbox' | 'live' })}>
                  <option value="sandbox">Sandbox</option><option value="live">Live</option>
                </select>
              </label>
              <Input label="Timeout (ms)" type="number" min="1000" max="60000" value={vtpass.timeoutMs} onChange={(e) => setVtpass({ ...vtpass, timeoutMs: Number(e.target.value) })} />
              <Input label={`API key ${vtpass.hasApiKey ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={vtpassSecrets.apiKey} onChange={(e) => setVtpassSecrets({ ...vtpassSecrets, apiKey: e.target.value })} />
              <Input label={`Public key ${vtpass.hasPublicKey ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={vtpassSecrets.publicKey} onChange={(e) => setVtpassSecrets({ ...vtpassSecrets, publicKey: e.target.value })} />
              <Input label={`Secret key ${vtpass.hasSecretKey ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={vtpassSecrets.secretKey} onChange={(e) => setVtpassSecrets({ ...vtpassSecrets, secretKey: e.target.value })} />
              <label className="flex items-center gap-2 pt-7 text-sm font-medium text-gray-700"><input type="checkbox" checked={vtpass.enabled} onChange={(e) => setVtpass({ ...vtpass, enabled: e.target.checked })} /> Enabled</label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" isLoading={savingVtpass}>Save encrypted configuration</Button>
              <Button type="button" variant="secondary" isLoading={testingVtpass} disabled={!vtpass.configured || !vtpass.enabled} onClick={testVtpass}>Test connection & balance</Button>
            </div>
            <p className="text-xs text-gray-500">Keys are encrypted in WMPC SecretEntry and are never returned by this page. Test in sandbox before selecting Live.</p>
          </form>
        </Card>
      )}

      {twilio && (
        <Card title="Twilio communications" subtitle={twilio.configured ? 'Core credentials configured' : 'Credentials incomplete'}>
          <form onSubmit={saveTwilio} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input label={`Account SID ${twilio.hasAccountSid ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={twilioSecrets.accountSid} onChange={(e) => setTwilioSecrets({ ...twilioSecrets, accountSid: e.target.value })} />
              <Input label={`Auth token ${twilio.hasAuthToken ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={twilioSecrets.authToken} onChange={(e) => setTwilioSecrets({ ...twilioSecrets, authToken: e.target.value })} />
              <Input label="SMS sender number" placeholder="+15017122661" value={twilio.senderNumber ?? ''} onChange={(e) => setTwilio({ ...twilio, senderNumber: e.target.value })} />
              <Input label="Messaging Service SID" placeholder="MG…" value={twilio.messagingServiceSid ?? ''} onChange={(e) => setTwilio({ ...twilio, messagingServiceSid: e.target.value })} />
              <Input label="Verify Service SID" placeholder="VA…" value={twilio.verifyServiceSid ?? ''} onChange={(e) => setTwilio({ ...twilio, verifyServiceSid: e.target.value })} />
              <Input label="WhatsApp sender" placeholder="+14155238886" value={twilio.whatsappFrom ?? ''} onChange={(e) => setTwilio({ ...twilio, whatsappFrom: e.target.value })} />
              <Input label="Voice sender" placeholder="+15017122661" value={twilio.voiceFrom ?? ''} onChange={(e) => setTwilio({ ...twilio, voiceFrom: e.target.value })} />
              <Input label="Voice answer URL" type="url" placeholder="https://…/twiml" value={twilio.voiceAnswerUrl ?? ''} onChange={(e) => setTwilio({ ...twilio, voiceAnswerUrl: e.target.value })} />
              <Input label="Signed status webhook URL" type="url" placeholder="https://…/api/v1/ng/webhooks/twilio" value={twilio.webhookUrl ?? ''} onChange={(e) => setTwilio({ ...twilio, webhookUrl: e.target.value })} />
              <Input label="Timeout (ms)" type="number" min="1000" max="60000" value={twilio.timeoutMs} onChange={(e) => setTwilio({ ...twilio, timeoutMs: Number(e.target.value) })} />
              <label className="flex items-center gap-2 pt-7 text-sm font-medium text-gray-700"><input type="checkbox" checked={twilio.enabled} onChange={(e) => setTwilio({ ...twilio, enabled: e.target.checked })} /> Enabled</label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" isLoading={savingTwilio}>Save encrypted configuration</Button>
              <Button type="button" variant="secondary" isLoading={testingTwilio} disabled={!twilio.configured || !twilio.enabled} onClick={testTwilio}>Test account</Button>
            </div>
            <p className="text-xs text-gray-500">Supports SMS, WhatsApp, Verify OTP, outbound voice and virtual-number provisioning. Account credentials are encrypted and never returned.</p>
          </form>
        </Card>
      )}

      {vonage && (
        <Card title="Vonage communications" subtitle={`${vonage.configured ? 'Core credentials configured' : 'Credentials incomplete'} · ${vonage.voiceConfigured ? 'Voice ready' : 'Voice not configured'}`}>
          <form onSubmit={saveVonage} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input label={`API key ${vonage.hasApiKey ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={vonageSecrets.apiKey} onChange={(e) => setVonageSecrets({ ...vonageSecrets, apiKey: e.target.value })} />
              <Input label={`API secret ${vonage.hasApiSecret ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={vonageSecrets.apiSecret} onChange={(e) => setVonageSecrets({ ...vonageSecrets, apiSecret: e.target.value })} />
              <Input label="SMS sender ID" value={vonage.senderId} onChange={(e) => setVonage({ ...vonage, senderId: e.target.value })} />
              <Input label="Verify brand" value={vonage.brand} onChange={(e) => setVonage({ ...vonage, brand: e.target.value })} />
              <Input label="Application ID" value={vonage.applicationId ?? ''} onChange={(e) => setVonage({ ...vonage, applicationId: e.target.value })} />
              <Input label="Voice sender" placeholder="447700900000" value={vonage.voiceFrom ?? ''} onChange={(e) => setVonage({ ...vonage, voiceFrom: e.target.value })} />
              <Input label="Voice answer URL" type="url" placeholder="https://…/ncco" value={vonage.voiceAnswerUrl ?? ''} onChange={(e) => setVonage({ ...vonage, voiceAnswerUrl: e.target.value })} />
              <Input label="Signed webhook URL" type="url" placeholder="https://…/api/v1/ng/webhooks/vonage" value={vonage.webhookUrl ?? ''} onChange={(e) => setVonage({ ...vonage, webhookUrl: e.target.value })} />
              <Input label={`Signature secret ${vonage.hasSignatureSecret ? '(stored)' : ''}`} type="password" value={vonageSecrets.signatureSecret} onChange={(e) => setVonageSecrets({ ...vonageSecrets, signatureSecret: e.target.value })} />
              <Input label="Timeout (ms)" type="number" min="1000" max="60000" value={vonage.timeoutMs} onChange={(e) => setVonage({ ...vonage, timeoutMs: Number(e.target.value) })} />
              <label className="sm:col-span-2 space-y-1 text-sm font-medium text-gray-700">
                <span className="block">Private key {vonage.hasPrivateKey ? '(stored)' : ''}</span>
                <textarea className="block min-h-24 w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-xs" value={vonageSecrets.privateKey} onChange={(e) => setVonageSecrets({ ...vonageSecrets, privateKey: e.target.value })} autoComplete="off" />
              </label>
              <label className="flex items-center gap-2 pt-7 text-sm font-medium text-gray-700"><input type="checkbox" checked={vonage.enabled} onChange={(e) => setVonage({ ...vonage, enabled: e.target.checked })} /> Enabled</label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" isLoading={savingVonage}>Save encrypted configuration</Button>
              <Button type="button" variant="secondary" isLoading={testingVonage} disabled={!vonage.configured || !vonage.enabled} onClick={testVonage}>Test account</Button>
            </div>
            <p className="text-xs text-gray-500">SMS, Verify v2 OTP and Numbers use encrypted API credentials. Voice additionally requires an application/private key and generates short-lived RS256 JWTs.</p>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {airalo && <Card title="Airalo eSIM" subtitle={`${airalo.configured ? 'Credentials configured' : 'Credentials incomplete'} · ${airalo.environment}`}>
          <form onSubmit={saveAiralo} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Input label={`Client ID ${airalo.hasClientId ? '(stored)' : ''}`} type="password" value={airaloSecrets.clientId} onChange={(e) => setAiraloSecrets({ ...airaloSecrets, clientId: e.target.value })} />
              <Input label={`Client secret ${airalo.hasClientSecret ? '(stored)' : ''}`} type="password" value={airaloSecrets.clientSecret} onChange={(e) => setAiraloSecrets({ ...airaloSecrets, clientSecret: e.target.value })} />
              <label className="space-y-1 text-sm font-medium text-gray-700"><span className="block">Mode</span><select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={airalo.environment} onChange={(e) => setAiralo({ ...airalo, environment: e.target.value as 'sandbox' | 'production' })}><option value="sandbox">Sandbox</option><option value="production">Production</option></select></label>
              <Input label="Brand settings" value={airalo.brandSettingsName ?? ''} onChange={(e) => setAiralo({ ...airalo, brandSettingsName: e.target.value })} />
              <label className="flex items-center gap-2 pt-7 text-sm"><input type="checkbox" checked={airalo.enabled} onChange={(e) => setAiralo({ ...airalo, enabled: e.target.checked })} /> Enabled</label>
            </div>
            <div className="flex gap-2"><Button type="submit" isLoading={savingEsim === 'airalo'}>Save</Button><Button type="button" variant="secondary" disabled={!airalo.enabled || !airalo.configured} isLoading={savingEsim === 'test-airalo'} onClick={() => testEsim('airalo')}>Test balance</Button></div>
          </form>
        </Card>}
        {truphone && <Card title="1GLOBAL Connect (Truphone)" subtitle={truphone.configured ? 'Credentials configured' : 'Credentials incomplete'}>
          <form onSubmit={saveTruphone} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Input label={`Client ID ${truphone.hasClientId ? '(stored)' : ''}`} type="password" value={truphoneSecrets.clientId} onChange={(e) => setTruphoneSecrets({ ...truphoneSecrets, clientId: e.target.value })} />
              <Input label={`Client secret ${truphone.hasClientSecret ? '(stored)' : ''}`} type="password" value={truphoneSecrets.clientSecret} onChange={(e) => setTruphoneSecrets({ ...truphoneSecrets, clientSecret: e.target.value })} />
              <Input label={`Webhook username ${truphone.hasWebhookUsername ? '(stored)' : ''}`} type="password" value={truphoneSecrets.webhookUsername} onChange={(e) => setTruphoneSecrets({ ...truphoneSecrets, webhookUsername: e.target.value })} />
              <Input label={`Webhook password ${truphone.hasWebhookPassword ? '(stored)' : ''}`} type="password" value={truphoneSecrets.webhookPassword} onChange={(e) => setTruphoneSecrets({ ...truphoneSecrets, webhookPassword: e.target.value })} />
              <Input label="Webhook URL" type="url" value={truphone.webhookUrl ?? ''} onChange={(e) => setTruphone({ ...truphone, webhookUrl: e.target.value })} />
              <label className="space-y-1 text-sm font-medium text-gray-700"><span className="block">Activation</span><select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={truphone.activationMode} onChange={(e) => setTruphone({ ...truphone, activationMode: e.target.value as 'first_usage' | 'immediate' })}><option value="first_usage">First usage</option><option value="immediate">Immediate</option></select></label>
              <label className="flex items-center gap-2 pt-7 text-sm"><input type="checkbox" checked={truphone.enabled} onChange={(e) => setTruphone({ ...truphone, enabled: e.target.checked })} /> Enabled</label>
            </div>
            <div className="flex gap-2"><Button type="submit" isLoading={savingEsim === 'truphone'}>Save</Button><Button type="button" variant="secondary" disabled={!truphone.enabled || !truphone.configured} isLoading={savingEsim === 'test-truphone'} onClick={() => testEsim('truphone')}>Test catalogue</Button></div>
          </form>
        </Card>}
      </div>

      <Card title="Configure a service" subtitle="Production providers remain fail-closed until their secret-backed adapter is configured.">
        <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <label className="space-y-1 text-sm font-medium text-gray-700">
            <span className="block">Service type</span>
            <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={draft.serviceType} onChange={(e) => setDraft({ ...draft, serviceType: e.target.value })}>
              {SERVICE_TYPES.map((type) => <option key={type} value={type}>{type.replace(/_/g, ' ')}</option>)}
            </select>
          </label>
          <Input label="Label" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
          <label className="space-y-1 text-sm font-medium text-gray-700">
            <span className="block">Provider</span>
            <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={draft.provider} onChange={(e) => setDraft({ ...draft, provider: e.target.value })}>
              {PROVIDERS.map((provider) => <option key={provider} value={provider}>{provider}</option>)}
            </select>
          </label>
          <Input label="Category" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
          <Input label="Markup %" type="number" min="0" max="100" step="0.01" value={draft.priceMarkup} onChange={(e) => setDraft({ ...draft, priceMarkup: e.target.value })} />
          <div className="flex items-end gap-2">
            <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" checked={draft.isEnabled} onChange={(e) => setDraft({ ...draft, isEnabled: e.target.checked })} /> Enabled</label>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Card>

      <Card title="Catalog">
        {catalog.length === 0 ? <p className="text-sm text-gray-500">No services configured.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="border-b border-gray-200 text-left text-gray-500">
              <th className="py-2 pr-3">Service</th><th className="py-2 pr-3">Provider</th><th className="py-2 pr-3">Category</th><th className="py-2 pr-3">Markup</th><th className="py-2">Enabled</th>
            </tr></thead>
            <tbody>
              {catalog.map((c) => (
                <tr key={c.id} className="border-b border-gray-100">
                  <td className="py-2 pr-3 font-medium">{c.label} <span className="text-xs text-gray-400">{c.service_type}</span></td>
                  <td className="py-2 pr-3">{c.provider}</td>
                  <td className="py-2 pr-3">{c.category}</td>
                  <td className="py-2 pr-3">{c.price_markup}%</td>
                  <td className="py-2">{c.is_enabled ? '✅' : '⛔'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>

      <Card title="Reloadly — international airtime (170+ countries)">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-500"><span>Status: {reloadly ? `${reloadly.environment} · ${reloadly.enabled ? 'enabled' : 'disabled'} · ${reloadly.configured ? 'credentials set' : 'sandbox-capable (no live credentials)'}` : reloadlyError ? 'unavailable' : reloadlyLoading ? 'loading…' : 'not configured'}</span>{reloadlyError && <button type="button" onClick={() => void loadReloadly()} className="font-semibold underline">Retry</button>}</div>
          {reloadlyError && <p role="alert" className="text-xs text-red-700">{reloadlyError}</p>}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={reloadlyForm.enabled} onChange={(e) => setReloadlyForm({ ...reloadlyForm, enabled: e.target.checked })} /> Enabled
          </label>
          <select value={reloadlyForm.environment} onChange={(e) => setReloadlyForm({ ...reloadlyForm, environment: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm">
            <option value="sandbox">Sandbox</option>
            <option value="live">Live</option>
          </select>
          <input placeholder="Client ID" value={reloadlyForm.clientId} onChange={(e) => setReloadlyForm({ ...reloadlyForm, clientId: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
          <input placeholder="Client secret" type="password" value={reloadlyForm.clientSecret} onChange={(e) => setReloadlyForm({ ...reloadlyForm, clientSecret: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
          <button onClick={saveReloadly} className="rounded bg-black px-3 py-1.5 text-xs text-white">Save</button>
          <button onClick={testReloadly} className="rounded border border-gray-200 px-3 py-1.5 text-xs">Check configuration</button>
        </div>
      </Card>

      <Card title="HeroSMS — OTP activations and virtual numbers">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-500"><span>Status: {herosms ? `${herosms.enabled ? 'enabled' : 'disabled'} · ${herosms.configured ? 'credentials set' : 'API key not configured'}` : herosmsError ? 'unavailable' : herosmsLoading ? 'loading…' : 'not configured'}</span>{herosmsError && <button type="button" onClick={() => void loadHerosms()} className="font-semibold underline">Retry</button>}</div>
          {herosmsError && <p role="alert" className="text-xs text-red-700">{herosmsError}</p>}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={herosmsForm.enabled} onChange={(e) => setHerosmsForm({ ...herosmsForm, enabled: e.target.checked })} /> Enabled
          </label>
          <input placeholder={`API key ${herosms?.hasApiKey ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={herosmsForm.apiKey} onChange={(e) => setHerosmsForm({ ...herosmsForm, apiKey: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
          <button onClick={saveHerosms} className="rounded bg-black px-3 py-1.5 text-xs text-white">Save</button>
          <button onClick={testHerosms} className="rounded border border-gray-200 px-3 py-1.5 text-xs">Test balance</button>
        </div>
      </Card>

      <Card title="GDS — live flight inventory (Amadeus-style contract)">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-500"><span>Status: {gds ? `${gds.environment} · ${gds.enabled ? 'enabled' : 'disabled'} · ${gds.configured ? 'live credentials set' : 'sandbox inventory (deterministic WMPC catalog)'}` : gdsError ? 'unavailable' : gdsLoading ? 'loading…' : 'not configured'}</span>{gdsError && <button type="button" onClick={() => void loadGds()} className="font-semibold underline">Retry</button>}</div>
          {gdsError && <p role="alert" className="text-xs text-red-700">{gdsError}</p>}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={gdsForm.enabled} onChange={(e) => setGdsForm({ ...gdsForm, enabled: e.target.checked })} /> Enabled
          </label>
          <select value={gdsForm.environment} onChange={(e) => setGdsForm({ ...gdsForm, environment: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm">
            <option value="sandbox">Sandbox</option>
            <option value="live">Live</option>
          </select>
          <input placeholder="Base URL" value={gdsForm.baseUrl} onChange={(e) => setGdsForm({ ...gdsForm, baseUrl: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
          <input placeholder="Client ID" value={gdsForm.clientId} onChange={(e) => setGdsForm({ ...gdsForm, clientId: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
          <input placeholder="Client secret" type="password" value={gdsForm.clientSecret} onChange={(e) => setGdsForm({ ...gdsForm, clientSecret: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
          <button onClick={saveGds} className="rounded bg-black px-3 py-1.5 text-xs text-white">Save</button>
          <button onClick={testGds} className="rounded border border-gray-200 px-3 py-1.5 text-xs">Test search</button>
        </div>
      </Card>

      <Card title={`Flight airline partners (${airlines.length})`}>
        {airlinesError && <p role="alert" className="mb-2 text-xs text-red-700">{airlinesError}{' '}<button type="button" onClick={() => void loadAirlines()} className="font-semibold underline">Retry</button></p>}
        <div className="flex flex-wrap gap-2">
          {airlines.map((a) => (
            <span key={a.id} className="rounded-full border border-gray-200 px-2 py-0.5 text-xs">
              {a.code} · {a.name} <span className="text-gray-400">({a.country_code})</span>
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-400">Inventory and routes are seeded platform-wide; bookings flow through the Other-services order + wallet payment rails.</p>
      </Card>

      {certification && (
        <Card title="Go-live certification" subtitle="Derived from live configuration, health and order history — not a checklist someone ticks">
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
            <span className={`rounded-full px-3 py-1 font-medium ${
              certification.summary.status === 'READY' ? 'bg-green-100 text-green-800'
                : certification.summary.status === 'ATTENTION' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
            }`}>
              {certification.summary.status}
            </span>
            <span className="text-gray-600">
              {certification.summary.ready} ready · {certification.summary.attention} attention · {certification.summary.blocked} blocked
            </span>
            <Button size="sm" variant="secondary" onClick={() => api.post('/ng/admin/provider-health/rollup', {}).then(load)}>
              Refresh health
            </Button>
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto text-sm">
            {certification.checks.map((check) => (
              <div key={check.id} className="flex items-start justify-between gap-3 border-b border-gray-100 py-1.5">
                <div>
                  <p className="font-medium text-gray-900">{check.label}</p>
                  <p className="text-xs text-gray-500">{check.detail}</p>
                  {check.action && <p className="text-xs text-amber-700">→ {check.action}</p>}
                </div>
                <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${
                  check.status === 'READY' ? 'bg-green-50 text-green-700'
                    : check.status === 'ATTENTION' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'
                }`}>
                  {check.status}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {health.length > 0 && (
        <Card title="Provider health" subtitle="Rolled up from real order outcomes every 15 minutes and fed to payment routing">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr><th className="py-2">Provider</th><th>Period</th><th>Success</th><th>Availability</th><th>Avg latency</th><th>Status</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {health.map((row) => (
                  <tr key={`${row.provider}-${row.period}`}>
                    <td className="py-2 font-medium text-gray-900">{row.provider}</td>
                    <td className="text-xs text-gray-500">{row.period}</td>
                    <td>{row.successRate}%</td>
                    <td>{row.availability}%</td>
                    <td>{row.avgLatencyMs === null ? '—' : `${row.avgLatencyMs} ms`}</td>
                    <td>
                      <span className={`rounded px-2 py-0.5 text-xs ${
                        row.severity === 'ok' ? 'bg-green-50 text-green-700'
                          : row.severity === 'degraded' ? 'bg-amber-50 text-amber-700'
                            : row.severity === 'critical' ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {row.severity}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {usage && (usage.recent?.length ?? 0) > 0 && (
        <Card title="Recent transactions">
          <div className="divide-y divide-gray-100 text-sm">
            {(usage.recent ?? []).map((o) => (
              <div key={o.id} className="flex justify-between py-1.5">
                <span>{o.service_type.replace(/_/g, ' ')} · {o.destination} · {formatNaira(Number(o.amount))}</span>
                <span className="text-gray-500">{o.status} · {formatDate(o.created_at)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export default function NgServicesPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
      <DashboardLayout>
        <NgServices />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
