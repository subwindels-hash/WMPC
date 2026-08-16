'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 175 pure helpers (mirror of backend/src/services/secretsKeyManagement.service.ts)
function rotationDue(lastRotated: string | null, rotationDays: number) {
  if (!lastRotated) return true;
  return Date.now() - new Date(lastRotated).getTime() >= rotationDays * 86400000;
}
function certificateStatus(expiresAt: string | null, warnDays = 30) {
  if (!expiresAt) return 'VALID';
  const msLeft = new Date(expiresAt).getTime() - Date.now();
  if (msLeft <= 0) return 'EXPIRED';
  if (msLeft <= warnDays * 86400000) return 'EXPIRING';
  return 'VALID';
}

export default function SecretsManager() {
  const [secrets, setSecrets] = useState<any[]>([]);
  const [keys, setKeys] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [key, setKey] = useState('stripe_secret_key');
  const [value, setValue] = useState('sk_live_51_xxxxxxxxxxxxxxxx');
  const [category, setCategory] = useState('payment');
  const [rotationDays, setRotationDays] = useState('90');
  const [keyName, setKeyName] = useState('billing-signing-key');
  const [certName, setCertName] = useState('api-gateway.tls');
  const [certExpiry, setCertExpiry] = useState('');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/secrets/secrets`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setSecrets(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/secrets/keys`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setKeys(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/secrets/certificates`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setCertificates(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/secrets/rotation-policies`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setPolicies(d.data ?? [])).catch(() => {});
  }, []);

  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/secrets/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  const store = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('secrets', { key, value, category, rotationDays: parseInt(rotationDays) });
    if (d) { setSecrets([d, ...secrets]); setMsg(`Secret ${key} stored (AES-256-GCM encrypted)`); setTimeout(() => setMsg(''), 4000); }
  };
  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('keys', { name: keyName, algorithm: 'AES-256-GCM', keyType: 'signing' });
    if (d) { setKeys([d, ...keys]); setMsg(`Encryption key ${keyName} created`); setTimeout(() => setMsg(''), 4000); }
  };
  const createCert = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('certificates', { name: certName, issuer: 'WINDELS CA', subject: 'api.windels.app', expiresAt: certExpiry || undefined });
    if (d) { setCertificates([d, ...certificates]); setMsg(`Certificate ${certName} registered`); setTimeout(() => setMsg(''), 4000); }
  };

  const due = secrets.filter(s => rotationDue(s.last_rotated ?? null, s.rotation_days ?? 90));

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Secrets Vault (AES-256-GCM) — {secrets.length} {due.length > 0 && <span className="text-red-600 text-xs">({due.length} rotation due)</span>}</h3>
          <form onSubmit={store} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={key} onChange={e => setKey(e.target.value)} required />
            <input className="border rounded p-2 flex-1" type="password" value={value} onChange={e => setValue(e.target.value)} required />
            <select className="border rounded p-2" value={category} onChange={e => setCategory(e.target.value)}>{['general','database','api','payment','oauth','jwt','encryption'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 w-20" value={rotationDays} onChange={e => setRotationDays(e.target.value)} title="rotation days" />
            <button className="bg-black text-white px-3 rounded">Encrypt+Store</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {secrets.map((s: any) => (
              <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{s.key} ({s.category})</span><span className="text-gray-500">{s.rotation_days ? `rot every ${s.rotation_days}d` : 'no rotation'}{rotationDue(s.last_rotated ?? null, s.rotation_days ?? 99999) ? ' ⚠ due' : ''}</span></div>
            ))}
            {secrets.length === 0 && <div className="text-gray-500">SecretEntry key unique/encrypted_value AES-256-GCM/category/rotation_days/last_rotated. encryptSecret/decryptSecret roundtrip verified in tests; storeSecret upserts by key. In prod values live in KMS/HSM — Session 3 HMAC signing + Step 170 FutureCryptography reuse the same key discipline.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h3 className="font-semibold">Encryption Keys — {keys.length}</h3>
          <form onSubmit={createKey} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={keyName} onChange={e => setKeyName(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Create Key</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-24 overflow-auto">
            {keys.map((k: any) => (
              <div key={k.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{k.name} — {k.algorithm}</span><span className="text-gray-500">{k.key_type} • v{k.version} • {k.status}</span></div>
            ))}
            {keys.length === 0 && <div className="text-gray-500">EncryptionKey name unique/algorithm/key_type symmetric|asymmetric|signing/status ACTIVE|INACTIVE|RETIRED|COMPROMISED/version — rotation bumps version + rotated_at.</div>}
          </div>
          <h4 className="font-semibold text-sm mt-3">Certificates — {certificates.length}</h4>
          <form onSubmit={createCert} className="flex gap-2 mt-2 flex-wrap">
            <input className="border rounded p-2 flex-1" value={certName} onChange={e => setCertName(e.target.value)} required />
            <input className="border rounded p-2" type="date" value={certExpiry} onChange={e => setCertExpiry(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Add</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-24 overflow-auto">
            {certificates.map((c: any) => (
              <div key={c.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{c.name} — {c.subject ?? '—'}</span><span className={`font-medium ${certificateStatus(c.expires_at ?? null) === 'EXPIRING' ? 'text-amber-600' : certificateStatus(c.expires_at ?? null) === 'EXPIRED' ? 'text-red-600' : 'text-green-600'}`}>{certificateStatus(c.expires_at ?? null)}</span></div>
            ))}
            {certificates.length === 0 && <div className="text-gray-500">CertificateEntry name/fingerprint/expires_at/status VALID|EXPIRING|EXPIRED|REVOKED — auto-renewal job via RotationPolicy (next_rotation scheduling on BullMQ).</div>}
          </div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Rotation Policies — {policies.length}</h4>
        <div className="mt-2 text-xs space-y-1 max-h-24 overflow-auto">
          {policies.map((p: any) => (
            <div key={p.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{p.target} — every {p.rotation_days}d</span><span className="text-gray-500">next {p.next_rotation ? new Date(p.next_rotation).toLocaleDateString() : '—'} • {p.is_active ? 'active' : 'inactive'}</span></div>
          ))}
          {policies.length === 0 && <div className="text-gray-500">RotationPolicy target unique/rotation_days/last_rotated/next_rotation. rotationDue(lastRotated, days) + policyCompliant gate auto-rotation; API keys via generateApiKey prefix+secret — POST /secrets/rotation-policies.</div>}
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
