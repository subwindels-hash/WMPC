import {
  field,
  label,
  muted,
  Notice,
  primary,
  useAction,
  write,
  type CaseHeaders,
} from '@/components/licensing/shared';

export type RefundInfo = {
  state: string | null;
  orderItemId: number;
  unit: number;
  revision: number;
  enabled: boolean;
  credits: { id: number; amount: string; currency: string }[];
};

export default function RefundAllocation({
  headers,
  path,
  info,
  done,
}: {
  headers: CaseHeaders;
  path: string;
  info: RefundInfo;
  done: () => void;
}) {
  const action = useAction();
  if (!info.enabled || !info.credits.length)
    return <p className={muted}>No allocation available. Refer this partial refund to finance.</p>;
  return (
    <form
      className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        action.run(async () => {
          await write(
            path,
            {
              orderItemId: info.orderItemId,
              unit: info.unit,
              creditId: Number(data.get('credit')),
              reason: data.get('reason'),
            },
            info.revision,
            'post',
            undefined,
            headers,
          );
          done();
        }, 'Existing credit allocated and license cancelled');
      }}
    >
      <h3 className="font-bold">Allocate an existing refund</h3>
      <p className="text-sm">
        Order item #{info.orderItemId} · Unit {info.unit}. This permanently cancels this license and releases its
        installations. No money will move. A matching amount alone is not evidence of which unit was refunded.
      </p>
      <label className={label}>
        Refund credit
        <select className={field} name="credit" required defaultValue="">
          <option value="">Choose a verified credit</option>
          {info.credits.map((c) => (
            <option key={c.id} value={c.id}>
              #{c.id} · {c.currency} {c.amount}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Finance case reference and reason
        <input name="reason" className={field} required maxLength={500} minLength={3} />
      </label>
      <label className={label}>
        <input required type="checkbox" /> I verified the exact order item and unit against the finance record.
      </label>
      <Notice error={action.error} />
      <button className={primary} disabled={action.busy}>
        Allocate credit and cancel license
      </button>
    </form>
  );
}
