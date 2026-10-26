'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api, { getAccessToken } from '@/lib/api';
import Loading from '@/components/ui/Loading';
import toast from 'react-hot-toast';
import { formatNaira } from '@/lib/constants';
import { securityServiceTypeName } from '@/lib/securityHire';

/**
 * Customer hub for Private Security Hire: requests with received quotes,
 * and booked assignments with the completion/cancel/dispute controls.
 * Payment happens on the linked WMPC order (existing checkout/escrow).
 */

interface Quote {
  id: number; vendorId: number; totalPrice: number; depositAmount: number; currency: string;
  personnelCount: number; terms: string | null; cancellationPolicy: string | null; notes: string | null;
  validUntil: string | null; status: string;
}
interface MyRequest {
  id: number; title: string; serviceType: string; status: string; personnelCount: number;
  startsAt: string; endsAt: string; location: { city: string | null; area: string | null; exactAddress: string | null };
  quotes?: Quote[];
}
interface MyAssignment {
  id: number; orderId: number; orderNumber: string | null; orderStatus: string | null; orderUrl: string;
  vendorId: number; serviceType: string; status: string; agreedPrice: number; depositAmount: number; currency: string;
  personnelCount: number; startsAt: string; endsAt: string; title: string;
  location: { city: string | null; exactAddress: string | null; exactAddressRestricted: boolean };
  completionClaimedAt: string | null;
}

function errorMessage(error: unknown, fallback: string): string {
  return (error as { response?: { data?: { error?: { message?: string }; message?: string } } })?.response?.data?.error?.message
    ?? (error as { response?: { data?: { message?: string } } })?.response?.data?.message
    ?? fallback;
}

