'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  fetchGovReceipt,
  formatGovDateTime,
  formatGovPaymentAmount,
  isReceiptUnavailableError,
  isUnauthenticatedError,
  resendGovReceipt,
  type GovReceipt,
} from '@/lib/governmentServices';

type LoadState = 'loading' | 'ready' | 'unauthenticated' | 'unavailable' | 'notfound' | 'error';

function deliveryLine(receipt: GovReceipt): string {
  const delivery = receipt.delivery;
  if (!delivery) return 'No email delivery has been queued for this receipt.';
  if (delivery.status === 'SENT') {
    return `Receipt emailed${delivery.recipientEmail ? ` to ${delivery.recipientEmail}` : ''}${
      delivery.sentAt ? ` on ${formatGovDateTime(delivery.sentAt)}` : ''
    }.`;
  }
  if (delivery.status === 'FAILED') {
    return 'The receipt email could not be delivered. You can resend it below.';
  }
  return 'Receipt email is queued.';
}

export default function GovernmentPaymentReceiptClient() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [receipt, setReceipt] = useState<GovReceipt | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [resending, setResending] = useState(false);
  const [resendFailed, setResendFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!Number.isInteger(id) || id < 1) {
      setState('notfound');
      return;
    }
    fetchGovReceipt(id)
      .then((data) => {
        if (cancelled) return;
        setReceipt(data);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (isUnauthenticatedError(error)) setState('unauthenticated');
        else if (isReceiptUnavailableError(error)) setState('unavailable');
        else if (
          typeof error === 'object' &&
          error !== null &&
          (error as { response?: { status?: unknown } }).response?.status === 404
        ) {
          setState('notfound');
        } else {
          setState('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleResend() {
    setResending(true);
    setResendFailed(false);
    try {
      const updated = await resendGovReceipt(id);
      setReceipt(updated);
    } catch {
      setResendFailed(true);
    } finally {
      setResending(false);
    }
  }

  const backLink = (
    <Link href="/services/government/payments" className="text-sm font-semibold text-emerald-800 underline">
      ← My government payments
    </Link>
  );

  if (state === 'loading') {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <p className="text-sm text-slate-500" role="status">
          Loading receipt…
        </p>
      </div>
    );
  }

  if (state === 'unauthenticated') {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        {backLink}
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center" role="alert">
          <h1 className="text-lg font-semibold text-slate-800">Sign in to view this receipt</h1>
          <p className="mt-2 text-sm text-slate-600">Receipts are private to the payer account.</p>
          <Link
            href={`/login?redirect=%2Fservices%2Fgovernment%2Fpayments%2F${id}%2Freceipt`}
            className="mt-4 inline-block text-sm font-bold text-emerald-800 underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (state === 'unavailable') {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        {backLink}
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center" role="alert">
          <h1 className="text-lg font-semibold text-slate-800">Receipt not available yet</h1>
          <p className="mt-2 text-sm text-slate-600">
            A WMPC receipt is issued only after the payment is confirmed paid by the provider. This
            payment has not reached that state.
          </p>
        </div>
      </div>
    );
  }

  if (state === 'notfound') {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        {backLink}
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center" role="alert">
          <h1 className="text-lg font-semibold text-slate-800">Receipt not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            This receipt could not be found under your account.
          </p>
        </div>
      </div>
    );
  }

  if (state === 'error' || !receipt) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        {backLink}
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900" role="alert">
          We could not load this receipt right now. Please try again shortly.
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      {backLink}

      <header className="mt-4">
        <p className="mb-2 text-sm font-semibold text-emerald-800">WMPC payment confirmation</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Receipt {receipt.receiptNumber}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">{receipt.statement}</p>
        <p className="mt-2 max-w-3xl rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="note">
          {receipt.agencyStatement}
        </p>
      </header>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm" aria-label="Receipt details">
        <dl className="divide-y divide-slate-100">
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-sm font-semibold text-slate-500">Amount paid</dt>
            <dd className="text-sm font-bold text-slate-900">{formatGovPaymentAmount(receipt.amount, receipt.currency)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-sm font-semibold text-slate-500">Agency</dt>
            <dd className="text-sm text-slate-800">{receipt.agencyName}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-sm font-semibold text-slate-500">Service</dt>
            <dd className="text-sm text-slate-800">{receipt.serviceName}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-sm font-semibold text-slate-500">Payer</dt>
            <dd className="text-sm text-slate-800">
              {receipt.payer.name}
              {receipt.payer.email ? <span className="text-slate-500"> · {receipt.payer.email}</span> : null}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-sm font-semibold text-slate-500">Payment reference (RRR)</dt>
            <dd className="font-mono text-sm text-slate-800">{receipt.reference ?? 'Not issued'}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-sm font-semibold text-slate-500">Official agency receipt reference</dt>
            <dd className="text-sm text-slate-800">
              {receipt.agencyReceipt.available && receipt.agencyReceipt.reference
                ? receipt.agencyReceipt.reference
                : 'None supplied by the provider — WMPC does not issue agency receipts.'}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-sm font-semibold text-slate-500">Paid at</dt>
            <dd className="text-sm text-slate-800">{formatGovDateTime(receipt.paidAt)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-sm font-semibold text-slate-500">Receipt issued at</dt>
            <dd className="text-sm text-slate-800">{formatGovDateTime(receipt.issuedAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Email delivery">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Email delivery</h2>
        <p className="mt-1 text-sm text-slate-700">{deliveryLine(receipt)}</p>
        {resendFailed ? (
          <p className="mt-2 text-sm text-red-700" role="alert">
            Resending failed. Please try again shortly.
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={resending}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {resending ? 'Sending…' : 'Resend receipt email'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Print receipt
          </button>
        </div>
      </section>
    </div>
  );
}
