'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';

type Eligibility = {
  status: string;
  requested_categories?: string[];
  allowed_categories?: string[];
  review_note?: string | null;
};

type Props = {
  category?: string;
  species?: string;
  onApprovalChange: (approved: boolean) => void;
};

function apiErrorMessage(error: unknown): string {
  const responseMessage = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
  return responseMessage || (error instanceof Error ? error.message : '') || 'Animal seller status could not be loaded.';
}

export default function AnimalSellerEligibilityPanel({ category, species, onApprovalChange }: Props) {
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [success, setSuccess] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get('/animal-marketplace/sellers/me')
      .then(({ data }) => {
        if (!active) return;
        const status = data?.data as Eligibility | undefined;
        if (!status || typeof status.status !== 'string') {
          setError('The seller eligibility response was invalid.');
          onApprovalChange(false);
          return;
        }
        setEligibility(status);
        onApprovalChange(status.status === 'APPROVED');
      })
      .catch((requestError) => {
        if (!active) return;
        setError(apiErrorMessage(requestError));
        onApprovalChange(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [retryKey, onApprovalChange]);

  const apply = async () => {
    if (!category || submitting) return;
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const response = await api.post('/animal-marketplace/sellers/apply', {
        categories: [category],
        applicationData: {
          source: 'typed-product-builder',
          species: species?.trim() || undefined,
          note: note.trim() || undefined,
        },
      });
      const updated = response.data?.data as Eligibility | undefined;
      if (!updated || typeof updated.status !== 'string') {
        throw new Error('The seller application response was invalid.');
      }
      setEligibility(updated);
      onApprovalChange(updated.status === 'APPROVED');
      setSuccess('Application submitted. Animal listings remain unavailable until an administrator approves the application.');
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const status = eligibility?.status;
  const mayApply = status === 'NOT_APPLIED' || status === 'REJECTED';

  return (
    <section className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/20" aria-labelledby="animal-eligibility-title">
      <div>
        <h3 id="animal-eligibility-title" className="font-semibold">Animal seller eligibility</h3>
        <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">Animal listings require seller approval and are checked against the current platform policy before publication.</p>
      </div>

      {loading && <div role="status" className="text-sm text-gray-600">Checking seller eligibility…</div>}
      {!loading && error && (
        <div className="space-y-2">
          <div role="alert" className="text-sm text-red-700">{error}</div>
          <button type="button" onClick={() => setRetryKey((key) => key + 1)} className="rounded border px-3 py-1.5 text-sm font-medium">Retry eligibility check</button>
        </div>
      )}
      {!loading && !error && status === 'APPROVED' && (
        <div role="status" className="text-sm font-medium text-green-800">Approved to sell animals. Each listing is still subject to category, documentation and publication policy.</div>
      )}
      {!loading && !error && (status === 'PENDING' || status === 'UNDER_REVIEW') && (
        <div role="status" className="text-sm text-amber-900">Your application is {status === 'PENDING' ? 'pending review' : 'under review'}. You can create an animal listing after approval.</div>
      )}
      {!loading && !error && mayApply && (
        <div className="space-y-2">
          <p className="text-sm text-gray-700">{status === 'REJECTED' ? 'Your previous application was not approved. You may submit a revised application.' : 'Submit an application for the selected animal category before creating a listing.'}</p>
          {eligibility?.review_note && <p className="rounded bg-white/70 p-2 text-sm text-gray-700">Review note: {eligibility.review_note}</p>}
          <label className="block space-y-1 text-sm">
            <span>Application note (optional)</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={3} className="w-full rounded border p-2" placeholder="Add relevant licensing, business or animal-welfare details for the reviewer." />
          </label>
          <button type="button" onClick={() => void apply()} disabled={!category || submitting} className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {submitting ? 'Submitting application…' : 'Apply to sell this animal category'}
          </button>
          {!category && <p className="text-xs text-gray-600">Select an animal category in the form first.</p>}
        </div>
      )}
      {!loading && !error && (status === 'SUSPENDED' || status === 'RESTRICTED') && (
        <div role="alert" className="text-sm text-red-800">Your animal seller account is {status.toLowerCase()}. New applications are disabled; contact platform support.</div>
      )}
      {!loading && !error && success && <div role="status" className="text-sm text-green-800">{success}</div>}
    </section>
  );
}