export default function MySecurityHiresPage() {
  const signedIn = Boolean(getAccessToken());
  const [requests, setRequests] = useState<MyRequest[]>([]);
  const [assignments, setAssignments] = useState<MyAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!signedIn) { setLoading(false); return; }
    setLoading(true);
    try {
      const [reqRes, asnRes] = await Promise.all([
        api.get('/private-security/requests/mine'),
        api.get('/private-security/assignments/mine'),
      ]);
      setRequests(reqRes.data?.data ?? []);
      // Customers see assignments where they are the customer; the same
      // endpoint serves vendors on their dashboard. Filter defensively by
      // keeping all returned rows (server already scopes by role).
      setAssignments(asnRes.data?.data ?? []);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load your security hires'));
    } finally {
      setLoading(false);
    }
  }, [signedIn]);

  useEffect(() => { void load(); }, [load]);

  async function act(key: string, fn: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      toast.success(success);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, 'Action failed'));
    } finally {
      setBusy(null);
    }
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          <h1 className="text-xl font-extrabold text-slate-900">My security hires</h1>
          <p className="mt-2">Sign in to see your requests, quotes and assignments.</p>
          <Link href={`/login?next=${encodeURIComponent('/services/private-security/my')}`} className="mt-4 inline-flex rounded-lg bg-primary-700 px-4 py-2 font-bold text-white">Sign in</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">My security hires</h1>
          <p className="mt-1 text-sm text-slate-600">Quotes, bookings and completion confirmations for Private Security Hire.</p>
        </div>
        <Link href="/services/private-security/request" className="inline-flex min-h-10 items-center rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white">New request</Link>
      </div>

      {loading ? <div className="mt-8 flex justify-center"><Loading text="Loading…" /></div> : (
        <>
          <section aria-labelledby="my-assignments-heading" className="mt-8">
            <h2 id="my-assignments-heading" className="text-lg font-extrabold text-slate-900">Assignments</h2>
            {assignments.length ? assignments.map((a) => (
              <article key={a.id} className="mt-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900">{a.title}</h3>
                    <p className="text-xs text-slate-500">
                      {securityServiceTypeName(a.serviceType)} · {a.personnelCount} personnel · {new Date(a.startsAt).toLocaleString()} → {new Date(a.endsAt).toLocaleString()}
                    </p>
                    <p className="text-xs text-slate-500">
                      Status: <strong className="text-slate-800">{a.status}</strong> · Order {a.orderNumber ?? `#${a.orderId}`} ({a.orderStatus ?? '—'}) · {formatNaira(a.agreedPrice)}
                      {a.depositAmount > 0 ? ` · provider deposit terms ${formatNaira(a.depositAmount)}` : ''}
                    </p>
                    {a.location.exactAddress && <p className="text-xs text-slate-500">📍 {a.location.exactAddress}</p>}
                    {a.completionClaimedAt && a.status === 'COMPLETION_CLAIMED' && (
                      <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">The provider says this assignment is complete. Confirm only if the service was fully delivered — confirmation releases the escrowed payment.</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <Link href={a.orderUrl} className="rounded-md border border-slate-300 px-3 py-1.5 font-semibold">Order & payment</Link>
                    <Link href={`/services/providers/${a.vendorId}`} className="rounded-md border border-slate-300 px-3 py-1.5 font-semibold">Provider</Link>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {(a.status === 'COMPLETION_CLAIMED' || a.status === 'IN_PROGRESS') && (
                    <button type="button" disabled={busy === `confirm-${a.id}`} onClick={() => act(`confirm-${a.id}`, () => api.post(`/private-security/assignments/${a.id}/confirm-completion`, {}), 'Completion confirmed — payout now follows WMPC policy')} className="rounded-md bg-emerald-600 px-3 py-1.5 font-bold text-white disabled:opacity-50">
                      Confirm completion (releases escrow)
                    </button>
                  )}
                  {a.status === 'COMPLETION_CLAIMED' && (
                    <button type="button" disabled={busy === `reject-${a.id}`} onClick={() => {
                      const reason = window.prompt('Why is this not complete?') ?? undefined;
                      if (reason !== undefined) void act(`reject-${a.id}`, () => api.post(`/private-security/assignments/${a.id}/reject-claim`, { reason }), 'Completion claim rejected');
                    }} className="rounded-md border border-slate-300 px-3 py-1.5 font-semibold">Not complete yet</button>
                  )}
                  {['PENDING_PAYMENT', 'CONFIRMED'].includes(a.status) && (
                    <button type="button" disabled={busy === `cancel-${a.id}`} onClick={() => {
                      const reason = window.prompt('Cancellation reason (optional)') ?? undefined;
                      if (reason !== undefined) void act(`cancel-${a.id}`, () => api.post(`/private-security/assignments/${a.id}/cancel`, { reason }), 'Assignment cancelled');
                    }} className="rounded-md border border-red-300 px-3 py-1.5 font-semibold text-red-700">Cancel assignment</button>
                  )}
                  {['CONFIRMED', 'IN_PROGRESS', 'COMPLETION_CLAIMED'].includes(a.status) && (
                    <button type="button" disabled={busy === `dispute-${a.id}`} onClick={() => {
                      const reason = window.prompt('What went wrong?');
                      if (reason) void act(`dispute-${a.id}`, () => api.post(`/private-security/assignments/${a.id}/dispute`, { reason }), 'Dispute opened — escrowed funds stay held');
                    }} className="rounded-md border border-amber-400 px-3 py-1.5 font-semibold text-amber-800">Open dispute</button>
                  )}
                  <button type="button" disabled={busy === `report-${a.id}`} onClick={() => {
                    const description = window.prompt('Report this provider (misconduct or safety concern):');
                    if (description) void act(`report-${a.id}`, () => api.post('/private-security/reports', { vendorId: a.vendorId, assignmentId: a.id, category: 'MISCONDUCT', description }), 'Report sent to the WMPC safety team');
                  }} className="rounded-md border border-slate-300 px-3 py-1.5 font-semibold">Report provider</button>
                </div>
              </article>
            )) : <p className="mt-3 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">No assignments yet. Accept a quote below to book.</p>}
          </section>

          <section aria-labelledby="my-requests-heading" className="mt-10">
            <h2 id="my-requests-heading" className="text-lg font-extrabold text-slate-900">Requests & quotes</h2>
            {requests.length ? requests.map((r) => (
              <article key={r.id} className="mt-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900">{r.title}</h3>
                    <p className="text-xs text-slate-500">{securityServiceTypeName(r.serviceType)} · {r.personnelCount} personnel · {new Date(r.startsAt).toLocaleString()} · {r.location.city ?? ''}{r.location.area ? ` (${r.location.area})` : ''}</p>
                    <p className="text-xs text-slate-500">Status: <strong className="text-slate-800">{r.status}</strong> · {(r.quotes ?? []).length} quote(s)</p>
                  </div>
                  {r.status === 'OPEN' && (
                    <button type="button" disabled={busy === `cancel-req-${r.id}`} onClick={() => act(`cancel-req-${r.id}`, () => api.post(`/private-security/requests/${r.id}/cancel`, {}), 'Request cancelled')} className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700">Cancel request</button>
                  )}
                </div>
                {(r.quotes ?? []).map((q) => (
                  <div key={q.id} className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <strong className="text-slate-900">{formatNaira(q.totalPrice)} {q.currency} · {q.personnelCount} personnel</strong>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600">{q.status}</span>
                    </div>
                    {q.depositAmount > 0 && <p className="mt-1 text-xs text-slate-600">Provider deposit terms: {formatNaira(q.depositAmount)} (the full amount is escrow-protected until you confirm completion).</p>}
                    {q.terms && <p className="mt-1 text-xs text-slate-600">Terms: {q.terms}</p>}
                    {q.cancellationPolicy && <p className="mt-1 text-xs text-slate-600">Cancellation: {q.cancellationPolicy}</p>}
                    {q.notes && <p className="mt-1 text-xs text-slate-600">{q.notes}</p>}
                    {q.validUntil && <p className="mt-1 text-xs text-slate-500">Quote valid until {new Date(q.validUntil).toLocaleString()}</p>}
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      <Link href={`/services/providers/${q.vendorId}`} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold">Provider profile & credentials</Link>
                      {q.status === 'PENDING' && r.status === 'OPEN' && (
                        <>
                          <button type="button" disabled={busy === `accept-${q.id}`} onClick={() => act(`accept-${q.id}`, () => api.post(`/private-security/quotes/${q.id}/accept`, {}), 'Quote accepted — complete payment on the order to confirm')} className="rounded-md bg-primary-700 px-3 py-1.5 font-bold text-white disabled:opacity-50">Accept & book</button>
                          <button type="button" disabled={busy === `reject-q-${q.id}`} onClick={() => act(`reject-q-${q.id}`, () => api.post(`/private-security/quotes/${q.id}/reject`, {}), 'Quote rejected')} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold">Reject</button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </article>
            )) : <p className="mt-3 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">No requests yet.</p>}
          </section>
        </>
      )}
    </main>
  );
}
