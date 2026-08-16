'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 182 pure helpers (mirror of backend/src/services/digitalIdentity.service.ts)
function credentialStatus(status: string, expiresAt: string | null) {
  if (status === 'REVOKED') return 'REVOKED';
  if (expiresAt && new Date(expiresAt) < new Date()) return 'EXPIRED';
  return ['VALID', 'ISSUED', 'VERIFIED'].includes(status) ? 'VALID' : 'REVOKED';
}
function verifyProof(proof: Record<string, unknown>, expected: Record<string, unknown>) {
  const reasons = Object.entries(expected).filter(([k, v]) => proof[k] !== v).map(([k]) => `proof.${k} mismatch`);
  return { valid: reasons.length === 0, reasons };
}
function trustChainScore(chain: Array<{ depth: number; trust_score: number }>) {
  if (!chain.length) return { score: 0, valid: false };
  const score = Math.round(chain.reduce((a, c) => a + Number(c.trust_score) * Math.pow(0.9, c.depth), 0) / Math.max(1, chain.length));
  return { score: Math.max(0, Math.min(100, score)), valid: chain.every(c => Number(c.trust_score) >= 50) };
}

export default function DigitalIdentityCenter() {
  const [identities, setIdentities] = useState<any[]>([]);
  const [credentials, setCredentials] = useState<any[]>([]);
  const [vcs, setVcs] = useState<any[]>([]);
  const [userId, setUserId] = useState('1');
  const [did, setDid] = useState('did:wmpc:sha256:1a2b3c4d5e6f7a8b9c0d');
  const [identityId, setIdentityId] = useState('1');
  const [credType, setCredType] = useState('certificate');
  const [issuer, setIssuer] = useState('WINDELS CA');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/commerce-os/identities`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setIdentities(d.data ?? [])).catch(() => {});
  }, []);

  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/digital-identity/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  const createIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/commerce-os/identities`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ userId: parseInt(userId), did }),
    });
    if (res.ok) { const d = await res.json(); setIdentities([d.data, ...identities]); setMsg(`DID created for user ${userId}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const addCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('credentials', { identityId: parseInt(identityId), credentialType: credType, issuer, subject: `user_${userId}` });
    if (d) { setCredentials([d, ...credentials]); setMsg(`${credType} credential added`); setTimeout(() => setMsg(''), 4000); }
  };

  const issueVc = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('verifiable-credentials', { holderUserId: parseInt(userId), type: 'TradeCertificate', issuer, proof: { signature: 'sig_v1', algorithm: 'Dilithium' } });
    if (d) { setVcs([d, ...vcs]); setMsg(`Verifiable credential issued (revocation ${d.revocation_id})`); setTimeout(() => setMsg(''), 4000); }
  };

  const status = credentialStatus('VALID', null);
  const proof = verifyProof({ signature: 'sig_v1', algorithm: 'Dilithium' }, { signature: 'sig_v1', algorithm: 'Dilithium' });
  const chain = trustChainScore([{ depth: 0, trust_score: 90 }, { depth: 1, trust_score: 80 }, { depth: 2, trust_score: 70 }]);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Digital Identities (DID) — {identities.length}</h3>
          <form onSubmit={createIdentity} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={userId} onChange={e => setUserId(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={did} onChange={e => setDid(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Create DID</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {identities.map((i: any) => (
              <div key={i.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{i.did}</span><span className="text-gray-500">user {i.user_id} • {i.verification_level}{i.wallet_address ? ' • wallet linked' : ''}</span></div>
            ))}
            {identities.length === 0 && <div className="text-gray-500">DigitalIdentity user_id/did unique/wallet_address/verification_level BASIC|VERIFIED|PREMIUM/credentials JSON — DID readiness (did:wmpc:…) + credential wallet. generateDid pure helper mints hashed DIDs.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h3 className="font-semibold">Verifiable Credentials — {vcs.length}</h3>
          <form onSubmit={issueVc} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={userId} onChange={e => setUserId(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={issuer} onChange={e => setIssuer(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Issue VC</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {vcs.map((v: any) => (
              <div key={v.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{v.type} — {v.issuer}</span><span className="text-gray-500">{v.status} • {v.revocation_id}</span></div>
            ))}
            {vcs.length === 0 && <div className="text-gray-500">VerifiableCredential holder_user_id/type/issuer/revocation_id unique/proof JSON/status ISSUED→VERIFIED→REVOKED. Proof verification: {proof.valid ? '✓ valid' : '✗ invalid'} — verifyCredentialProof compares proof fields. Expiry: {status} (credentialStatus).</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Digital Credentials (wallet-held)</h4>
          <form onSubmit={addCredential} className="flex gap-1 mt-2 flex-wrap text-xs">
            <input className="border rounded p-2 w-16" value={identityId} onChange={e => setIdentityId(e.target.value)} title="identity id" required />
            <select className="border rounded p-2" value={credType} onChange={e => setCredType(e.target.value)}>{['passport','license','certificate','membership','badge'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Add</button>
          </form>
          <div className="mt-1 text-xs space-y-1 max-h-24 overflow-auto">
            {credentials.map((c: any) => <div key={c.id} className="p-1.5 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{c.credential_type} — {c.issuer}</span><span className="text-gray-500">{c.status}</span></div>)}
            {credentials.length === 0 && <div className="text-gray-500">DigitalCredential identity_id/credential_type/issuer/subject/status VALID|REVOKED|EXPIRED. CredentialWallet user_id unique/items; walletScopes totals valid/expiring.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Trust Chains (verifiable trust)</h4>
          <div className="text-xs mt-2">Root → issuer → subject at depths 0-2 (90/80/70) → <b>{chain.score}/100</b> — {chain.valid ? 'valid ✓' : 'invalid'}</div>
          <div className="text-gray-500 text-xs mt-1">trustChainScore decays trust by 0.9^depth; identity federation links Step 177 verification results + Step 167 certificates — one credential system.</div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">API Surface</h4>
          <div className="text-xs mt-2">POST /digital-identity/credentials|verifiable-credentials|wallets|trust-chains; existing /commerce-os/identities|credentials. Revocation: POST /verifiable-credentials/:id/revoke. Reuses Step 177 verification + Step 167 certificate logic — no second identity stack.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
