"use client";
import ActivityReview, { type ActivityCase } from "@/components/licensing/ActivityReview";
import UsageReview, {type UsageCase} from "@/components/licensing/UsageReview";
import Agreements from "@/components/licensing/Agreements";
import { TransferControl, TransferInbox, type TransferState } from "./Transfers";
import TeamSeats from "./TeamSeats";
import Ownership, { type MyOwnership } from "@/components/licensing/Ownership";
import Guides from "@/components/licensing/Guides";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  card,
  date,
  Empty,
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
  type Right,
} from "@/components/licensing/shared";
import Tickets from "@/components/licensing/Tickets";
import { PurchaseRecord, type PurchaseEvidence } from "@/components/licensing/PurchaseRecord";
import { TermsView } from "@/components/licensing/Offer";
import type { Terms } from "@/components/licensing/terms";
import Renewals from "./Renewals";
import Delivery from "./Delivery";
import UpdateCard, { type ReleaseSummary } from "./UpdateCard";
import { Pair, Reveal, ReplaceKey } from "./Controls";

type Unit = {
  release?: ReleaseSummary;
  licenseId: string;
  productId: number;
  productName: string;
  sellerId: number;
  sellerName: string | null;
  orderId: number|null;
  orderNumber: string|null;
  keySuffix: string;
  plan: string;
  purchasedAt: string;
  issuedAt: string;
  status: string;
};
type Decision = {
  revision: number;
  status: string;
  activation: { used: number; limit: number | null; canAdd: boolean };
  use: Right;
  support: Right;
  updates: Right;
};
type Installation = {
  activationId: string;
  installationId: string;
  target: string;
  environment: string;
  installedVersion: string | null;
  openedAt: string;
  closedAt: string | null;
  replacedBy?: string | null;
  reason: string | null;
};
function Registration({
  item,
  replace,
  refresh,
}: {
  item: Installation;
  replace?: () => void;
  refresh: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const change = useAction();
  return (
    <div className="space-y-2 border-t pt-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <strong>{item.target}</strong>
        <Badge value={item.closedAt ? "INACTIVE" : "ACTIVE"} />
      </div>
      <p className={muted}>
        {human(item.environment)} · {item.installedVersion || "Version unknown"}{" "}
        · Registered {date(item.openedAt)}
        <br />
        {item.installationId}
        {(item.replacedBy !== undefined || !item.closedAt) && (
          <span className="block">Activation reference: {item.activationId.slice(-8)}</span>
        )}
      </p>
      {item.closedAt ? (
        <p className={muted}>
          Released {date(item.closedAt)} · {item.reason}
          {item.replacedBy && <span className="block">Replaced by activation {item.replacedBy.slice(-8)}</span>}
        </p>
      ) : (
        <button className={secondary} onClick={() => setConfirm(true)}>
          Deactivate
        </button>
      )}
      {item.closedAt && item.replacedBy === null && replace && (
        <button className={secondary} onClick={replace}>Pair replacement</button>
      )}
      {confirm && (
        <Modal
          title={`Deactivate ${item.target}?`}
          close={() => setConfirm(false)}
          busy={change.busy}
        >
          <p>
            This releases one slot, even if the site is offline. It cancels all pending pairings for this license.
            Other active installations stay connected. The released installation will need to pair again.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = new FormData(e.currentTarget).get("reason");
              change.run(async () => {
                await write(
                  `/licensing/activations/${item.activationId}/deactivate`,
                  { reason },
                );
                setConfirm(false);
                refresh();
              }, "Installation deactivated");
            }}
          >
            <label className={label}>
              Reason
              <textarea
                className={field}
                name="reason"
                required
                minLength={3}
                maxLength={500}
              />
            </label>
            <Notice error={change.error} />
            <button className={primary} disabled={change.busy}>
              Release slot
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
function Detail({
  unit,
  back,
  changed,
}: {
  unit: Unit;
  back: () => void;
  changed: () => void;
}) {
  const path = `/licensing/me/licenses/${unit.licenseId}`;
  const [replacement, setReplacement] = useState<Installation>();
  const page = usePages<
    Installation,
    {
      activityReview?: ActivityCase;
      compliance?: UsageCase;
      decision: Decision;
      ownership?: MyOwnership;
      transfer?: TransferState;
      keySuffix: string;
      rotation: { verified: boolean; availableAt: string | null } | null;
      terms: Terms;
      purchaseRecord?: PurchaseEvidence;
      paymentHold: boolean;
      disputeHold: boolean;
      revision: number;
    }
  >(path + "/activations");
  const [tab, setTab] = useState(
      unit.release ? "Downloads & updates" : "Overview",
    ),
    [modal, setModal] = useState("");
  const refresh = () => {
    page.first();
    changed();
  };
  if (!page.data)
    return (
      <>
        <button className={secondary} onClick={back}>
          ← {unit.release ? "Update Center" : "All licenses"}
        </button>
        <Loading {...page} />
      </>
    );
  const { decision: d, terms, revision, rotation } = page.data;
  return (
    <>
      <button className={secondary} onClick={back}>
        ← {unit.release ? "Update Center" : "All licenses"}
      </button>
      <section className={`${card} space-y-5 p-5 sm:p-7`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">{unit.productName}</h2>
            <p className={muted}>
              {unit.sellerName || `Seller #${unit.sellerId}`} ·{" "}
              {terms.name || unit.plan} · v{revision}
            </p>
          </div>
          <Badge value={d.status} />
        </div>
        {page.data.disputeHold && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            This license has a dispute hold. Contact Windels about this license for review. Resolving the dispute requires a
            separate access decision.
          </p>
        )}
        {page.data.paymentHold && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            {d.status === "REVOKED"
              ? "This license is no longer active."
              : "Access is on hold while payment or refund details are reviewed."}{" "}
            For help, contact Windels about this license.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 p-4 text-white">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-slate-300">
              License key
            </p>
            <code>WIND-••••-••••-{page.data.keySuffix ?? unit.keySuffix}</code>
          </div>
          {!["REVOKED", "SUSPENDED"].includes(d.status) && (
            <button className={secondary} onClick={() => setModal("key")}>
              Reveal key
            </button>
          )}
        </div>
        {rotation && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>Think your key was exposed?</span>
            {!rotation.verified ? (
              <span>Verify your account email before replacing your key.</span>
            ) : rotation.availableAt &&
              Date.parse(rotation.availableAt) > Date.now() ? (
              <span>
                Replacement available{" "}
                {new Date(rotation.availableAt).toLocaleString()}
              </span>
            ) : (
              <button className={secondary} onClick={() => setModal("replace")}>
                Replace compromised key
              </button>
            )}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {[d.use, d.support, d.updates].map((r, i) => (
            <div className="rounded-xl border p-4" key={i}>
              <p className={muted}>
                {["Usage", "Technical support", "Software updates"][i]}
              </p>
              <p className="mt-1 text-lg font-bold">
                {r.mode === "NONE"
                  ? "Not included"
                  : !r.allowed
                    ? "Unavailable"
                    : r.daysRemaining === null
                      ? "Lifetime"
                      : `${r.daysRemaining} days left`}
              </p>
              {r.endsAt && (
                <time className="text-xs text-slate-500" dateTime={r.endsAt}>
                  {new Date(r.endsAt).toLocaleString()}
                </time>
              )}
            </div>
          ))}
        </div>
        <nav
          className="flex gap-5 overflow-auto border-b"
          aria-label="License details"
        >
          {[
            "Overview",
            ...(page.data.activityReview ? ["Activity review"] : []),
            ...(page.data.compliance ? ["Usage review"] : []),
            "Installations",
            "Downloads & updates",
            "Documentation",
            "Support",
            "Renewals, upgrades & add-ons",
          ].map((v) => (
            <button
              key={v}
              aria-pressed={v === tab}
              className={`shrink-0 border-b-2 py-3 text-sm font-semibold ${tab === v ? "border-orange-700 text-orange-800" : "border-transparent text-slate-600"}`}
              onClick={() => setTab(v)}
            >
              {v}
            </button>
          ))}
        </nav>
        {tab === "Activity review" && page.data.activityReview && (
          <ActivityReview key={page.data.activityReview.version} data={page.data.activityReview} path={path} refresh={refresh} />
        )}
        {tab === "Usage review" && page.data.compliance && (
          <UsageReview key={page.data.compliance.version} data={page.data.compliance} path={path} refresh={refresh} />
        )}
        {tab === "Overview" && (
          <div className="grid items-start gap-6 md:grid-cols-2">
            <div className="space-y-3 text-sm">
              <h3 className="font-bold">Purchase details</h3>
              {unit.orderId ? <Link
                href={`/orders?id=${unit.orderId}`}
                className="block font-semibold text-orange-800 underline"
              >
                Order {unit.orderNumber}
              </Link> : <p>Order details stay with the original payer.</p>}
              <p>
                Purchased {date(unit.purchasedAt)} · Issued{" "}
                {date(unit.issuedAt)}
              </p>
              <p className={muted}>License ID: {unit.licenseId}</p>
              <p>
                {d.activation.used} of {d.activation.limit ?? "unlimited"} slots
                in use
              </p>
              <button
                className={secondary}
                onClick={() => setTab("Installations")}
              >
                Manage installations →
              </button>
              {page.data.purchaseRecord && <PurchaseRecord record={page.data.purchaseRecord} />}
              {page.data.ownership && <Ownership mine={page.data.ownership} />}
              {page.data.transfer && <TransferControl state={page.data.transfer} licenseId={unit.licenseId} revision={d.revision} refresh={refresh} />}
            </div>
            <div>
              <p className={muted}>
                Package terms and list price. See orders and payment history for
                amounts paid.
              </p>
              <TermsView terms={terms} />
            </div>
          </div>
        )}
        {tab === "Installations" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                {d.activation.used} / {d.activation.limit ?? "∞"} slots used
              </strong>
              <button className={secondary} onClick={refresh}>
                Refresh
              </button>
              {d.activation.canAdd && (
                <button className={primary} onClick={() => setModal("pair")}>
                  Pair installation
                </button>
              )}
            </div>
            {!page.items?.length && (
              <p className={muted}>No installations yet.</p>
            )}
            {page.items?.map((item) => (
              <Registration
                key={item.activationId}
                item={item}
                replace={d.activation.canAdd ? () => { setReplacement(item); setModal("pair"); } : undefined}
                refresh={refresh}
              />
            ))}
            {page.pager}
          </>
        )}
        {tab === "Downloads & updates" && (
          <Delivery key={d.revision} licenseId={unit.licenseId} />
        )}
        {tab === "Renewals, upgrades & add-ons" && (
          <Renewals licenseId={unit.licenseId} refresh={refresh} />
        )}
        {tab === "Documentation" && (
          <Guides buyer licenseId={unit.licenseId} productId={unit.productId} />
        )}
        {tab === "Support" && (
          <Tickets
            licenseId={unit.licenseId}
            allowed={d.support.allowed}
            refresh={page.reload}
          />
        )}
        {modal === "replace" && rotation?.verified && (
          <ReplaceKey
            path={path}
            licenseId={unit.licenseId}
            revision={d.revision}
            used={d.activation.used}
            close={() => setModal("")}
            refresh={refresh}
          />
        )}
        {modal === "key" && <Reveal path={path} close={() => setModal("")} />}
        {modal === "pair" && (
          <Pair
            path={path}
            productId={unit.productId}
            replacement={replacement}
            environments={terms.activation.environments}
            site={["SINGLE_SITE", "MULTI_SITE"].includes(terms.type)}
            close={() => {
              setReplacement(undefined);
              setModal("");
              refresh();
            }}
          />
        )}
      </section>
    </>
  );
}
function Inventory({ query }: { query: string }) {
  const page = usePages<Unit, { personalTransfers?: boolean; teamSeats?: boolean; enterpriseAgreements?: boolean }>(`/licensing/me/licenses?${query}`);
  const [selected, setSelected] = useState<Unit>();
  if (selected)
    return (
      <Detail
        unit={selected}
        back={() => setSelected(undefined)}
        changed={page.reload}
      />
    );
  if (!page.items) return <Loading {...page} />;
  return (
    <>
      {page.data?.personalTransfers && !query && <TransferInbox changed={page.reload} />}
      {page.data?.enterpriseAgreements && !query && <Agreements onPurchase={page.reload} />}
      {page.data?.teamSeats && !query && <TeamSeats onHandover={page.reload} />}
      {page.items.length > 0 && page.items[0].release && (
        <div className="flex justify-end">
          <button className={secondary} onClick={page.reload}>
            Refresh releases
          </button>
        </div>
      )}
      {!page.items.length ? (
        <div className={card}>
          <Empty
            title={
              query.includes("view=")
                ? "No matching software"
                : query
                  ? "No matching licenses"
                  : "No licenses yet"
            }
            text="Licenses appear here after successful payment for a managed digital product. Previous downloads remain in your library."
          >
            <Link href="/library" className={secondary}>
              Open digital library
            </Link>
          </Empty>
        </div>
      ) : (
        page.items.map((u) =>
          u.release ? (
            <UpdateCard
              key={u.licenseId}
              unit={u}
              release={u.release}
              open={() => setSelected(u)}
            />
          ) : (
            <button
              key={u.licenseId}
              className={`${card} flex w-full flex-wrap items-center gap-4 p-5 text-left hover:border-orange-500`}
              onClick={() => setSelected(u)}
            >
              <span className="min-w-0 flex-1 basis-56">
                <strong className="block text-lg">{u.productName}</strong>
                <span className={muted}>
                  {u.sellerName || `Seller #${u.sellerId}`} · {u.plan}
                  <br />
                  {u.orderNumber ?? "License issued to another payer"} · {date(u.purchasedAt)}
                </span>
              </span>
              <code className="text-sm">••••-{u.keySuffix}</code>
              <Badge value={u.status} />
              <span className="text-sm font-bold text-orange-800">
                Manage →
              </span>
            </button>
          ),
        )
      )}
      {page.pager}
    </>
  );
}
function Library() {
  const params = useSearchParams();
  const order = params?.get("orderId");
  const updates = params?.get("view") === "updates";
  const [releaseFilter, setReleaseFilter] = useState("updates");
  const [q, setQ] = useState("");
  const filter = new URLSearchParams();
  if (updates) filter.set("view", releaseFilter);
  if (q) filter.set("q", q);
  if (order) filter.set("orderId", order);
  return (
    <div className="mx-auto max-w-5xl space-y-5 py-3 text-slate-900 [overflow-wrap:anywhere]">
      <Link href="/library" className="text-sm font-semibold text-orange-800">
        ← Digital library
      </Link>
      <header>
        <h1 className="mb-2 text-3xl font-bold tracking-tight">
          {updates ? "Update Center" : "My Licenses"}
        </h1>
        <p className={muted}>
          {updates
            ? "Compare stable releases with your purchase, not the version currently installed. Access is checked again before download."
            : "Manage your software, installations and support coverage."}
        </p>
      </header>
      <nav
        aria-label="Software library"
        className="flex gap-5 border-b text-sm font-semibold"
      >
        {["My Licenses", "Update Center"].map((name, i) => (
          <Link
            key={name}
            href={i ? "/library/licenses?view=updates" : "/library/licenses"}
            aria-current={updates === Boolean(i) ? "page" : undefined}
            className={`border-b-2 pb-3 ${updates === Boolean(i) ? "border-orange-700 text-orange-800" : "border-transparent text-slate-600"}`}
          >
            {name}
          </Link>
        ))}
      </nav>
      {updates && (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Release filters"
        >
          {Object.entries({
            updates: "All software",
            newer: "Newer than purchase",
            security: "Latest is a security update",
          }).map(([value, text]) => (
            <button
              key={value}
              aria-pressed={releaseFilter === value}
              onClick={() => setReleaseFilter(value)}
              className={releaseFilter === value ? primary : secondary}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(String(new FormData(e.currentTarget).get("q")).trim());
        }}
      >
        <label className={`${label} grow`}>
          Product, seller or order number
          <input
            name="q"
            type="search"
            className={field}
            maxLength={100}
            placeholder="Search your licenses"
          />
        </label>
        <button className={primary}>Search</button>
      </form>
      {order && (
        <Link
          href={
            updates ? "/library/licenses?view=updates" : "/library/licenses"
          }
          className={secondary}
        >
          Order #{order} · Clear filter
        </Link>
      )}
      <Inventory key={filter.toString()} query={filter.toString()} />
      <aside className="rounded-xl bg-slate-100 p-4 text-sm">
        Need help with an order, payment or account?{" "}
        <Link
          href="/support"
          className="font-semibold text-orange-800 underline"
        >
          Contact Windels support
        </Link>{" "}
        regardless of product coverage.
      </aside>
    </div>
  );
}
export default function Licenses() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Suspense fallback={<p>Loading library…</p>}>
          <Library />
        </Suspense>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
