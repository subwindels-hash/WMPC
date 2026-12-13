import Compatibility, { type Matrix } from '@/components/licensing/Compatibility';
import { Badge, card, date, human, muted, secondary } from '@/components/licensing/shared';

export type ReleaseSummary = {
  purchasedVersion: string | null;
  version: string | null;
  newer: boolean;
  kind: 'SECURITY' | 'FEATURE' | 'BUGFIX' | null;
  publishedAt: string | null;
  compatibility: Matrix | null;
  minimumVersion: string | null;
  summary: string | null;
  coverage: 'NOT_INCLUDED' | 'EXPIRED' | 'LIFETIME' | 'FINITE' | 'SCHEDULED';
  endsAt: string | null;
};

export default function UpdateCard({
  unit,
  release,
  open,
}: {
  unit: { productName: string; orderNumber: string | null; plan: string; keySuffix: string; status: string };
  release: ReleaseSummary;
  open: () => void;
}) {
  const held = ['REVOKED', 'SUSPENDED'].includes(unit.status);
  const coverage =
    release.coverage === 'FINITE'
      ? `Until ${date(release.endsAt)}`
      : release.coverage === 'EXPIRED'
        ? `Expired ${date(release.endsAt)}`
        : human(release.coverage);
  return (
    <article className={`${card} space-y-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{unit.productName}</h2>
          <p className={muted}>
            {unit.plan} · {unit.orderNumber ?? 'License issued to another payer'} · ••••-{unit.keySuffix}
          </p>
        </div>
        {held ? (
          <Badge value={unit.status} />
        ) : (
          release.newer && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${release.kind === 'SECURITY' ? 'bg-amber-100 text-amber-900' : 'bg-blue-50 text-blue-800'}`}
            >
              {release.kind === 'SECURITY' ? 'Security update' : 'Newer release'}
            </span>
          )
        )}
      </div>
      <dl className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
        <div>
          <dt className={muted}>Purchased version</dt>
          <dd className="font-semibold">{release.purchasedVersion || 'Not recorded'}</dd>
        </div>
        <div>
          <dt className={muted}>Latest stable</dt>
          <dd className="font-semibold">{release.version || 'No release'}</dd>
        </div>
        <div>
          <dt className={muted}>Update period</dt>
          <dd className="font-semibold">{coverage}</dd>
        </div>
      </dl>
      {release.version && (
        <div className="space-y-1 text-sm">
          <p className="font-semibold">
            {human(release.kind!)} · {date(release.publishedAt)}
          </p>
          <p className="line-clamp-3 whitespace-pre-wrap text-slate-700">{release.summary}</p>
          <Compatibility version={release.version} matrix={release.compatibility} />
          {release.minimumVersion && (
            <p className={muted}>Requires an installed version of {release.minimumVersion} or later.</p>
          )}
        </div>
      )}
      {held && <p className={muted}>Downloads are on hold. Contact Windels about this license.</p>}
      <button className={secondary} onClick={open}>
        Review releases & downloads →
      </button>
    </article>
  );
}
