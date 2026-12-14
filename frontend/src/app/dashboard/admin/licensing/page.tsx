"use client";
import ActivityReview, { type ActivityCase } from "@/components/licensing/ActivityReview";
import UsageReview, {type UsageCase} from "@/components/licensing/UsageReview";
import Ownership, {
  type StaffOwnership,
} from "@/components/licensing/Ownership";
import { useState } from "react";
import PurchaseReview, { type ReviewInfo } from "./PurchaseReview";
import DisputeHold, { type DisputeInfo } from "./DisputeHold";
import RefundAllocation, { type RefundInfo } from "./RefundAllocation";
import PolicyReview from "./PolicyReview";
import BrandQueue from "./BrandQueue";
import { NoteQueue } from "@/components/licensing/SupportRatings";
import Reports from "@/components/licensing/Reports";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  card,
  date,
  deadline,
  field,
  human,
  label,
  Loading,
  Modal,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  usePages,
  write,
  type CaseHeaders,
  type Right,
} from "@/components/licensing/shared";

const root = "/licensing/admin/licenses";
type Unit = {
  licenseId: string;
  orderNumber: string;
  product: string;
  productId: number;
  plan: string;
  revision: number;
  customer: string;
  customerId: number;
  seller: string;
  sellerId: number;
  used: number;
  capacity: number | null;
  standing: string;
  purchasedAt: string;
};
type Binding = {
  activationId: string;
  target: string;
  environment: string;
  installedVersion: string | null;
  openedAt: string;
  closedAt: string | null;
};
type Detail = {
  activityReview?: ActivityCase;
  compliance?: UsageCase;
  ownership?: StaffOwnership;
  decision: {
    revision: number;
    status: string;
    use: Right;
    support: Right;
    updates: Right;
    activation: { used: number; limit: number | null };
  };
  validPayment: boolean;
  disputeHold: boolean;
  suspendedBy: string | null;
  downloads: number;
  failures: number;
  tickets: { id: number; status: string; priority: string }[];
};
type Payment = DisputeInfo & {
  sequence: number;
  kind: string;
  verified: boolean;
  orderNumber: string;
  orderTotal: string;
  currency: string;
  method: string;
  status: string;
  paidAt: string;
  refundState: string | null;
};
type Event = {
  id: number;
  role: string;
  actorId: number | null;
  disputeId?: number;
  action: string;
  reason?: string;
  at: string;
  code?: string;
  revision?: number;
};
type Context = { headers: CaseHeaders; path: string };
function Payments({
  path,
  headers,
  allocate,
  manageDisputes,
  reviewRecovery,
  revoked,
  refresh,
}: Context & {
  allocate: boolean;
  manageDisputes: boolean;
  reviewRecovery: boolean;
  revoked: boolean;
  refresh: () => void;
}) {
  const page = usePages<
    Payment,
    {
      refund: RefundInfo;
      recovery?: ReviewInfo;
      disputeWrites: boolean;
      revision: number;
    }
  >(path + "/payments", headers);
  if (!page.items) return <Loading {...page} />;
  return (
    <>
      {reviewRecovery && page.data && (
        <PurchaseReview
          key={headers["X-Case-Reason"] + page.data.revision}
          info={page.data.recovery}
          path={path}
          headers={headers}
          revision={page.data.revision}
          done={() => {
            page.first();
            refresh();
          }}
        />
      )}
      <p className={muted}>
        Amounts are whole order totals, not per-license revenue. Resolve payment
        holds through finance, not reinstatement.
      </p>
      {page.items.map((x) => (
        <article className="space-y-1 border-t pt-3 text-sm" key={x.sequence}>
          <div className="flex flex-wrap justify-between gap-2">
            <strong>
              {human(x.kind)} · {x.orderNumber}
            </strong>
            <Badge value={x.verified ? "VERIFIED" : "ON_HOLD"} />
          </div>
          <p>
            {x.currency} {x.orderTotal} · {human(x.method)} · {human(x.status)}{" "}
            · {date(x.paidAt)}
          </p>
          {x.refundState && (
            <p className="text-amber-900">Settlement: {human(x.refundState)}</p>
          )}
          {x.dispute && page.data && (
            <DisputeHold
              key={page.data.revision}
              info={x}
              enabled={page.data.disputeWrites}
              authorized={manageDisputes}
              revoked={revoked}
              path={path}
              headers={headers}
              revision={page.data.revision}
              done={() => {
                page.reload();
                refresh();
              }}
            />
          )}
        </article>
      ))}
      {allocate && page.data?.refund?.state === "PARTIAL_REFUND" && (
        <RefundAllocation
          path={path + "/payments"}
          headers={headers}
          info={page.data.refund}
          done={() => {
            page.first();
            refresh();
          }}
        />
      )}
      {page.pager}
    </>
  );
}
function Events({ path, headers }: Context) {
  const page = usePages<Event>(path + "/events", headers);
  if (!page.items) return <Loading {...page} />;
  return (
    <>
      {page.items.map((x) => (
        <article className="border-l-2 pl-3 text-sm" key={x.id}>
          <strong>
            {human(x.action)} {x.code && `· ${human(x.code)}`}
          </strong>
          <p className={muted}>
            {new Date(x.at).toLocaleString()} · {x.role}{" "}
            {x.actorId && `#${x.actorId}`}{" "}
            {x.disputeId && `· Dispute #${x.disputeId} `}
            {x.revision && `· Revision ${x.revision}`}
          </p>
          {x.reason && <p>{x.reason}</p>}
        </article>
      ))}
      {page.pager}
    </>
  );
}
const actions = {
  suspend: "Suspend",
  reinstate: "Reinstate",
  revoke: "Revoke permanently",
  extend_support: "Extend support",
  reset: "Release activation",
};
type Choice = {
  kind: keyof typeof actions;
  binding?: Binding;
  revision: number;
};
function Review({
  unit,
  headers,
  permissions,
  close,
  changed,
}: {
  unit: Unit;
  headers: CaseHeaders;
  permissions: string[];
  close: () => void;
  changed: () => void;
}) {
  const path = root + "/" + unit.licenseId;
  const page = usePages<Binding, Detail>(path + "/activations", headers);
  const [tab, select] = useState("Overview");
  const [choice, setChoice] = useState<Choice>();
  const change = useAction();
  const can = (key: string) => permissions.includes(key);
  const data = page.data;
  const d = data?.decision;
  const tabs = [
    "Overview",
    "Activations",
    ...(can("reconcile") ? ["Payments"] : []),
    ...(data?.activityReview && can("review_activity") ? ["Activity review"] : []),
    ...(data?.compliance && can("review_compliance") ? ["Usage review"] : []),
    ...(can("audit") ? ["Audit history"] : []),
  ];
  const available = (key: keyof typeof actions) => {
    if (!can(key) || !data || d?.status === "REVOKED") return false;
    if (data.disputeHold && (key === "reinstate" || key === "extend_support"))
      return false;
    if (key === "reinstate") return !!data.suspendedBy && data.validPayment;
    if (key === "suspend") return data.suspendedBy !== "ADMIN";
    if (key === "extend_support")
      return (
        data.validPayment &&
        !data.suspendedBy &&
        d?.support.mode !== "PERPETUAL"
      );
    return key === "revoke";
  };
  return (
    <Modal title={unit.product} busy={change.busy} close={close}>
      <p className={muted}>
        Tenant {headers["X-Tenant-ID"]} · {unit.orderNumber} · {unit.plan} v
        {unit.revision}
        <br />
        {unit.licenseId}
      </p>
      {!data || !d ? (
        <Loading {...page} />
      ) : choice ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            const { kind, binding, revision } = choice;
            const reason = String(values.get("reason")).trim();
            const endpoint = binding
              ? `/activations/${binding.activationId}/reset`
              : kind === "extend_support"
                ? "/extensions"
                : "/actions";
            const body = binding
              ? { reason }
              : kind === "extend_support"
                ? {
                    reason,
                    term: {
                      mode: "FINITE",
                      unit: values.get("unit"),
                      count: Number(values.get("count")),
                    },
                  }
                : { action: kind.toUpperCase(), reason };
            change.run(async () => {
              await write(
                path + endpoint,
                body,
                revision,
                "post",
                undefined,
                headers,
              );
              setChoice(undefined);
              select("Overview");
              page.first();
              changed();
            }, "License updated");
          }}
        >
          <h3 className="font-bold">
            {actions[choice.kind]} · {unit.customer}
          </h3>
          {choice.binding && (
            <p>
              Release {choice.binding.target}. Other active installations stay
              registered. Pending pairings will be cancelled.
            </p>
          )}
          {choice.kind === "extend_support" && (
            <>
              <p className={muted}>
                Complimentary support only. No payment or update coverage
                change.
              </p>
              <div className="flex gap-2">
                <label className={label}>
                  Length
                  <input
                    className={field}
                    type="number"
                    min="1"
                    max="120"
                    name="count"
                    required
                    defaultValue={1}
                  />
                </label>
                <label className={label}>
                  Period
                  <select className={field} name="unit">
                    <option value="MONTH">Months</option>
                    <option value="DAY">Days</option>
                  </select>
                </label>
              </div>
            </>
          )}
          {choice.kind === "revoke" && (
            <label className="flex gap-2 text-red-800">
              <input type="checkbox" required />I understand this is
              irreversible and closes all activations.
            </label>
          )}
          <label className={label}>
            Intervention reason
            <textarea
              className={field}
              name="reason"
              minLength={3}
              maxLength={500}
              required
              defaultValue={headers["X-Case-Reason"] + " · "}
            />
          </label>
          <Notice error={change.error} />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={change.busy}
              className={secondary}
              onClick={() => {
                setChoice(undefined);
                page.reload();
              }}
            >
              Cancel
            </button>
            <button className={primary} disabled={change.busy}>
              Confirm {actions[choice.kind].toLowerCase()}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge value={d.status} />
            <span className={muted}>
              Revision {d.revision} · {d.activation.used} /{" "}
              {d.activation.limit ?? "∞"} slots
            </span>
            {data.suspendedBy && (
              <span>Suspended by {human(data.suspendedBy)}</span>
            )}
          </div>
          {data.disputeHold && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
              Dispute hold active. Review the associated orders in Payments.
            </p>
          )}
          {!data.validPayment && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-900"
            >
              Payment hold. Reconciliation required before reinstatement.
            </div>
          )}
          <nav aria-label="Case sections" className="flex flex-wrap gap-2">
            {tabs.map((t) => (
              <button
                className={t === tab ? primary : secondary}
                key={t}
                aria-pressed={tab === t}
                onClick={() => select(t)}
              >
                {t}
              </button>
            ))}
          </nav>
          {tab === "Activity review" && data.activityReview && can("review_activity") && (
            <ActivityReview key={`${data.activityReview.version}:${data.activityReview.preview?.digest}`} data={data.activityReview} path={path} headers={headers} refresh={()=>{page.first();changed();}} />
          )}
          {tab === "Usage review" && data.compliance && can("review_compliance") && (
            <UsageReview key={data.compliance.version} data={data.compliance} headers={headers} path={path} refresh={()=>{page.first();changed();}} />
          )}
          {tab === "Overview" && (
            <>
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <p>
                  Buyer #{unit.customerId} · {unit.customer}
                </p>
                <p>
                  Seller #{unit.sellerId} · {unit.seller}
                </p>
              </div>
              {data.ownership && <Ownership staff={data.ownership} />}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[d.use, d.support, d.updates].map((r, i) => (
                  <div key={i} className="rounded-lg bg-slate-50 p-3 text-sm">
                    <strong>{["Usage", "Support", "Updates"][i]}</strong>
                    <p>{deadline(r)}</p>
                    <p className={muted}>
                      {r.allowed ? "Available" : "Unavailable"}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-sm">
                {data.downloads} downloads started · {data.failures} denied
                activations in 24 hours
              </p>
              <h3 className="font-semibold">Recent support tickets</h3>
              {!data.tickets.length && (
                <p className={muted}>No linked tickets.</p>
              )}
              {data.tickets.map((t) => (
                <p key={t.id}>
                  #{t.id} · {human(t.priority)} · {human(t.status)}
                </p>
              ))}
              <div className="flex flex-wrap gap-2 border-t pt-4">
                {(Object.keys(actions) as Choice["kind"][])
                  .filter(available)
                  .map((kind) => (
                    <button
                      className={secondary}
                      key={kind}
                      onClick={() => setChoice({ kind, revision: d.revision })}
                    >
                      {actions[kind]}
                    </button>
                  ))}
              </div>
            </>
          )}
          {tab === "Activations" && (
            <>
              {!page.items?.length && (
                <p className={muted}>No installations registered.</p>
              )}
              {page.items?.map((b) => (
                <article
                  className="space-y-2 border-t pt-3 text-sm"
                  key={b.activationId}
                >
                  <strong>{b.target}</strong> · {human(b.environment)} ·{" "}
                  {b.installedVersion || "Version unknown"}
                  <p className={muted}>
                    Opened {date(b.openedAt)} ·{" "}
                    {b.closedAt ? `Closed ${date(b.closedAt)}` : "Active"}
                  </p>
                  {!b.closedAt && can("reset") && (
                    <button
                      className={secondary}
                      onClick={() =>
                        setChoice({
                          kind: "reset",
                          binding: b,
                          revision: d.revision,
                        })
                      }
                    >
                      Release activation
                    </button>
                  )}
                </article>
              ))}
              {page.pager}
            </>
          )}
          {tab === "Payments" && (
            <Payments
              path={path}
              headers={headers}
              allocate={can("allocate_refund")}
              manageDisputes={can("manage_disputes")}
              reviewRecovery={can("review_recovery")}
              revoked={d.status === "REVOKED"}
              refresh={() => {
                page.first();
                changed();
              }}
            />
          )}
          {tab === "Audit history" && <Events path={path} headers={headers} />}
        </>
      )}
    </Modal>
  );
}
function Inventory({
  headers,
  query,
}: {
  headers: CaseHeaders;
  query: string;
}) {
  const [queue, setQueue] = useState<"pendingUsage" | "pendingActivity">();
  const page = usePages<Unit, { permissions: string[] }>(
    root + "?" + query + (queue ? `&${queue}=1` : ""),
    headers,
  );
  const [unit, open] = useState<Unit>();
  const [brandReview, setBrandReview] = useState(false);
  const [reviewing, review] = useState(false);
  const [reports, show] = useState(false);
  if (!page.data) return <Loading {...page} />;
  return (
    <section className={`${card} p-4 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
        <h2 className="font-bold">
          Tenant {headers["X-Tenant-ID"]} · Managed licenses
        </h2>
        <button onClick={page.first} className={secondary}>
          Refresh
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {([ ["pendingUsage", "review_compliance", "Pending usage reviews"], ["pendingActivity", "review_activity", "Open activity reviews"] ] as const).map(([filter, permission, title])=>
          page.data?.permissions.includes(permission) && (
            <button key={filter} type="button" className={secondary} aria-pressed={queue===filter} onClick={()=>{page.first();setQueue(queue===filter?undefined:filter);}}>
              {queue===filter?"Show all matching licenses":title}
            </button>
          )
        )}
      </div>
      {page.data.permissions.includes("review_policy") && (
        <details className="my-4">
          <summary className="cursor-pointer font-semibold">Review license policies</summary>
          <PolicyReview key={headers["X-Tenant-ID"]} headers={headers} />
        </details>
      )}
      {page.data.permissions.includes("review_brand") && (
        <details className="my-4" onToggle={e=>setBrandReview(e.currentTarget.open)}>
          <summary className="cursor-pointer font-semibold">Review seller branding</summary>
          {brandReview && <BrandQueue key={headers["X-Tenant-ID"]} headers={headers} />}
        </details>
      )}
      {page.data.permissions.includes("review_feedback") && (
        <div className="mb-4">
          <button
            className={secondary}
            onClick={() => review(!reviewing)}
            aria-expanded={reviewing}
          >
            {reviewing ? "Hide feedback" : "Review support feedback"}
          </button>
          {reviewing && <NoteQueue headers={headers} />}
        </div>
      )}
      {page.data.permissions.includes("report") && (
        <div className="space-y-4 border-y py-4 mb-4">
          <button
            className={secondary}
            onClick={() => show(!reports)}
            aria-expanded={reports}
          >
            {reports ? "Hide analytics" : "View analytics"}
          </button>
          {reports && <Reports headers={headers} />}
        </div>
      )}
      {!page.items?.length && (
        <p className={muted}>No licenses match this search.</p>
      )}
      {page.items?.map((u) => (
        <button
          key={u.licenseId}
          className="grid w-full items-center gap-2 border-t py-4 text-left text-sm hover:bg-slate-50 lg:grid-cols-[2fr_1.5fr_1fr_auto]"
          onClick={() => open(u)}
        >
          <span>
            <strong>{u.product}</strong>
            <span className="block text-xs text-slate-500">
              {u.orderNumber} · {date(u.purchasedAt)}
            </span>
          </span>
          <span>
            {u.customer}
            <span className="block text-xs text-slate-500">
              Seller: {u.seller}
            </span>
          </span>
          <span>
            {u.used} / {u.capacity ?? "∞"} slots
          </span>
          <span>
            <Badge value={u.standing} /> →
          </span>
        </button>
      ))}
      {page.pager}
      {unit && (
        <Review
          unit={unit}
          headers={headers}
          permissions={page.data.permissions}
          changed={page.reload}
          close={() => open(undefined)}
        />
      )}
    </section>
  );
}
function Console() {
  const [error, setError] = useState("");
  const [search, setSearch] = useState<{
    headers: CaseHeaders;
    query: string;
    key: number;
  }>();
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-3 text-slate-900 [overflow-wrap:anywhere] sm:p-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-orange-800">
          Marketplace infrastructure
        </p>
        <h1 className="my-2 text-3xl font-bold tracking-tight">
          License management
        </h1>
        <p className={muted}>
          Review registrations, payments and moderation history. Each inspection
          is recorded.
        </p>
      </header>
      <form
        className={`${card} grid items-end gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4`}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setError("");
          if (
            /WIND-|[a-f0-9]{64}/i.test(
              String(data.get("q")) + String(data.get("case")),
            )
          ) {
            setSearch(undefined);
            setError(
              "Use a public license ID or an order reference. Never enter keys or tokens.",
            );
            return;
          }
          const query = new URLSearchParams();
          for (const k of [
            "q",
            "status",
            "customerId",
            "sellerId",
            "productId",
          ]) {
            const value = String(data.get(k)).trim();
            if (value) query.set(k, value);
          }
          setSearch({
            headers: {
              "X-Tenant-ID": String(data.get("tenant")),
              "X-Case-Reason": String(data.get("case")).trim(),
            },
            query: query.toString(),
            key: (search?.key ?? 0) + 1,
          });
        }}
      >
        <label className={label}>
          Tenant ID
          <input
            className={field}
            name="tenant"
            onChange={() => setSearch(undefined)}
            required
            type="number"
            min={1}
            max={2147483647}
          />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Case reference or reason
          <input
            className={field}
            name="case"
            onChange={() => setSearch(undefined)}
            required
            minLength={3}
            maxLength={180}
            pattern="[ -~]{3,180}"
            placeholder="Ticket or review purpose, no credentials"
          />
        </label>
        <label className={label}>
          Standing
          <select name="status" className={field}>
            <option value="">All</option>
            {[
              "ASSIGNED",
              "SUSPENDED",
              "ON_HOLD",
              "DISPUTED",
              "EXPIRED",
              "REVOKED",
            ].map((v) => (
              <option key={v} value={v}>
                {human(v)}
              </option>
            ))}
          </select>
        </label>
        <label className={`${label} sm:col-span-2 lg:col-span-3`}>
          Search
          <input
            name="q"
            className={field}
            maxLength={100}
            placeholder="Buyer, seller, product, order or license ID"
          />
        </label>
        <button className={primary}>Find licenses</button>
        <details className="sm:col-span-2 lg:col-span-4">
          <summary className="cursor-pointer text-sm font-semibold">
            Filter by ID
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {["customer", "seller", "product"].map((k) => (
              <label className={label} key={k}>
                {human(k)} ID
                <input
                  className={field}
                  type="number"
                  min={1}
                  max={2147483647}
                  name={k + "Id"}
                />
              </label>
            ))}
          </div>
        </details>
      </form>
      <Notice error={error} />
      {search && (
        <Inventory
          key={search.key}
          headers={search.headers}
          query={search.query}
        />
      )}
    </div>
  );
}
export default function LicensingAdmin() {
  return (
    <ProtectedRoute allowedRoles={["ADMIN", "SUPER_ADMIN"]}>
      <DashboardLayout>
        <Console />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
