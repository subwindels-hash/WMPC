'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
const CONSENT_TYPES = ['cookie','marketing','email','sms','push','whatsapp','ai_personalization','data_sharing','advertising_measurement','tiktok_measurement','google_analytics_measurement'];

// Step 172 pure helpers (mirror of backend/src/services/consentPrivacy.service.ts)
function consentValid(status: string, expiresAt: string | null) {
  if (status !== 'GRANTED') return false;
  if (expiresAt && new Date(expiresAt) < new Date()) return false;
  return true;
}
function grantSummary(records: Array<{ consent_type: string; status: string }>) {
  return {
    granted: records.filter(r => r.status === 'GRANTED').map(r => r.consent_type),
    revoked: records.filter(r => r.status !== 'GRANTED').map(r => r.consent_type),
  };
}

export default function ConsentCenter() {
  const [consents, setConsents] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [consentType, setConsentType] = useState('marketing');
  const [status, setStatus] = useState<'GRANTED' | 'REVOKED'>('GRANTED');
  const [requestType, setRequestType] = useState('EXPORT');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/consent-center/consents`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setConsents(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/consent-center/privacy-requests`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setRequests(d.data ?? [])).catch(() => {});
  }, []);

  const setConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/consent-center/consents`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ consentType, status }),
    });
    if (res.ok) { const d = await res.json(); setConsents([d.data, ...consents.filter(c => c.consent_type !== consentType)]); setMsg(`${consentType} → ${status}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/consent-center/privacy-requests`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ requestType }),
    });
    if (res.ok) { const d = await res.json(); setRequests([d.data, ...requests]); setMsg(`${requestType} request submitted`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const summary = grantSummary(consents);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Consent Preferences — {consents.length}</h3>
          <form onSubmit={setConsent} className="flex gap-2 mt-3 flex-wrap">
            <select className="border rounded p-2" value={consentType} onChange={e => setConsentType(e.target.value)}>{CONSENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}</select>
            <select className="border rounded p-2" value={status} onChange={e => setStatus(e.target.value as any)}><option value="GRANTED">GRANTED</option><option value="REVOKED">REVOKED</option></select>
            <button className="bg-black text-white px-3 rounded">Save</button>
          </form>
          <div className="mt-3 flex gap-2 flex-wrap text-xs">
            <span className="px-2 py-1 bg-green-100 dark:bg-green-900/30 rounded">Granted: {summary.granted.join(', ') || '—'}</span>
            <span className="px-2 py-1 bg-red-100 dark:bg-red-900/30 rounded">Revoked: {summary.revoked.join(', ') || '—'}</span>
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {consents.map((c: any) => (
              <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between">
                <span>{c.consent_type} <span className={c.status === 'GRANTED' ? 'text-green-600' : 'text-red-600'}>{c.status}</span> v{c.version}</span>
                <span className="text-gray-500">valid: {String(consentValid(c.status, c.expires_at ?? null))}{c.expires_at ? ` • expires ${new Date(c.expires_at).toLocaleDateString()}` : ''}</span>
              </div>
            ))}
            {consents.length === 0 && <div className="text-gray-500">ConsentRecord user_id/consent_type cookie|marketing|email|sms|push|whatsapp|ai_personalization|data_sharing/status GRANTED|REVOKED|EXPIRED/source user|admin|system/version. ConsentVersion per type with effective_from; revokeAllowed/canGrant state machine.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-[#E5E7EB] dark:bg-slate-800/60">
          <h3 className="font-semibold">Privacy Requests (GDPR/NDPR self-service) — {requests.length}</h3>
          <form onSubmit={createRequest} className="flex gap-2 mt-3 flex-wrap">
            <select className="border rounded p-2" value={requestType} onChange={e => setRequestType(e.target.value)}>{['EXPORT','DELETION','CORRECTION','RESTRICT'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Submit Request</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {requests.map((r: any) => (
              <div key={r.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{r.request_type}</span><span className="text-gray-500">{r.status} • {new Date(r.requested_at).toLocaleDateString()}</span></div>
            ))}
            {requests.length === 0 && <div className="text-gray-500">PrivacyRequest request_type EXPORT|DELETION|CORRECTION|RESTRICT/status SUBMITTED→IN_PROGRESS→COMPLETED|REJECTED/data payload. Export assembles cross-table user data + deletion reuses Data Governance Step 147 retention/right-to-access — no second privacy pipeline.</div>}
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
