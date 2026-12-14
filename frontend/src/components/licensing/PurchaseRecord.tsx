import { AgreementText, type Agreement } from './AgreementText';
import { TermsView } from './Offer';
import type { Terms } from './terms';

export type PurchaseEvidence = { revision: number; units: number; terms: Terms } & (
  | { status: 'PERSONAL_V1'; agreement?: Agreement; acceptedAt: string; digest: string; statement: string }
  | { status: 'HISTORICAL' | 'REVIEW' }
);

export function PurchaseRecord({ record }: { record: PurchaseEvidence }) {
  return (
    <details className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
      <summary className="cursor-pointer font-semibold text-slate-900">
        Original purchase agreement · revision {record.revision}
      </summary>
      <div className="mt-3 space-y-3">
        <p>
          This covers {record.units} {record.units === 1 ? 'unit' : 'units'} before any later renewals or upgrades.
        </p>
        {record.status === 'PERSONAL_V1' ? (
          <div className="space-y-2 rounded-lg bg-white p-3">
            <p className="font-semibold text-emerald-800">
              Accepted <time dateTime={record.acceptedAt}>{new Date(record.acceptedAt).toUTCString()}</time>
            </p>
            <p>“{record.statement}”</p>
            <p className="text-xs text-slate-600">Receipt reference</p>
            <code className="block break-all text-xs">{record.digest}</code>
            {record.agreement ? <AgreementText agreement={record.agreement} archived /> : (
              <p>No separate text archive was saved with this receipt.</p>
            )}
          </div>
        ) : (
          <p className="rounded-lg bg-white p-3 text-slate-700">
            {record.status === 'HISTORICAL'
              ? 'These are the terms on file. No separate acceptance receipt was recorded.'
              : 'The receipt needs review. Contact Windels support for help.'}{' '}
            This does not change your rights.
          </p>
        )}
        <TermsView terms={record.terms} />
      </div>
    </details>
  );
}
