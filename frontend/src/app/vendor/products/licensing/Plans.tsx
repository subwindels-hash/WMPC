import { PolicyFields, PolicySummary, policyFromForm } from '@/components/licensing/LegalPolicy';
import Agreements from '@/components/licensing/Agreements';
import { useState } from 'react';
import {
  Badge,
  card,
  Duration,
  Empty,
  field,
  human,
  label,
  Loading,
  Modal,
  muted,
  Notice,
  period,
  primary,
  secondary,
  useAction,
  usePages,
  write,
  type Scope,
  type Term,
} from '@/components/licensing/shared';

import { kinds, names, quantity, type Terms } from '@/components/licensing/terms';
type Plan = {
  policyDecision?: 'APPROVED' | 'REJECTED';
  planId: string;
  revision: number;
  licenseRevisionId: number;
  terms: Terms;
  state: string;
};
const year: Term = { mode: 'FINITE', count: 12, unit: 'MONTH' };
const types = ['SINGLE_SITE', 'MULTI_SITE', 'DEVELOPER', 'EXTENDED', 'ENTERPRISE', 'UNLIMITED', 'LIFETIME'];
type Source = Pick<Plan, 'planId' | 'licenseRevisionId' | 'revision'> & { name: string; amount: string };
function Editor({
  product,
  plan,
  close,
  done,
  sources,
  policyRequired,
}: Scope & { policyRequired: boolean; sources: Source[]; plan?: Plan; close: () => void; done: () => void }) {
  const t = plan?.terms;
  const [type, setType] = useState(t?.type ?? types[0]);
  const [use, setUse] = useState<Term>(t?.use ?? { mode: 'PERPETUAL' }),
    [support, setSupport] = useState(t?.support ?? year),
    [updates, setUpdates] = useState(t?.updates ?? year);
  const action = useAction();
  return (
    <Modal title={plan ? 'New plan revision' : 'Create license plan'} busy={action.busy} close={close}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const limit = type === 'UNLIMITED' ? null : type === 'SINGLE_SITE' ? 1 : Number(f.get('limit'));
          const environments = f.getAll('env');
          action.run(async () => {
            if (!environments.length) throw new Error('Choose at least one environment.');
            await write(
              plan ? `/plans/${plan.planId}/revisions` : `/products/${product.productId}/plans`,
              {
                offer: 'BASE',
                ...(policyRequired ? { legalPolicy: policyFromForm(f, type) } : {}),
                name: f.get('name'),
                ...(product.upgrades && f.get('source') ? { upgradeFromRevisionId: Number(f.get('source')) } : {}),
                addOns: kinds
                  .filter((kind) => f.get(kind))
                  .map((kind) => ({
                    kind,
                    amount: Number(f.get(kind)).toFixed(2),
                    count: Number(f.get(kind + 'Count')),
                    unit: kind === 'ADD_SEATS' ? undefined : f.get(kind + 'Unit'),
                  })),
                type,
                price: {
                  currency: product.currency,
                  amount: product.packages ? Number(f.get('amount')).toFixed(2) : product.price,
                },
                activation: { required: true, limit, unlimited: limit === null, environments },
                use: type === 'LIFETIME' ? { mode: 'PERPETUAL' } : use,
                support,
                updates,
                offlineGraceHours: Number(f.get('offlineGraceHours')) || 0,
                terms: f.get('terms'),
                refundPolicy: f.get('refund'),
                responsePolicy: f.get('policy') || undefined,
                documentationUrl: f.get('docs') || undefined,
                delivery: {
                  days: Number(f.get('days')) || null,
                  maxDownloads: Number(f.get('downloads')) || null,
                },
              },
              plan?.revision,
            );
            done();
          }, 'Plan draft saved');
        }}
      >
        <p className={muted}>
          {product.name} · Paid base price {product.currency} {product.price}
        </p>
        {product.packages && (
          <label className={label}>
            Package price ({product.currency})
            <input
              className={field}
              name="amount"
              type="number"
              step="0.01"
              min={product.price}
              required
              defaultValue={t?.price.amount ?? product.price}
            />
            <span className={muted}>
              Publish a package at the listing price first. Keep one at that price to keep sales open. Up to ten
              packages.
            </span>
          </label>
        )}
        {product.upgrades && (
          <label className={label}>
            Offer an upgrade from
            <select className={field} name="source" defaultValue={t?.upgradeFromRevisionId ?? ''}>
              <option value="">No upgrade</option>
              {sources
                .filter((o) => o.planId !== plan?.planId)
                .map((o) => (
                  <option key={o.licenseRevisionId} value={o.licenseRevisionId}>
                    {o.name} v{o.revision} · NGN {o.amount} · #{o.licenseRevisionId}
                  </option>
                ))}
            </select>
            <span className={muted}>
              Eligible buyers pay the price difference with applicable tax. Increase the activation limit, keep
              perpetual use, matching policies and at least the same support and updates. Coverage runs from the
              original purchase.
            </span>
          </label>
        )}
        <label className={label}>
          Plan name
          <input className={field} name="name" defaultValue={t?.name} required maxLength={120} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            License type
            <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
              {types.map((v) => (
                <option key={v} value={v}>
                  {human(v)}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Activation limit
            {type === 'UNLIMITED' || type === 'SINGLE_SITE' ? (
              <span className={field}>{type === 'UNLIMITED' ? 'Unlimited' : '1'}</span>
            ) : (
              <input
                type="number"
                className={field}
                name="limit"
                required
                min={1}
                max={1000000}
                defaultValue={t?.activation.limit ?? 5}
              />
            )}
          </label>
        </div>
        <fieldset>
          <legend className={label}>Allowed environments</legend>
          <div className="my-2 flex flex-wrap gap-3">
            {['PRODUCTION', 'STAGING', 'DEVELOPMENT', 'LOCALHOST'].map((v) => (
              <label key={v} className="text-sm">
                <input
                  type="checkbox"
                  name="env"
                  value={v}
                  defaultChecked={(t?.activation.environments ?? ['PRODUCTION']).includes(v)}
                />{' '}
                {human(v)}
              </label>
            ))}
          </div>
          <p className={muted}>Every environment uses an activation slot.</p>
        </fieldset>
        <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
          {type === 'LIFETIME' ? <p>Usage: lifetime</p> : <Duration title="Usage" value={use} set={setUse} />}
          <Duration title="Support" optional value={support} set={setSupport} />
          <Duration title="Updates" optional value={updates} set={setUpdates} />
          <label className={label}>
            Offline verification grace (hours)
            <input className={field} name="offlineGraceHours" type="number" min={0} max={24} step={1}
              defaultValue={t?.offlineGraceHours ?? 0} />
            <span className={muted}>Zero keeps verification online-only. A cached signed decision can remain usable for at most 24 hours; revocations take effect when that lease expires.</span>
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Download window (days)
            <input
              className={field}
              name="days"
              type="number"
              min={1}
              max={36500}
              defaultValue={t?.delivery?.days ?? ''}
              placeholder="No expiry"
            />
          </label>
          <label className={label}>
            Download limit
            <input
              className={field}
              name="downloads"
              type="number"
              min={1}
              max={1000000}
              defaultValue={t?.delivery?.maxDownloads ?? ''}
              placeholder="Unlimited"
            />
          </label>
        </div>
        <fieldset className="space-y-3 rounded-xl border p-3">
          <legend className={label}>Optional renewals & add-ons</legend>
          <p className={muted}>
            Leave the price blank to disable an offer. Prices apply to eligible licenses on this plan, including
            earlier revisions. No automatic charges.
          </p>
          {kinds.map((kind) => {
            const current = t?.addOns?.find((o) => o.kind === kind);
            return (
              <div key={kind} className="grid grid-cols-3 gap-2 items-end">
                <label className={label}>
                  {names[kind]} ({product.currency})
                  <input
                    className={field}
                    type="number"
                    name={kind}
                    min="0.01"
                    step="0.01"
                    max="9999999999.99"
                    defaultValue={current?.amount}
                    placeholder="Off"
                  />
                </label>
                <label className={label}>
                  {kind === 'ADD_SEATS' ? 'Extra slots' : 'Duration'}
                  <input
                    className={field}
                    type="number"
                    aria-label={`${names[kind]} count`}
                    min={1}
                    max={kind === 'ADD_SEATS' ? 10000 : 3650}
                    name={kind + 'Count'}
                    defaultValue={current?.count ?? (kind === 'ADD_SEATS' ? 1 : 12)}
                  />
                </label>
                {kind !== 'ADD_SEATS' && (
                  <label className={label}>
                    Period
                    <select
                      className={field}
                      aria-label={`${names[kind]} period`}
                      name={kind + 'Unit'}
                      defaultValue={current?.unit ?? 'MONTH'}
                    >
                      <option value="MONTH">Months</option>
                      <option value="DAY">Days</option>
                    </select>
                  </label>
                )}
              </div>
            );
          })}
        </fieldset>
        <label className={label}>
          Support response policy
          <input className={field} name="policy" defaultValue={t?.responsePolicy} maxLength={1000} />
        </label>
        <label className={label}>
          Documentation URL
          <input
            className={field}
            name="docs"
            type="url"
            pattern="https://.*"
            defaultValue={t?.documentationUrl}
            maxLength={1000}
            placeholder="https://"
          />
        </label>
        {policyRequired && <PolicyFields policy={t?.legalPolicy} type={type} />}
        <label className={label}>
          License terms
          <textarea className={field} name="terms" defaultValue={t?.terms} required maxLength={10000} />
        </label>
        <label className={label}>
          Refund policy
          <textarea className={field} name="refund" defaultValue={t?.refundPolicy} required maxLength={5000} />
        </label>
        <Notice error={action.error} />
        <button className={primary} disabled={action.busy}>
          Save draft
        </button>
      </form>
    </Modal>
  );
}
export default function Plans(scope: Scope) {
  const { product, can } = scope;
  const page = usePages<
    Plan,
    { policyRequired?: boolean; upgradeSources?: Source[]; enterpriseAgreements?: boolean }
  >(`/products/${product.productId}/plans`);
  const [editor, setEditor] = useState<Plan | 'create'>(),
    [change, setChange] = useState<{ plan: Plan; state: string }>();
  const action = useAction();
  function done() {
    setEditor(undefined);
    setChange(undefined);
    page.first();
    scope.refresh();
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Plans & revisions</h2>
          <p className={muted}>New terms never change an existing purchase.</p>
        </div>
        {can('manage') && (
          <button className={primary} onClick={() => setEditor('create')}>
            ＋ Create plan
          </button>
        )}
      </div>
      {page.data?.enterpriseAgreements && can('publish') && <Agreements productId={product.productId} />}
      {!product.managed && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Managed sales are off. Publishing terms here won’t enable licensing at checkout.
        </p>
      )}
      {!page.items ? (
        <Loading {...page} />
      ) : !page.items.length ? (
        <Empty
          title="No plans yet"
          text="Create a paid plan to set installation limits and choose separate usage, support and update periods."
        />
      ) : (
        page.items.map((plan) => {
          const t = plan.terms;
          return (
            <article key={plan.licenseRevisionId} className={`${card} space-y-4 p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold">
                    {t.name || human(t.type)} · v{plan.revision}
                  </h3>
                  <p className={muted}>
                    {human(t.type)} · {t.price.currency} {t.price.amount}
                  </p>
                </div>
                <Badge value={plan.state} />
              </div>
              <dl className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-5">
                {[
                  String(t.activation.limit ?? 'Unlimited'),
                  period(t.use),
                  period(t.support),
                  period(t.updates),
                  `${t.offlineGraceHours ?? 0} hours`,
                ].map((v, i) => (
                  <div key={i}>
                    <dt className={muted}>{['Activations', 'Usage', 'Support', 'Updates', 'Offline grace'][i]}</dt>
                    <dd className="text-sm font-bold">{v}</dd>
                  </div>
                ))}
              </dl>
              {t.legalPolicy && (
                <>
                  <PolicySummary policy={t.legalPolicy} />
                  <p className="text-sm">
                    Policy review #{plan.licenseRevisionId} ·{' '}
                    {plan.policyDecision ? human(plan.policyDecision) : 'Awaiting independent review'}
                  </p>
                  {plan.policyDecision === 'REJECTED' && (
                    <p className={muted}>Retire this draft and submit a corrected revision.</p>
                  )}
                </>
              )}
              {t.upgradeFromRevisionId && (
                <p className={muted}>Upgrade from revision #{t.upgradeFromRevisionId} · Price difference</p>
              )}
              {t.addOns?.map((o) => (
                <p className="text-sm" key={o.kind}>
                  {names[o.kind]} · {quantity(o)} · {t.price.currency} {o.amount}
                </p>
              ))}
              <details className="space-y-2 whitespace-pre-wrap text-sm">
                <summary className="cursor-pointer font-semibold">Terms & policies</summary>
                <p>{t.activation.environments.map(human).join(', ')}</p>
                <p>{t.terms}</p>
                <p>Refunds: {t.refundPolicy}</p>
                <p>{t.responsePolicy}</p>
                <p>{t.documentationUrl}</p>
                <p>
                  Downloads: {t.delivery?.maxDownloads ?? 'Unlimited'} ·{' '}
                  {t.delivery?.days ? `${t.delivery.days} days` : 'No expiry'}
                </p>
              </details>
              <div className="flex flex-wrap gap-2">
                {can('manage') && plan.state !== 'DRAFT' && (
                  <button className={secondary} onClick={() => setEditor(plan)}>
                    New revision
                  </button>
                )}
                {can('publish') &&
                  plan.state === 'DRAFT' &&
                  (t.legalPolicy
                    ? plan.policyDecision === 'APPROVED' && page.data?.policyRequired
                    : !page.data?.policyRequired) && (
                    <button className={primary} onClick={() => setChange({ plan, state: 'PUBLISHED' })}>
                      Publish
                    </button>
                  )}
                {can('publish') && plan.state !== 'RETIRED' && (
                  <button className={secondary} onClick={() => setChange({ plan, state: 'RETIRED' })}>
                    Retire
                  </button>
                )}
              </div>
            </article>
          );
        })
      )}
      {page.pager}
      {editor && (
        <Editor
          {...scope}
          sources={page.data?.upgradeSources ?? []}
          policyRequired={!!page.data?.policyRequired}
          plan={editor === 'create' ? undefined : editor}
          close={() => setEditor(undefined)}
          done={done}
        />
      )}
      {change && (
        <Modal
          title={`${change.state === 'PUBLISHED' ? 'Publish' : 'Retire'} ${change.plan.terms.name} v${change.plan.revision}`}
          busy={action.busy}
          close={() => setChange(undefined)}
        >
          <p className={muted}>
            Publishing replaces any active revision. Retired revisions cannot be published again.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = new FormData(e.currentTarget).get('reason');
              const { plan, state } = change;
              action.run(async () => {
                await write(
                  `/plans/${plan.planId}/revisions/${plan.revision}/state`,
                  { state, reason },
                  plan.revision,
                );
                done();
              }, 'Plan updated');
            }}
          >
            <label className={label}>
              Reason
              <textarea name="reason" required minLength={3} maxLength={500} className={field} />
            </label>
            <Notice error={action.error} />
            <button className={primary} disabled={action.busy}>
              Confirm
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
