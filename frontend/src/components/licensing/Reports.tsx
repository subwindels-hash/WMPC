'use client';
import { useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import { field, label, primary, secondary, muted, Loading, useData, human, type CaseHeaders } from './shared';

type Report = {
  canExport: boolean;
  insights: Insights | null;
  asOf: string;
  from: string;
  to: string;
  balances: Record<string, number>;
  activity: Record<string, number>;
  revenue: { currency: string; kind: string; orders: number; gross: string; verified: string; excluded: string }[];
};
const utc = (ago: number) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
const balanceLabels = {
  units: 'Total licenses',
  customers: 'Distinct owners',
  sellers: 'Sellers',
  products: 'Products',
  installations: 'Open installations',
  usable: 'Usage allowed',
  support: 'Support available',
  updates: 'Updates available',
  expired: 'Usage expired',
  suspended: 'Suspended',
  revoked: 'Revoked',
  holds: 'Payment holds',
  disputeHolds: 'Units with dispute holds',
};
const flowLabels = {
  issued: 'New licenses',
  buyers: 'Distinct buyers',
  activations: 'Activations',
  denials: 'Denied activations',
  downloads: 'Downloads started',
  tickets: 'Tickets opened',
  disputes: 'Disputed orders',
  changes: 'Paid changes',
};
function Counts({ labels, values }: { labels: Record<string, string>; values: Record<string, number> }) {
  return (
    <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {Object.entries(labels).map(([k, name]) => (
        <div key={k} className="rounded-xl border border-slate-200 px-3 py-3">
          <dt className={muted}>{name}</dt>
          <dd className="text-xl font-bold tabular-nums">{values[k].toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  );
}
function ExportReport({ path, headers }: { path: string; headers?: CaseHeaders }) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed' | 'started'>('ready');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const download = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setState('busy');
    try {
      const { data } = await api.get<ArrayBuffer>(`${path}&format=json`, {
        headers,
        signal: controller.signal,
        responseType: 'arraybuffer',
      });
      if (controller.signal.aborted) return;
      const file = JSON.parse(new TextDecoder().decode(data));
      if (file.schema !== 'license-report.v1' || !/^[-a-f0-9]{36}$/.test(file.exportId) || !file.data?.insights)
        throw Error('Invalid export');
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      try {
        const link = document.createElement('a');
        link.download = `license-report-${file.exportId}.json`;
        link.href = url;
        link.click();
        setState('started');
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      if (!controller.signal.aborted) setState('failed');
    } finally {
      request.current = null;
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={secondary} disabled={state === 'busy'} onClick={download}>
        {state === 'busy' ? 'Preparing report…' : 'Export JSON'}
      </button>
      <p role="status" className={muted}>
        {state === 'failed'
          ? 'Export failed. Run the report again to refresh your access.'
          : state === 'started'
            ? 'Download requested. Store the report securely.'
            : 'Creates an audited copy using the last applied filters and fresh data.'}
      </p>
    </div>
  );
}

type ReportProps = { headers?: CaseHeaders; productId?: number };
export default function Reports(props: ReportProps) {
  // Never retain results or an active download across a tenant or case change.
  return (
    <ReportPanel
      key={JSON.stringify([props.productId, props.headers?.['X-Tenant-ID'], props.headers?.['X-Case-Reason']])}
      {...props}
    />
  );
}
function ReportPanel({ headers, productId }: ReportProps) {
  const [params, set] = useState(
    () => new URLSearchParams({ from: utc(29), to: utc(0), ...(productId ? { productId: String(productId) } : {}) }),
  );
  const path = `/licensing/${headers ? 'admin' : 'vendor'}/reports?${params}`;
  const page = useData<Report>(path, headers);
  const r = page.data;
  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-bold">License performance</h3>
        <p className={muted}>
          {headers
            ? `Tenant ${headers['X-Tenant-ID']} · Independent of the license search above.`
            : `Product #${productId}`}{' '}
          Dates are inclusive, UTC. Maximum 366 days.
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const next = new URLSearchParams();
          for (const key of ['from', 'to', 'sellerId', 'productId']) {
            const value = data.get(key);
            if (value) next.set(key, String(value));
          }
          if (productId) next.set('productId', String(productId));
          if (next.toString() === params.toString()) page.reload();
          else set(next);
        }}
      >
        {['from', 'to'].map((k) => (
          <label key={k} className={label}>
            {human(k)}
            <input className={field} type="date" name={k} defaultValue={params.get(k)!} required />
          </label>
        ))}
        {headers &&
          ['seller', 'product'].map((k) => (
            <label className={label} key={k}>
              {human(k)} ID
              <input
                className={`${field} max-w-32`}
                type="number"
                name={k + 'Id'}
                min={1}
                max={2147483647}
                placeholder="All"
              />
            </label>
          ))}
        <button className={primary}>Run report</button>
      </form>
      {!r ? (
        <Loading {...page} />
      ) : (
        <>
          {r.canExport && <ExportReport key={path} path={path} headers={headers} />}
          <div className="space-y-3">
            <h4 className="font-semibold">Current balances</h4>
            <p className={muted}>
              As of {new Date(r.asOf).toUTCString()}. Coverage and holds may overlap. The date range does not change
              these counts.
            </p>
            <Counts labels={balanceLabels} values={r.balances} />
          </div>
          <div className="space-y-3">
            <h4 className="font-semibold">
              Activity · {r.from} to {r.to}
            </h4>
            <Counts labels={flowLabels} values={r.activity} />
          </div>
          <div className="space-y-3">
            <h4 className="font-semibold">Renewals, upgrades & add-ons</h4>
            <p className={muted}>
              Paid order totals including tax, before fees. Excluded amounts no longer have valid payment evidence. Base
              sales and payouts are not included.
            </p>
            {!r.revenue.length ? (
              <p className="rounded-lg bg-slate-50 p-4 text-sm">No paid changes in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="p-3 text-left">Change</th>
                      {['Currency', 'Orders', 'Gross', 'Excluded', 'Verified'].map((t) => (
                        <th key={t} className="p-3">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.revenue.map((x) => (
                      <tr key={x.currency + x.kind} className="border-t">
                        <th className="p-3 text-left">{human(x.kind)}</th>
                        {[x.currency, x.orders, x.gross, x.excluded, x.verified].map((v, i) => (
                          <td key={i} className="p-3">
                            {v}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {r.insights && <History data={r.insights} />}
        </>
      )}
    </div>
  );
}

type Insights = {
  daily: {
    day: string;
    observedAt: string;
    units: number;
    holders: number;
    usable: number;
    active: number | null;
    reporting: number | null;
    release: string | null;
    adopted: number | null;
  }[];
  cohorts: {
    month: string;
    deadlines: number;
    units: number;
    buyers: number;
    renewed: number;
    cancelled: number;
    lapsed: number;
    unresolved: number;
  }[];
  support: { tickets: number; resolved: number; answered: number; averageHours: number | null } | null;
  sales: { kind: 'BASE' | 'CHANGE'; currency: string; orders: number; gross: string; refunded: string; net: string }[];
  reconciliation: {
    currency: string;
    orders: number;
    matched: number;
    matchedPayout: string;
    missing: number;
    pending: number;
    refunded: number;
    review: number;
  }[];
  unallocated: number;
};
function Series({
  title,
  columns,
  rows,
  empty,
}: {
  title: string;
  columns: string[];
  rows: (string | number | null)[][];
  empty: string;
}) {
  return (
    <section className="min-w-0 space-y-2">
      <h4 className="font-semibold">{title}</h4>
      {!rows.length ? (
        <p className={muted}>{empty}</p>
      ) : (
        <div
          className="max-h-80 overflow-auto rounded-lg border border-slate-200"
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to scroll the table in both directions.
          tabIndex={0}
          role="region"
          aria-label={title}
        >
          <table className="w-full whitespace-nowrap text-right text-sm tabular-nums" aria-label={title}>
            <thead className="sticky top-0 bg-slate-50">
              <tr>
                {columns.map((name) => (
                  <th scope="col" key={name} className="p-3 first:text-left">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([first, ...cells], i) => (
                <tr className="border-t" key={i}>
                  <th scope="row" className="p-3 text-left">
                    {first}
                  </th>
                  {cells.map((value, j) => (
                    <td key={j} className="p-3">
                      {value ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
function History({ data: { daily, cohorts, support, sales, unallocated, reconciliation } }: { data: Insights }) {
  return (
    <div className="min-w-0 space-y-6 border-t pt-5">
      <div className="space-y-2">
        <Series
          title="Daily observations"
          columns={[
            'Observed (UTC)',
            'Licenses',
            'Owners',
            'Usable',
            'Active',
            'Reporting',
            'Stable release',
            'On stable',
          ]}
          empty="No observations recorded in this period."
          rows={daily.map((x) => [
            `${x.day} ${new Date(x.observedAt).toISOString().slice(11, 16)}`,
            x.units,
            x.holders,
            x.usable,
            x.active,
            x.reporting,
            x.release,
            x.adopted,
          ])}
        />
        <p className={muted}>
          Active counts usable licenses with an open production installation, once per license. Reporting means an
          installation supplied a version. On stable means at least one reported the latest stable release. Downloads do
          not count. Missing days are not zero. A dash means unavailable or withheld.
        </p>
      </div>
      <div className="space-y-2">
        <Series
          title="Monthly support renewals"
          columns={['Due month', 'Deadlines', 'Licenses', 'Buyers', 'Renewed', 'Cancelled', 'Lapsed', 'Unresolved']}
          empty="No completed deadline groups with at least five buyers."
          rows={cohorts.map((x) => [
            x.month,
            x.deadlines,
            x.units,
            x.buyers,
            x.renewed,
            x.cancelled,
            x.lapsed,
            x.unresolved,
          ])}
        />
        <p className={muted}>
          Only notified auto-renewal deadlines reached in this period count. Lapsed means expired or unfunded. A
          cancelled renewal does not prove the customer left.
        </p>
      </div>
      <div className="space-y-2">
        <h4 className="font-semibold">Support performance</h4>
        {support ? (
          <p className="text-sm">
            {support.answered} of {support.tickets} tickets received a seller reply. {support.resolved} reached
            resolution.{' '}
            {support.averageHours !== null && `Average time to first seller reply: ${support.averageHours} hours.`}
          </p>
        ) : (
          <p className={muted}>Requires tickets from at least five customers in this period.</p>
        )}
      </div>
      <div className="space-y-2">
        <Series
          title="Wallet sales by payment date"
          columns={['Order type', 'Currency', 'Orders', 'Gross', 'Refunded', 'Net']}
          empty="No attributable wallet sales."
          rows={sales.map((x) => [human(x.kind), x.currency, x.orders, x.gross, x.refunded, x.net])}
        />
        <p className={muted}>
          Unallocated orders: {unallocated}. Only verified single-line wallet purchases and confirmed full refunds are
          included. Net is gross less refunds as of this report, before fees. Changes overlap the paid changes above.
          This is not a payout statement. Chargebacks are unavailable.
        </p>
      </div>
      <div className="space-y-2">
        <Series
          title="Settlement reconciliation"
          columns={['Currency', 'Orders', 'Matched', 'Pending', 'Missing', 'Refunded', 'Review', 'Matched payout']}
          rows={reconciliation.map((x) => [
            x.currency,
            x.orders,
            x.matched,
            x.pending,
            x.missing,
            x.refunded,
            x.review,
            x.matchedPayout,
          ])}
          empty="No allocated wallet orders to reconcile."
        />
        <p className={muted}>
          Each allocated order counts once. Matched payout totals only completed transfers with a matching seller wallet
          debit, after fees. Missing means no settlement record. Review includes conflicting, reversed or incomplete
          evidence. These checks do not confirm bank receipt.
        </p>
      </div>
    </div>
  );
}
