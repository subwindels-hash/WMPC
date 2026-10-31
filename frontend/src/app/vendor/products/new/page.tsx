'use client';
import { useEffect, useState } from 'react';
import ProductTypeSelector from '@/components/products/ProductTypeSelector';
import TypedProductBuilder from '@/components/products/TypedProductBuilder';
import ProductWizard, { type WizardKind } from '@/components/products/manager/ProductWizard';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';
import type { ProductType } from '@/lib/commerceTypes';
import ProtectedRoute from '@/components/auth/ProtectedRoute';

/**
 * Add New Product.
 * Physical/digital listings use the 9-step Product Management wizard.
 * Types whose checkout/delivery behaviour is owned by a dedicated engine
 * (services, bookings/rentals, courses, subscriptions, bundles…) keep using
 * the existing schema-driven TypedProductBuilder — nothing is duplicated.
 */
const KINDS: Array<{
  kind: string; icon: string; name: string; blurb: string;
  wizard?: WizardKind; typed?: string;
}> = [
  { kind: 'simple', icon: '📦', name: 'Simple Product', blurb: 'A single physical item with one price and stock count.', wizard: 'simple' },
  { kind: 'variable', icon: '🎨', name: 'Variable Product', blurb: 'Sizes, colours, storage… every combination gets its own SKU, price and stock.', wizard: 'variable' },
  { kind: 'configurable', icon: '🧩', name: 'Configurable Product', blurb: 'Buyer-built variants generated from attribute combinations (Colour × Size × Material).', wizard: 'configurable' },
  { kind: 'digital', icon: '💾', name: 'Digital Product', blurb: 'Secure downloadable files with license keys and download limits, delivered after payment.', wizard: 'digital' },
  { kind: 'wholesale', icon: '🏭', name: 'Wholesale Product', blurb: 'Tiered quantity pricing and minimum order quantities for B2B buyers.', wizard: 'wholesale' },
  { kind: 'preorder', icon: '🕒', name: 'Pre-order Product', blurb: 'Sell before release with a release date and backorder controls.', wizard: 'preorder' },
  { kind: 'auction', icon: '🔨', name: 'Auction Product', blurb: 'List now, then run timed bidding with deadlines in the auction engine.', wizard: 'auction' },
  { kind: 'bundle', icon: '🎁', name: 'Bundle Product', blurb: 'Several existing products sold together at one bundle price.', typed: 'BUNDLE' },
  { kind: 'grouped', icon: '🧺', name: 'Grouped Product', blurb: 'A curated group of related products (powered by the bundle engine).', typed: 'BUNDLE' },
  { kind: 'subscription', icon: '🔁', name: 'Subscription Product', blurb: 'Recurring billing cycles with trials, handled by the subscription engine.', typed: 'SUBSCRIPTION' },
  { kind: 'service', icon: '🧰', name: 'Service Product', blurb: 'Bookable professional services with intake forms and milestones.', typed: 'SERVICE' },
  { kind: 'rental', icon: '📅', name: 'Rental / Booking Product', blurb: 'Availability calendar, time slots and deposits via the booking engine.', typed: 'BOOKING' },
];

function NewProductPageInner() {
  const [mode, setMode] = useState<'select' | 'wizard' | 'typed' | 'more'>('select');
  const [wizardKind, setWizardKind] = useState<WizardKind>('simple');
  const [typedType, setTypedType] = useState<string>('PHYSICAL');
  const [selectorType, setSelectorType] = useState<ProductType | null>(null);
  const [draftId, setDraftId] = useState<number | undefined>();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const draft = params.get('draft');
    if (draft && Number.isSafeInteger(Number(draft))) {
      setDraftId(Number(draft));
      setMode('wizard');
      return;
    }
    const kindParam = params.get('kind');
    const kind = KINDS.find((k) => k.kind === kindParam);
    if (kind) {
      if (kind.wizard) { setWizardKind(kind.wizard); setMode('wizard'); }
      else if (kind.typed) { setTypedType(kind.typed); setMode('typed'); }
      return;
    }
    const requested = params.get('type')?.toUpperCase();
    if (requested === 'SERVICE' || requested === 'BOOKING') {
      setTypedType(requested);
      setMode('typed');
    }
  }, []);

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-5 p-4 sm:p-6">
      <ProductManagerNav />
      {mode === 'select' && (
        <>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Add New Product</h1>
            <p className="mt-1 text-xs text-slate-500">
              Choose what you are selling — WMPC loads the right fields, checkout behaviour and delivery rules for that type.
              Drafts autosave to your account, so you can finish on any device.
            </p>
          </div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {KINDS.map((k) => (
              <button
                key={k.kind}
                type="button"
                className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-[#c54300] hover:shadow-md"
                onClick={() => {
                  if (k.wizard) { setWizardKind(k.wizard); setMode('wizard'); }
                  else if (k.typed) { setTypedType(k.typed); setMode('typed'); }
                }}
              >
                <span className="text-2xl" aria-hidden>{k.icon}</span>
                <span className="mt-2 block text-sm font-black text-slate-900">{k.name}</span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">{k.blurb}</span>
                <span className="mt-2 inline-block text-[11px] font-black text-[#c54300]">Continue →</span>
              </button>
            ))}
          </div>
          <button type="button" className="text-xs font-bold text-[#c54300] underline" onClick={() => setMode('more')}>
            More product types (courses, memberships, streams, event tickets, animals…) →
          </button>
        </>
      )}

      {mode === 'more' && (
        <>
          <button type="button" className="text-xs font-bold text-[#c54300] underline" onClick={() => setMode('select')}>← Back to common types</button>
          <ProductTypeSelector
            value={selectorType ?? undefined}
            onChange={(v) => setSelectorType(v)}
            onContinue={(v) => { setTypedType(String(v)); setMode('typed'); }}
          />
        </>
      )}

      {mode === 'wizard' && (
        <>
          <button type="button" className="text-xs font-bold text-[#c54300] underline" onClick={() => setMode('select')}>← Choose a different product type</button>
          <h1 className="text-2xl font-black text-slate-900">Create product</h1>
          <ProductWizard kind={wizardKind} draftId={draftId} />
        </>
      )}

      {mode === 'typed' && (
        <TypedProductBuilder
          type={typedType}
          onBack={() => setMode('select')}
          onCreated={() => {
            if (new URLSearchParams(window.location.search).get('onboarding') === '1') {
              window.location.assign('/vendor/onboarding#product');
            }
          }}
        />
      )}
    </div>
  );
}

export default function NewProductPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <NewProductPageInner />
    </ProtectedRoute>
  );
}
