'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  fetchGovPaymentHistory,
  formatGovDateTime,
  formatGovPaymentAmount,
  govPaymentStatusLabel,
  isUnauthenticatedError,
  type GovHistoryPage,
  type GovPaymentStatus,
} from '@/lib/governmentServices';

const PAGE_LIMIT = 20;
const STATUS_OPTIONS: Array<{ value: GovPaymentStatus | ''; label: string }> = [
  { value: '', label: 'All payments' },
  { value: 'PAID', label: 'Paid' },
  { value: 'PENDING', label: 'Awaiting payment' },
  { value: 'CREATED', label: 'Created' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'FAILED', label: 'Failed' },
];

const STATUS_PILL: Record<GovPaymentStatus, string> = {
  PAID: 'bg-emerald-100 text-emerald-800',
  PENDING: 'bg-amber-100 text-amber-900',
  CREATED: 'bg-slate-200 text-slate-700',
  EXPIRED: 'bg-slate-200 text-slate-700',
  FAILED: 'bg-red-100 text-red-800',
};

export default function GovernmentPaymentHistoryClient() {
  const [status, setStatus] = useState<GovPaymentStatus | ''>('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<GovHistoryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchGovPaymentHistory({
      status: status === '' ? undefined : status,
      page,
      limit: PAGE_LIMIT,
    })
      .then((data) => {
        if (cancelled) return;
        setResult(data);
        setUnauthenticated(false);
        setFailed(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setResult(null);
        if (isUnauthenticatedError(error)) {
          setUnauthenticated(true);
          setFailed(false);
        } else {
          setFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status, page]);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/services/government" className="text-sm font-semibold text-emerald-800 underline">
        ← All government services
      </Link>

      <header className="mt-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My government payments</h1>
        <p className="mt-1 text-sm text-slate-600">
          Your government payment history on WMPC. Paid payments show their WMPC confirmation receipt —
          an official agency receipt is issued by the agency itself, never by WMPC.
        </p>
      </header>

      {unauthenticated ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center" role="alert">
          <h2 className="text-lg font-semibold text-slate-800">Sign in to see your payments</h2>
          <p className="mt-2 text-sm text-slate-600">
            Your payment history is private to your account. Sign in to view it.
          </p>
          <Link
            href="/login?redirect=%2Fservices%2Fgovernment%2Fpayments"
            className="mt-4 inline-block text-sm font-bold text-emerald-800 underline"
          >
            Sign in
          </Link>
        </div>
      ) : null}

      {failed ? (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900" role="alert">
          We could not load your payment history right now. Please try again shortly.
        </div>
      ) : null}

      {!unauthenticated && !failed ? (
        <>
          <div className="mt-6 flex items-center justify-between gap-3">
            <label className="text-sm font-semibold text-slate-700">
              Status{' '}
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as GovPaymentStatus | '');
                  setPage(1);
                }}
                className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-normal text-slate-800"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {result ? (
              <p className="text-sm text-slate-500">
                {result.total} payment{result.total === 1 ? '' : 's'}
              </p>
            ) : null}
          </div>

          {loading ? (
            <p className="mt-6 text-sm text-slate-500" role="status">
              Loading your payments…
            </p>
          ) : result && result.items.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center" role="status">
              <p className="text-sm text-slate-600">You have no government payments yet.</p>
              <Link href="/services/government" className="mt-3 inline-block text-sm font-bold text-emerald-800 underline">
                Browse government services
              </Link>
            </div>
          ) : result ? (
            <>
              <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
                {result.items.map((item) => (
                  <li key={item.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-bold text-slate-900">
                          {formatGovPaymentAmount(item.amount, item.currency)}
                        </p>
                        <p className="mt-0.5 text-[13px] text-slate-500">
                          {formatGovDateTime(item.createdAt)}
                          {item.paidAt ? ` · Paid ${formatGovDateTime(item.paidAt)}` : ''}
                        </p>
                        <p className="mt-0.5 text-[13px] text-slate-500">
                          Reference: <span className="font-mono">{item.reference ?? '—'}</span>
                        </p>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_PILL[item.status]}`}>
                        {govPaymentStatusLabel(item.status)}
                      </span>
                    </div>
                    {item.status === 'PAID' ? (
                      <p className="mt-2 text-[13px]">
                        <Link
                          href={`/services/government/payments/${item.id}/receipt`}
                          className="font-semibold text-emerald-800 underline"
                        >
                          {item.receipt
                            ? `WMPC receipt ${item.receipt.receiptNumber}`
                            : 'View WMPC receipt'}
                        </Link>
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>

              {result.totalPages > 1 ? (
                <div className="mt-4 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <p className="text-sm text-slate-500">
                    Page {result.page} of {result.totalPages}
                  </p>
                  <button
                    type="button"
                    disabled={page >= result.totalPages}
                    onClick={() => setPage((current) => Math.min(result.totalPages, current + 1))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
