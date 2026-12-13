import { useState } from 'react';
import {
  field,
  human,
  label,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  write,
  type CaseHeaders,
} from '@/components/licensing/shared';

export type DisputeInfo = {
  disputeId: number | null;
  dispute: string | null;
  holdState: 'HELD' | 'RELEASED' | 'NONE';
  heldByMe: boolean;
};
export default function DisputeHold({
  info,
  enabled,
  authorized,
  revoked,
  path,
  headers,
  revision,
  done,
}: {
  info: DisputeInfo;
  enabled: boolean;
  authorized: boolean;
  revoked: boolean;
  path: string;
  headers: CaseHeaders;
  revision: number;
  done: () => void;
}) {
  const [editing, edit] = useState(false);
  const task = useAction();
  if (!info.dispute || !info.disputeId) return null;
  const held = info.holdState === 'HELD';
  const resolved = ['RESOLVED', 'CLOSED'].includes(info.dispute);
  const title = held ? 'Release dispute hold' : 'Place dispute hold';
  const showAction =
    authorized && enabled && (held ? resolved && !info.heldByMe : !revoked && !resolved && info.holdState === 'NONE');
  return (
    <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p className="font-semibold text-amber-950">
        Dispute #{info.disputeId} · {human(info.dispute)}
      </p>
      <p className={muted}>
        {held
          ? !resolved
            ? 'Access paused. Resolve the order dispute before requesting release.'
            : info.heldByMe
              ? 'A different reviewer must release the hold you placed.'
              : 'Access paused pending an independent release decision.'
          : info.holdState === 'RELEASED'
            ? 'This dispute hold has been released.'
            : 'No license hold for this dispute.'}
      </p>
      {authorized && !enabled && <p className={muted}>Dispute actions are paused for this tenant.</p>}
      {showAction &&
        (!editing ? (
          <button type="button" className={secondary} onClick={() => edit(true)}>
            {title}
          </button>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = new FormData(e.currentTarget).get('reason');
              task.run(
                async () => {
                  await write(
                    path + '/actions',
                    { action: held ? 'DISPUTE_RELEASE' : 'DISPUTE_HOLD', disputeId: info.disputeId, reason },
                    revision,
                    'post',
                    undefined,
                    headers,
                  );
                  edit(false);
                  done();
                },
                held ? 'This dispute hold was released' : 'Dispute hold placed',
              );
            }}
          >
            <p>
              {held
                ? 'Only this hold will be lifted. Other holds, refunds and suspensions still apply.'
                : 'Only this license will be paused. Installations remain registered. A different reviewer must release the hold after resolution.'}
            </p>
            <label className={label}>
              Decision reason
              <input
                className={field}
                name="reason"
                minLength={3}
                maxLength={500}
                required
                placeholder="Case reference and rationale, without private evidence"
              />
            </label>
            <Notice error={task.error} />
            <div className="flex flex-wrap gap-2">
              <button className={primary} disabled={task.busy}>
                Confirm {title.toLowerCase()}
              </button>
              <button type="button" className={secondary} disabled={task.busy} onClick={() => edit(false)}>
                Cancel
              </button>
            </div>
          </form>
        ))}
    </div>
  );
}
