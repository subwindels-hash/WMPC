'use client';

import { useState } from 'react';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';

export default function EmailVerificationRequiredPage() {
  const { logout, user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [changeOpen, setChangeOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');

  async function resend() {
    setBusy(true); setMessage(''); setError('');
    try {
      const response = await api.post('/auth/verify-email/resend');
      setMessage(response.data?.data?.message || 'If this account still needs verification, a new link has been sent.');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Unable to send a verification email right now. Please try again later.');
    } finally { setBusy(false); }
  }

  async function changeEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(''); setError('');
    try {
      const response = await api.post('/auth/verify-email/change-email', { email, currentPassword });
      setMessage(response.data?.data?.message || 'Check your new email address for the verification link.');
      setChangeOpen(false); setCurrentPassword('');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Unable to update the address. Check your password and try again.');
    } finally { setBusy(false); }
  }

  async function signOut() {
    await logout();
    window.location.assign('/login');
  }

  return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
    <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-orange-800">WMPC account security</p>
      <h1 className="mt-3 text-3xl font-black text-slate-900">Verify Your Email Address</h1>
      <p className="mt-4 text-sm leading-6 text-slate-600">Your account has been created successfully, but your email address has not yet been verified. Please check your inbox and click the verification link to unlock your dashboard.</p>
      {user?.email && <p className="mt-3 text-sm font-semibold text-slate-800">Use the verification link sent to {user.email}. If it hasn’t arrived, check spam or request a resend.</p>}
      <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">Your account will be automatically deleted if your email address is not verified within five days of registration.</p>
      {message && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button disabled={busy} onClick={resend} className="rounded-lg bg-orange-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Sending…' : 'Resend verification email'}</button>
        <button type="button" onClick={() => setChangeOpen(open => !open)} className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50">Change email address</button>
      </div>
      {changeOpen && <form onSubmit={changeEmail} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <label className="grid gap-1 text-sm font-semibold text-slate-800">New email address<input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <label className="grid gap-1 text-sm font-semibold text-slate-800">Current password<input required type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
        <button disabled={busy} className="w-fit rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">Update and send verification link</button>
      </form>}
      <button onClick={signOut} className="mt-5 text-sm font-semibold text-slate-600 underline">Sign out</button>
    </section>
  </main>;
}
