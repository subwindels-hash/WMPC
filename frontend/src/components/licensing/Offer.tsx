'use client';
import { AgreementText, type Agreement } from './AgreementText';
import { PolicySummary } from './LegalPolicy';
import Compatibility, { type Matrix } from '@/components/licensing/Compatibility';
import { useEffect, useState } from 'react';
import { field, human, label, Loading, muted, period, usePages } from './shared';
import { names, quantity, type Terms } from './terms';
import type { CartItem } from '@/types/store.types';
import api from '@/lib/api';

export function TermsView({ terms: t }: { terms: Terms }) {
  return (
    <div className="space-y-3 text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap justify-between gap-2">
        <strong>{human(t.type)}</strong>
        <strong>
          {t.price.currency} {t.price.amount} per license
        </strong>
      </div>
      <dl className="divide-y divide-slate-200 rounded-xl bg-slate-50 px-3">
        {[String(t.activation.limit ?? 'Unlimited'), period(t.use), period(t.support), period(t.updates)].map(
          (v, i) => (
            <div className="flex justify-between gap-3 py-1.5" key={i}>
              <dt>{['Activation slots', 'Usage', 'Technical support', 'Software updates'][i]}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ),
        )}
      </dl>
      <p>
        Activation required. {t.activation.environments.map(human).join(', ')}. Every environment counts toward the
        limit.
      </p>
      {!!t.addOns?.length && (
        <div className="rounded-lg border p-3">
          <strong>Optional add-ons · current prices before tax</strong>
          {t.addOns.map((o) => (
            <p key={o.kind}>
              {names[o.kind]} · {quantity(o)} · {t.price.currency} {o.amount}
            </p>
          ))}
          <p className={muted}>Only eligible rights can be renewed. Prices can change before renewal.</p>
        </div>
      )}
      <PolicySummary policy={t.legalPolicy} />
      <p>{t.responsePolicy}</p>
      {t.delivery && (
        <p>
          Downloads: {t.delivery.maxDownloads ?? 'unlimited'} ·{' '}
          {t.delivery.days ? `${t.delivery.days} days` : 'no expiry'}
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-semibold">License terms</summary>
        <p className="whitespace-pre-wrap">{t.terms}</p>
      </details>
      <details>
        <summary className="cursor-pointer font-semibold">Refund policy</summary>
        <p className="whitespace-pre-wrap">{t.refundPolicy}</p>
      </details>
      {t.documentationUrl?.startsWith('https://') && (
        <a
          className="block font-semibold text-orange-800 underline"
          href={t.documentationUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Seller documentation ↗
        </a>
      )}
      <p className={muted}>One-time purchase. No automatic billing.</p>
    </div>
  );
}
export type Acceptance = { acceptedAgreementDigest?: string; licenseAcceptance: 'PERSONAL_V1'; licenseRevisionId: number; acceptedTermsDigest: string };
type Offer = { agreement?: Agreement; licenseRevisionId: number; termsDigest: string; terms: Terms; revision: number };
export type PackageChoice = { productId: number; licenseRevisionId: number; label: string; amount: number };
export function licenseLineKey(i: CartItem) {
  return `${i.productId}:${i.licenseRevisionId ?? ''}`;
}
export function Offers({
  pinned,
  onPackage,
  productId,
  price,
  accept,
  accepted,
}: {
  pinned?: number;
  onPackage?: (choice: PackageChoice | null | undefined) => void;
  productId: number;
  price: number;
  accept?: (v?: Acceptance) => void;
  accepted?: Acceptance;
}) {
  const page = usePages<
    Offer,
    { packages?: boolean; stable?: { version: string; compatibility: Matrix | null } | null }
  >(`/licensing/products/${productId}/plans`);
  const hint = `wmpc:plan:${productId}`;
  const [id, setId] = useState<number>();
  useEffect(() => {
    try {
      setId(Number(sessionStorage.getItem(hint)));
    } catch {
      /* Storage is optional. */
    }
  }, [hint]);
  const packages = page.data?.packages;
  const selected = pinned
    ? (packages && page.items?.find((o) => o.licenseRevisionId === pinned)) || undefined
    : (page.items?.find((o) => o.licenseRevisionId === id) ?? page.items?.[0]);
  useEffect(() => {
    if (!onPackage) return;
    if (!selected) return onPackage(undefined);
    onPackage(
      packages
        ? {
            productId,
            licenseRevisionId: selected.licenseRevisionId,
            label: `${selected.terms.name} v${selected.revision}`,
            amount: Number(selected.terms.price.amount),
          }
        : null,
    );
  }, [selected, packages, productId, onPackage]);
  return (
    <section className="my-3 space-y-3 rounded-xl border border-orange-200 bg-white p-4 text-slate-900">
      <h3 className="font-bold">License plan</h3>
      {!page.items ? (
        <Loading {...page} />
      ) : (pinned && !selected) || (packages && accept && !pinned) ? (
        <p role="alert">
          Remove this line and{' '}
          <a className="underline" href={`/products/${productId}`}>
            choose a current package
          </a>{' '}
          before checkout.
        </p>
      ) : !selected ? (
        <p className={muted}>No matching plans on this page. A published plan is required before purchase.</p>
      ) : (
        <>
          {packages && !accept && (
            <ul className="divide-y text-sm">
              {page.items.map((o) => (
                <li key={o.licenseRevisionId} className="py-2">
                  <strong>
                    {o.terms.name} · {o.terms.price.currency} {o.terms.price.amount}
                  </strong>
                  <p>
                    Activations: {o.terms.activation.limit ?? 'Unlimited'} · Support: {period(o.terms.support)} ·
                    Updates: {period(o.terms.updates)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <label className={label}>
            {pinned ? 'Selected package' : 'Choose a plan'}
            <select
              className={field}
              disabled={!!pinned}
              value={selected.licenseRevisionId}
              onChange={(e) => {
                const value = Number(e.target.value);
                setId(value);
                accept?.();
                try {
                  sessionStorage.setItem(hint, String(value));
                } catch {
                  /* Re-select at checkout. */
                }
              }}
            >
              {page.items.map((o) => (
                <option key={o.licenseRevisionId} value={o.licenseRevisionId}>
                  {o.terms.name} · v{o.revision}
                  {packages && ` · ${o.terms.price.currency} ${o.terms.price.amount}`}
                </option>
              ))}
            </select>
          </label>
          {page.data?.stable && (
            <Compatibility version={page.data.stable.version} matrix={page.data.stable.compatibility} />
          )}
          <TermsView terms={selected.terms} />
          {accept && selected.agreement && <AgreementText agreement={selected.agreement} />}
          {(!packages || accept) && price !== Number(selected.terms.price.amount) ? (
            <p role="alert">This price does not match the license. Review the listing before checkout.</p>
          ) : accept && selected.terms.legalPolicy && !selected.agreement ? (
            <p role="alert">Agreement unavailable. Refresh before accepting these terms.</p>
          ) : accept ? (
            <label className="flex items-start gap-2 rounded-lg bg-orange-50 p-3 text-sm font-semibold">
              <input
                className="mt-1"
                type="checkbox"
                checked={
                  accepted?.licenseRevisionId === selected.licenseRevisionId &&
                  accepted.acceptedAgreementDigest === selected.agreement?.sha256 &&
                  accepted.acceptedTermsDigest === selected.termsDigest
                }
                onChange={(e) =>
                  accept(
                    e.target.checked
                      ? {
                          licenseAcceptance: 'PERSONAL_V1',
                          licenseRevisionId: selected.licenseRevisionId,
                          acceptedTermsDigest: selected.termsDigest,
                          ...(selected.agreement ? { acceptedAgreementDigest: selected.agreement.sha256 } : {}),
                        }
                      : undefined,
                  )
                }
              />
              I accept these license terms and refund policy for each unit.
            </label>
          ) : (
            <p className={muted}>Review and accept this plan at checkout.</p>
          )}
        </>
      )}
      {page.pager && <div onClickCapture={() => accept?.()}>{page.pager}</div>}
    </section>
  );
}

// Discover managed lines even when added via quick-buy, reorder or a saved cart.
export function useLicenseCheckout(items: CartItem[]) {
  const signature = items.map((i) => `${licenseLineKey(i)}:${i.quantity}:${i.price}`).join(',');
  const [state, setState] = useState<{ signature: string; ids: number[]; error?: boolean }>();
  const [retry, setRetry] = useState(0);
  const [selection, setSelection] = useState<Record<string, Acceptance | undefined>>({});
  useEffect(() => {
    const controller = new AbortController();
    setSelection({});
    const ids = [
      ...new Set(
        signature
          .split(',')
          .map((i) => Number(i.split(':')[0]))
          .filter(Boolean),
      ),
    ];
    (async () => {
      const managed: number[] = [];
      for (let i = 0; i < ids.length; i += 100) {
        const res = await api.get('/licensing/me/managed-products', {
          params: { ids: ids.slice(i, i + 100).join(',') },
          signal: controller.signal,
        });
        managed.push(...res.data.data);
      }
      if (!controller.signal.aborted) setState({ signature, ids: managed });
    })().catch(() => {
      if (!controller.signal.aborted) setState({ signature, ids: [], error: true });
    });
    return () => controller.abort();
  }, [signature, retry]);
  const ready = state?.signature === signature && !state.error;
  const ids = ready ? state.ids : [];
  const lines = items.filter((i) => ids.includes(i.productId));
  const duplicate = new Set(lines.map(licenseLineKey)).size !== lines.length;
  const missing = ready && items.some((i) => i.licenseRevisionId && !ids.includes(i.productId));
  const valid = ready && !missing && !duplicate && lines.every((i) => !!selection[licenseLineKey(i)]);
  const panel = !ready ? (
    state?.error ? (
      <button
        className="text-sm text-red-800 underline"
        onClick={() => {
          setState(undefined);
          setRetry((n) => n + 1);
        }}
      >
        Could not check license terms. Retry
      </button>
    ) : (
      <p role="status">Checking purchase terms…</p>
    )
  ) : missing ? (
    <p role="alert">A package is no longer available. Remove it from your cart.</p>
  ) : duplicate ? (
    <p role="alert">Combine quantities into one cart line per license package.</p>
  ) : (
    lines.map((i) => (
      <div key={`${signature}-${licenseLineKey(i)}`}>
        <h2 className="font-bold">
          {i.name} × {i.quantity}
        </h2>
        <Offers
          productId={i.productId}
          pinned={i.licenseRevisionId}
          price={i.price}
          accepted={selection[licenseLineKey(i)]}
          accept={(v) => setSelection((prev) => ({ ...prev, [licenseLineKey(i)]: v }))}
        />
      </div>
    ))
  );
  return {
    valid,
    ids,
    panel,
    selection,
    refresh: () => {
      setState(undefined);
      setRetry((n) => n + 1);
    },
  };
}
