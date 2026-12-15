'use client';

import { FormEvent, useState } from 'react';
import api from '@/lib/api';

type Verification = { verified: boolean; status: string; productName?: string; checkedAt: string };

function PublicLicenseVerification() {
  const [key, setKey] = useState('');
  const [result, setResult] = useState<Verification | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    const submitted = key;
    setKey('');
    try {
      const response = await api.post('/licensing/public/verify', { key: submitted });
      setResult(response.data?.data as Verification);
    } catch (cause: any) {
      setError(cause?.response?.data?.error?.message || 'Verification is temporarily unavailable. Try again later.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-10">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-primary-700">Windels Marketplace Community</p>
        <h1 className="mt-2 text-3xl font-black text-slate-900">License verification</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Check whether a WMPC software license is currently valid. We do not display the license key, account holder, activation targets, or purchase history.</p>
      </header>
      <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label htmlFor="license-key" className="block text-sm font-semibold text-slate-800">License key</label>
        <input
          id="license-key"
          name="license-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          maxLength={128}
          required
          value={key}
          onChange={(event) => setKey(event.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
          placeholder="Enter the license key"
        />
        <p className="text-xs text-slate-500">The key is sent securely for verification and cleared from this form after submission. Never share it publicly.</p>
        <button type="submit" disabled={busy || !key.trim()} className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {busy ? 'Checking…' : 'Verify license'}
        </button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
      {result && (
        <section aria-live="polite" className={`rounded-xl border p-5 ${result.verified ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
          <h2 className="font-bold text-slate-900">{result.verified ? 'License verified' : 'License not verified'}</h2>
          <p className="mt-2 text-sm text-slate-700">Status: <strong>{result.status.replaceAll('_', ' ')}</strong></p>
          {result.productName && <p className="mt-1 text-sm text-slate-700">Product: {result.productName}</p>}
          <p className="mt-2 text-xs text-slate-500">Checked {new Date(result.checkedAt).toLocaleString()}</p>
        </section>
      )}
    </main>
  );
}

export default function LicenseVerificationPage() {
  return <PublicLicenseVerification />;
}
