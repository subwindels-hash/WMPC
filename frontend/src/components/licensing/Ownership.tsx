import { muted } from "./shared";

type Entry = {
  epoch: number;
  unitOrdinal: number;
  cause: "ISSUE" | "TRANSFER";
  holderType: "USER" | "ORGANIZATION";
  teamSeats?: number;
  operatorChangedAt?: string;
  effectiveFrom: string;
  recordedAt: string;
};
export type MyOwnership = Entry & { isHolder: boolean; isPurchaser: boolean };
export type StaffOwnership = Entry & {
  holderId: number;
  payerId: number;
  operatorId?: number;
};

// The customer view only consumes relationship flags, never account IDs.
export default function Ownership(
  props: { mine: MyOwnership } | { staff: StaffOwnership },
) {
  const entry = "mine" in props ? props.mine : props.staff;
  const holder =
    entry.holderType === "ORGANIZATION"
      ? "mine" in props
        ? "Your organization"
        : `Organization #${props.staff.holderId}`
      : "mine" in props
        ? props.mine.isHolder
          ? "You"
          : "Another account"
        : `Account #${props.staff.holderId}`;
  const payer =
    "mine" in props
      ? props.mine.isPurchaser
        ? "You"
        : "Another account"
      : `Account #${props.staff.payerId}`;
  return (
    <section
      className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm"
      aria-label="Ownership history"
    >
      <h3 className="font-bold">Ownership history</h3>
      <dl className="space-y-1">
        <div className="flex flex-wrap justify-between gap-2">
          <dt>Original purchaser</dt>
          <dd>{payer}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <dt>Current holder</dt>
          <dd>{holder}</dd>
        </div>
        {entry.holderType === "ORGANIZATION" && (
          <div className="flex flex-wrap justify-between gap-2">
            <dt>Team seats</dt>
            <dd>{entry.teamSeats}</dd>
          </div>
        )}
        {entry.operatorChangedAt && (
          <div>
            <dt>Management handed over</dt>
            <dd>
              {new Date(entry.operatorChangedAt).toLocaleString()}
              {"staff" in props && props.staff.operatorId
                ? ` · Operator #${props.staff.operatorId}`
                : ""}
            </dd>
          </div>
        )}
      </dl>
      <div className="border-l-2 border-orange-600 pl-3">
        <p className="font-semibold">
          {entry.cause === "TRANSFER" ? "Ownership transferred" : "Original issue"} · Unit {entry.unitOrdinal}
        </p>
        <p>
          Effective{" "}
          <time dateTime={entry.effectiveFrom}>
            {new Date(entry.effectiveFrom).toLocaleString()}
          </time>
        </p>
        {"staff" in props && (
          <p className={muted}>
            Ownership epoch {entry.epoch} · Recorded{" "}
            <time dateTime={entry.recordedAt}>
              {new Date(entry.recordedAt).toLocaleString()}
            </time>
          </p>
        )}
      </div>
      <p className={muted}>
        This record shows who holds the license. Check the usage, support and
        update dates for current access.
      </p>
    </section>
  );
}
