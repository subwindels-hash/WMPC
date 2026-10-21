'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import api, { AUTH_SESSION_CLEARED_EVENT, getAccessToken } from '@/lib/api';

interface KeyRecord { id: number; name: string; key_prefix: string; scopes: string[]; is_active: boolean }
// Do not keep server-only fields (including key_hash) in component state.
const publicKeyRecord = (key: KeyRecord): KeyRecord => ({ id: key.id, name: key.name, key_prefix: key.key_prefix, scopes: key.scopes, is_active: key.is_active });

export default function DeveloperPortal() {
  const [keys, setKeys] = useState<KeyRecord[]>([]);
  const [keyName, setKeyName] = useState('');
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const clear = () => { setAuthenticated(false); setKeys([]); setRawKey(null); };
    window.addEventListener(AUTH_SESSION_CLEARED_EVENT, clear);
    if (getAccessToken()) {
      setAuthenticated(true);
      api.get('/developer/api-keys').then(({ data }) => {
        if (active && getAccessToken()) setKeys((data.data as KeyRecord[]).map(publicKeyRecord));
      }).catch(() => { if (active) setError('Unable to load API keys. Sign in again or contact support.'); });
    }
    return () => { active = false; window.removeEventListener(AUTH_SESSION_CLEARED_EVENT, clear); };
  }, []);

  async function createKey(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setRawKey(null);
    try {
      const { data } = await api.post('/developer/api-keys', { name: keyName.trim(), scopes: [] });
      if (!getAccessToken()) return;
      const result = data.data as { apiKey: KeyRecord; rawKey: string };
      if (!result.apiKey || typeof result.rawKey !== 'string') throw new Error('Unexpected response');
      setKeys((current) => [publicKeyRecord(result.apiKey), ...current]);
      setRawKey(result.rawKey); setKeyName('');
    } catch { setError('Unable to create a key. Check your session and try again.'); }
    finally { setBusy(false); }
  }
  async function revokeKey(id: number) {
    setBusy(true); setError(''); setRawKey(null);
    try {
      await api.delete(`/developer/api-keys/${id}`);
      if (getAccessToken()) setKeys((current) => current.map((key) => key.id === id ? { ...key, is_active: false } : key));
    } catch { setError('Unable to revoke the key. Check your session and try again.'); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-xl border border-slate-300 bg-white p-4 sm:p-6" aria-labelledby="developer-workspace-heading">
    <h3 id="developer-workspace-heading" className="text-lg font-bold">Developer workspace</h3>
    <p className="text-sm leading-6">Start with the <Link href="/developer/api" className="font-semibold underline">API Documentation</Link> for the reviewed REST v1 contract. This workspace manages your key records. Creating a key does not make it a supported credential for the documented JWT-protected endpoints. Scopes are stored metadata; do not assume this grants access to products, orders or payments.</p>
    {!authenticated ? <p className="text-sm"><Link href="/login" className="font-semibold underline">Sign in</Link> to manage your own keys.</p> : <>
      <form onSubmit={createKey} className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm font-semibold">API key label<input className="mt-2 block w-full rounded border border-slate-400 p-3 font-normal" placeholder="Integration label" value={keyName} onChange={(event) => setKeyName(event.target.value)} required /></label>
        <button type="submit" disabled={busy || !keyName.trim()} className="rounded bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">Create key record</button>
      </form>
      {rawKey && <div className="space-y-3 rounded border border-amber-400 bg-amber-50 p-4" role="status">
        <p className="text-sm font-bold">Save this key securely now. It is shown only for this creation response.</p>
        <code className="block break-all text-sm">{rawKey}</code>
        <p className="text-sm">It is held only in this page’s memory, not browser storage. Dismiss it before sharing your screen. If lost, revoke the record and create a new one.</p>
        <button type="button" className="rounded border border-slate-500 px-3 py-2 text-sm font-semibold" onClick={() => setRawKey(null)}>Dismiss secret</button>
      </div>}
      <h4 className="font-semibold">Your API keys ({keys.length})</h4>
      <ul className="space-y-2">{keys.map((key) => <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 p-3 text-sm">
        <div className="min-w-0 break-all"><strong>{key.name}</strong> · {key.key_prefix}… · {key.is_active ? 'Active' : 'Revoked'}<p className="mt-1 text-xs text-slate-600">Recorded scopes: {key.scopes?.join(', ') || 'none'}</p></div>
        {key.is_active && <button type="button" disabled={busy} onClick={() => revokeKey(key.id)} className="rounded border border-slate-400 px-3 py-2 font-semibold disabled:opacity-50" aria-label={`Revoke ${key.name}`}>Revoke</button>}
      </li>)}</ul>
      {!keys.length && <p className="text-sm text-slate-600">No key records loaded.</p>}
    </>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    <p className="text-sm text-slate-600">No downloadable SDK catalogue, OAuth grant flow or general outbound webhook delivery contract is offered by this workspace. <Link href="/support" className="underline">Contact support</Link> to discuss an integration.</p>
  </section>;
}
