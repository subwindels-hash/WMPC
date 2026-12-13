'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { adminProductsApi, vendorProductsApi, type CategoryAttributeDef, type PostingLimits } from '@/lib/vendorProducts';
import { formatMoneyDisplay } from '@/components/marketplace/formatMoney';
import CategoryCascade from './CategoryCascade';
import RichTextEditor from './RichTextEditor';
import MediaManagerPro, { type WizardMedia, type WizardDocument } from './MediaManagerPro';
import VariationGenerator, { type WizardVariation } from './VariationGenerator';
import { QualityPanel, AiAssistPanel, BarcodeScanner, type QualityData } from './AssistPanels';

export type WizardKind = 'simple' | 'variable' | 'wholesale' | 'preorder' | 'digital' | 'auction' | 'configurable';

const STEPS = ['Basic information', 'Images & media', 'Pricing & offers', 'Variations', 'Inventory', 'Shipping & delivery', 'Specifications', 'SEO & discovery', 'Review & publish'];

interface FormState {
  productId?: number; productType: string; saleMode: string;
  name: string; subtitle: string; shortDescription: string; description: string;
  categoryId: number | null; categoryPath: string; brandName: string; manufacturer: string;
  modelNumber: string; sku: string; barcode: string; barcodeFormat: string;
  condition: string; countryOfOrigin: string; warrantyInfo: string;
  price: string; salePrice: string; compareAtPrice: string; costPrice: string; wholesalePrice: string; currency: string;
  promotionStartsAt: string; promotionEndsAt: string;
  minOrderQty: string; maxOrderQty: string; taxClass: string; taxInclusive: boolean; negotiable: boolean;
  pricingTiers: Array<{ minQty: string; maxQty: string; price: string }>;
  stock: string; lowStockThreshold: string; allowBackorder: boolean; allowPreorder: boolean; preorderReleaseAt: string;
  tags: string;
  media: WizardMedia[]; documents: WizardDocument[]; videoUrls: string[]; images360: Array<{ url: string; position: number }>;
  variations: WizardVariation[];
  attributes: Array<{ name: string; value: string }>;
  weightGrams: string; lengthCm: string; widthCm: string; heightCm: string; shipClass: string; packageType: string;
  hazmat: boolean; temperatureSensitive: boolean; pickupAvailable: boolean; handlingDays: string;
  shippingRules: Array<{ zone: string; baseRate: string; perKgRate: string; freeThreshold: string; deliveryMin: string; deliveryMax: string }>;
  seoTitle: string; seoDescription: string; seoSlug: string; canonicalUrl: string; metaKeywords: string;
  ogTitle: string; ogDescription: string; ogImage: string; noIndex: boolean;
  digitalFileUrl: string; digitalFileSize: number | undefined; digitalContentType: string;
  licenseEnabled: boolean; maxDownloads: string; expiryDays: string;
}

const EMPTY: FormState = {
  productType: 'PHYSICAL', saleMode: 'BUY_NOW',
  name: '', subtitle: '', shortDescription: '', description: '',
  categoryId: null, categoryPath: '', brandName: '', manufacturer: '', modelNumber: '', sku: '', barcode: '', barcodeFormat: 'EAN_13',
  condition: 'NEW', countryOfOrigin: '', warrantyInfo: '',
  price: '', salePrice: '', compareAtPrice: '', costPrice: '', wholesalePrice: '', currency: 'NGN',
  promotionStartsAt: '', promotionEndsAt: '',
  minOrderQty: '1', maxOrderQty: '', taxClass: 'STANDARD', taxInclusive: false, negotiable: false,
  pricingTiers: [], stock: '0', lowStockThreshold: '5', allowBackorder: false, allowPreorder: false, preorderReleaseAt: '',
  tags: '', media: [], documents: [], videoUrls: [], images360: [], variations: [], attributes: [],
  weightGrams: '', lengthCm: '', widthCm: '', heightCm: '', shipClass: 'standard', packageType: '',
  hazmat: false, temperatureSensitive: false, pickupAvailable: false, handlingDays: '1',
  shippingRules: [],
  seoTitle: '', seoDescription: '', seoSlug: '', canonicalUrl: '', metaKeywords: '', ogTitle: '', ogDescription: '', ogImage: '', noIndex: false,
  digitalFileUrl: '', digitalFileSize: undefined, digitalContentType: '', licenseEnabled: false, maxDownloads: '', expiryDays: '',
};

const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

function errMsg(e: unknown, fallback: string): string {
  const m = (e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
  return m || fallback;
}

export default function ProductWizard({ kind = 'simple', productId, draftId: initialDraftId, onCreated, adminMode = false }: {
  kind?: WizardKind; productId?: number; draftId?: number; onCreated?: (id: number) => void; adminMode?: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(Boolean(productId || initialDraftId));
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<number | undefined>(productId);
  const [status, setStatus] = useState<string>('DRAFT');
  const [quality, setQuality] = useState<QualityData | null>(null);
  const [limits, setLimits] = useState<PostingLimits | null>(null);
  const [bgRemoval, setBgRemoval] = useState(false);
  const [attrDefs, setAttrDefs] = useState<CategoryAttributeDef[]>([]);
  const [draftId, setDraftId] = useState<number | undefined>(initialDraftId);
  const [draftSavedAt, setDraftSavedAt] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [missing, setMissing] = useState<string[]>([]);
  const [scheduleAt, setScheduleAt] = useState('');
  const hydrated = useRef(false);
  const formRef = useRef(form);
  formRef.current = form;

  const set = useCallback((patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch })), []);
  const isDigital = form.productType === 'DIGITAL' || kind === 'digital';
  const isVariable = kind === 'variable' || kind === 'configurable';
  const discountPct = useMemo(() => {
    const p = Number(form.price); const s = Number(form.salePrice);
    return p > 0 && s > 0 && s < p ? Math.round((1 - s / p) * 100) : 0;
  }, [form.price, form.salePrice]);
  const cover = form.media.find((m) => m.isPrimary && m.type === 'image') ?? form.media.find((m) => m.type === 'image');

  // ---- hydrate (edit / draft) ----
  useEffect(() => {
    let cancelled = false;
    vendorProductsApi.capabilities().then((c) => { if (!cancelled) { setLimits(c.limits); setBgRemoval(c.backgroundRemovalConfigured); } }).catch(() => undefined);
    async function hydrate() {
      try {
        if (initialDraftId) {
          const draft = await vendorProductsApi.getDraft(initialDraftId);
          if (cancelled) return;
          setForm({ ...EMPTY, ...(draft.payload as Partial<FormState>) });
          setStep(draft.step ?? 0);
          if (draft.product_id) setSavedId(draft.product_id);
        } else if (productId) {
          const { product: p, quality: q } = await (adminMode ? adminProductsApi.detail(productId) : vendorProductsApi.detail(productId)) as unknown as { product: Record<string, any>; quality: QualityData };
          if (cancelled) return;
          setQuality(q); setStatus(p.status);
          setForm({
            ...EMPTY,
            productId: p.id, productType: p.product_type, saleMode: p.sale_mode ?? 'BUY_NOW',
            name: p.name, subtitle: str(p.subtitle), shortDescription: str(p.short_description), description: str(p.description),
            categoryId: p.category_id, categoryPath: p.category?.name ?? '', brandName: p.brand?.name ?? '', manufacturer: str(p.manufacturer),
            modelNumber: str(p.model_number), sku: str(p.sku), barcode: p.barcodes?.[0]?.code ?? '', barcodeFormat: p.barcodes?.[0]?.format ?? 'EAN_13',
            condition: p.condition ?? 'NEW', countryOfOrigin: str(p.country_of_origin), warrantyInfo: str(p.warranty_info),
            price: str(p.price), salePrice: str(p.sale_price), compareAtPrice: str(p.compare_at_price), costPrice: str(p.cost_price),
            wholesalePrice: str(p.wholesale_price), currency: p.currency ?? 'NGN',
            promotionStartsAt: p.promotion_starts_at ? String(p.promotion_starts_at).slice(0, 16) : '',
            promotionEndsAt: p.promotion_ends_at ? String(p.promotion_ends_at).slice(0, 16) : '',
            minOrderQty: str(p.min_order_qty ?? 1), maxOrderQty: str(p.max_order_qty), taxClass: p.tax_class ?? 'STANDARD',
            taxInclusive: Boolean(p.tax_inclusive), negotiable: Boolean(p.negotiable),
            pricingTiers: (p.pricing_rules ?? []).filter((r: any) => ['tier', 'quantity', 'wholesale'].includes(r.rule_type))
              .map((r: any) => ({ minQty: str(r.min_qty), maxQty: str(r.max_qty), price: str(r.price) })),
            stock: str(p.inventory?.quantity ?? p.stock ?? 0), lowStockThreshold: str(p.inventory?.low_stock_threshold ?? 5),
            allowBackorder: Boolean(p.allow_backorder), allowPreorder: Boolean(p.allow_preorder),
            preorderReleaseAt: p.preorder_release_at ? String(p.preorder_release_at).slice(0, 16) : '',
            tags: (p.tags ?? []).join(', '),
            media: (p.media ?? []).map((m: any) => ({ url: m.url, type: m.type, alt: m.alt ?? '', isPrimary: m.is_primary, variants: m.variants ?? undefined, contentHash: m.content_hash ?? undefined, width: m.width ?? undefined, height: m.height ?? undefined })),
            documents: (p.documents ?? []).map((d: any) => ({ url: d.url, name: d.name, docType: d.doc_type })),
            videoUrls: (p.videos ?? []).map((v: any) => v.url),
            images360: (p.images_360 ?? []).map((i: any) => ({ url: i.url, position: i.position })),
            variations: (p.variations ?? []).map((v: any) => ({
              sku: v.sku ?? undefined, barcode: v.barcode ?? undefined, name: v.name, attributes: v.attributes ?? {},
              regularPrice: v.regular_price ? Number(v.regular_price) : undefined, salePrice: v.sale_price ? Number(v.sale_price) : undefined,
              stock: v.stock, weightGrams: v.weight_grams ?? undefined, imageUrl: v.image_url ?? undefined, isActive: v.is_active,
            })),
            attributes: (p.attributes ?? []).map((a: any) => ({ name: a.name, value: a.value })),
            weightGrams: str(p.shipping_profile?.weight_grams), lengthCm: str(p.shipping_profile?.length_cm),
            widthCm: str(p.shipping_profile?.width_cm), heightCm: str(p.shipping_profile?.height_cm),
            shipClass: p.shipping_profile?.ship_class ?? 'standard', packageType: str(p.shipping_profile?.package_type),
            hazmat: Boolean(p.shipping_profile?.hazmat), temperatureSensitive: Boolean(p.shipping_profile?.temperature_sensitive),
            shippingRules: (p.shipping_rules ?? []).map((r: any) => ({
              zone: r.zone, baseRate: str(r.base_rate), perKgRate: str(r.per_kg_rate), freeThreshold: str(r.free_threshold),
              deliveryMin: str(r.delivery_min), deliveryMax: str(r.delivery_max),
            })),
            seoTitle: str(p.seo?.seo_title), seoDescription: str(p.seo?.seo_description), seoSlug: str(p.seo?.slug),
            canonicalUrl: str(p.seo?.canonical_url), metaKeywords: (p.seo?.meta_keywords ?? []).join(', '),
            ogTitle: str(p.seo?.og_title), ogDescription: str(p.seo?.og_description), ogImage: str(p.seo?.og_image),
            digitalFileUrl: str(p.digital_product?.file_url), digitalFileSize: p.digital_product?.file_size_bytes ?? undefined,
            digitalContentType: str(p.digital_product?.content_type), licenseEnabled: Boolean(p.digital_product?.license_enabled),
            maxDownloads: str(p.digital_product?.max_downloads), expiryDays: str(p.digital_product?.expiry_days),
          });
        } else {
          setForm({
            ...EMPTY,
            productType: kind === 'digital' ? 'DIGITAL' : 'PHYSICAL',
            saleMode: kind === 'auction' ? 'AUCTION' : 'BUY_NOW',
            allowPreorder: kind === 'preorder',
            pricingTiers: kind === 'wholesale'
              ? [{ minQty: '1', maxQty: '9', price: '' }, { minQty: '10', maxQty: '49', price: '' }, { minQty: '50', maxQty: '', price: '' }]
              : [],
          });
        }
      } catch (e) {
        if (!cancelled) setLoadError(errMsg(e, 'This product could not be opened for editing.'));
      } finally {
        if (!cancelled) { setLoading(false); hydrated.current = true; }
      }
    }
    hydrate();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- category attribute definitions ----
  useEffect(() => {
    if (!form.categoryId) { setAttrDefs([]); return; }
    let cancelled = false;
    vendorProductsApi.categoryAttributes(form.categoryId).then((defs) => { if (!cancelled) setAttrDefs(defs); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [form.categoryId]);

  // ---- autosave draft (database-backed) ----
  useEffect(() => {
    if (!hydrated.current || savedId) return; // edits of saved products save explicitly
    const t = setTimeout(async () => {
      const f = formRef.current;
      if (!f.name.trim() && !f.media.length && !f.price) return;
      try {
        const saved = await vendorProductsApi.saveDraft({ draftId, title: f.name.trim() || 'Untitled product', step, payload: f as unknown as Record<string, unknown> });
        setDraftId(saved.id);
        setDraftSavedAt(new Date().toLocaleTimeString());
      } catch { /* offline: next change retries */ }
    }, 2500);
    return () => clearTimeout(t);
  }, [form, step, draftId, savedId]);

  function buildPayload(): Record<string, unknown> {
    const f = form;
    return {
      productId: savedId, draftId,
      name: f.name.trim(), subtitle: f.subtitle || undefined, shortDescription: f.shortDescription || undefined,
      description: f.description || undefined,
      categoryId: f.categoryId ?? undefined, brandName: f.brandName || undefined, manufacturer: f.manufacturer || undefined,
      modelNumber: f.modelNumber || undefined, sku: f.sku || undefined,
      barcode: f.barcode || undefined, barcodeFormat: f.barcode ? f.barcodeFormat : undefined,
      productType: f.productType, condition: f.condition, countryOfOrigin: f.countryOfOrigin || undefined,
      warrantyInfo: f.warrantyInfo || undefined,
      price: Number(f.price), salePrice: num(f.salePrice), compareAtPrice: num(f.compareAtPrice),
      costPrice: num(f.costPrice), wholesalePrice: num(f.wholesalePrice), currency: f.currency.toUpperCase(),
      promotionStartsAt: f.promotionStartsAt || undefined, promotionEndsAt: f.promotionEndsAt || undefined,
      minOrderQty: num(f.minOrderQty), maxOrderQty: num(f.maxOrderQty), taxClass: f.taxClass,
      taxInclusive: f.taxInclusive, negotiable: f.negotiable,
      pricingTiers: f.pricingTiers.filter((t) => t.price).map((t) => ({ minQty: Number(t.minQty), maxQty: num(t.maxQty), price: Number(t.price) })),
      stock: num(f.stock), lowStockThreshold: num(f.lowStockThreshold),
      allowBackorder: f.allowBackorder, allowPreorder: f.allowPreorder, preorderReleaseAt: f.preorderReleaseAt || undefined,
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
      media: f.media, documents: f.documents, videoUrls: f.videoUrls, images360: f.images360,
      variations: f.variations,
      attributes: f.attributes.filter((a) => a.name.trim() && a.value.trim()),
      shipping: isDigital ? undefined : {
        weightGrams: num(f.weightGrams) ? Math.trunc(num(f.weightGrams)!) : undefined,
        lengthCm: num(f.lengthCm), widthCm: num(f.widthCm), heightCm: num(f.heightCm),
        shipClass: f.shipClass, packageType: [f.packageType, f.pickupAvailable ? 'pickup-available' : '', f.handlingDays ? `handling-${f.handlingDays}d` : ''].filter(Boolean).join('|') || undefined,
        hazmat: f.hazmat, temperatureSensitive: f.temperatureSensitive,
        rules: f.shippingRules.filter((r) => r.zone).map((r) => ({
          zone: r.zone, baseRate: Number(r.baseRate || 0), perKgRate: num(r.perKgRate),
          freeThreshold: num(r.freeThreshold), deliveryMin: num(r.deliveryMin), deliveryMax: num(r.deliveryMax),
        })),
      },
      seo: {
        seoTitle: f.seoTitle || undefined, seoDescription: f.seoDescription || undefined, slug: f.seoSlug || undefined,
        canonicalUrl: f.canonicalUrl || undefined, metaKeywords: f.metaKeywords.split(',').map((k) => k.trim()).filter(Boolean),
        ogTitle: f.ogTitle || undefined, ogDescription: f.ogDescription || undefined, ogImage: f.ogImage || undefined, noIndex: f.noIndex,
      },
      digital: isDigital && f.digitalFileUrl ? {
        fileUrl: f.digitalFileUrl, fileSizeBytes: f.digitalFileSize, contentType: f.digitalContentType || undefined,
        licenseEnabled: f.licenseEnabled, maxDownloads: num(f.maxDownloads), expiryDays: num(f.expiryDays),
      } : undefined,
    };
  }

  async function save(): Promise<number | null> {
    setError('');
    if (form.name.trim().length < 2) { setError('Enter a product name of at least 2 characters (Step 1).'); setStep(0); return null; }
    if (!(Number(form.price) > 0)) { setError('Enter a price greater than zero (Step 3).'); setStep(2); return null; }
    setSaving(true);
    try {
      const payload = buildPayload();
      const result = adminMode && savedId ? await adminProductsApi.save(savedId, payload) : await vendorProductsApi.save(payload);
      setSavedId(result.product.id);
      setDraftId(undefined);
      setNotice('Product saved.');
      const detail = await vendorProductsApi.detail(result.product.id).catch(() => null);
      if (detail) { setQuality(detail.quality as QualityData); setStatus((detail.product as { status?: string }).status ?? status); }
      onCreated?.(result.product.id);
      return result.product.id;
    } catch (e) {
      setError(errMsg(e, 'The product could not be saved. Your entries are kept — fix the issue and retry.'));
      return null;
    } finally { setSaving(false); }
  }

  async function act(action: string) {
    setError(''); setMissing([]);
    const id = savedId ?? (await save());
    if (!id) return;
    if (action === 'save_draft') { setNotice('Saved as draft.'); return; }
    setSaving(true);
    try {
      if (action !== 'save_draft') await (adminMode ? adminProductsApi.save(id, { ...buildPayload(), productId: id }) : vendorProductsApi.save({ ...buildPayload(), productId: id }));
      const check = await vendorProductsApi.publishCheck(id);
      if (!check.ok && action !== 'archive' && action !== 'unpublish') { setMissing(check.missing); setSaving(false); return; }
      const out = await vendorProductsApi.publish(id, action, action === 'schedule' ? { scheduledAt: scheduleAt } : {});
      setStatus(out.product.status);
      setNotice(out.routedToReview
        ? 'Submitted for approval — this marketplace reviews new listings before they go live.'
        : action === 'publish_now' ? '🎉 Product is live on the marketplace.'
        : action === 'submit_review' ? 'Submitted for approval. You will be notified of the decision.'
        : action === 'schedule' ? `Scheduled to publish at ${scheduleAt}.`
        : `Done — status is now ${out.product.status}.`);
    } catch (e) {
      setError(errMsg(e, 'That action could not be completed.'));
    } finally { setSaving(false); }
  }

  function applyAi(target: string, value: string) {
    if (target === 'tags') set({ tags: value.replace(/\n/g, ', ') });
    else if (target === 'description') set({ description: value.split(/\n{2,}/).map((p) => (p.trim().startsWith('<') ? p : `<p>${p}</p>`)).join('') });
    else set({ [target]: value.trim() } as Partial<FormState>);
  }

  const field = 'mt-1 block w-full min-w-0 rounded-md border border-slate-300 px-2.5 py-2 text-sm focus:border-[#c54300] focus:outline-none';
  const lbl = 'block min-w-0 text-xs font-semibold text-slate-700';
  const btn = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-bold transition disabled:opacity-50';
  const primary = `${btn} bg-[#c54300] text-white hover:bg-[#a53600]`;
  const secondary = `${btn} border border-slate-300 bg-white text-slate-800 hover:border-[#c54300] hover:text-[#c54300]`;

  if (loading) return <p className="p-6 text-sm text-slate-500">Loading product editor…</p>;
  if (loadError) return <p role="alert" className="m-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</p>;

  return (
    <div className="min-w-0">
      {/* Stepper */}
      <ol className="flex gap-1 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Product creation steps">
        {STEPS.map((s, i) => (
          <li key={s} className="shrink-0">
            <button type="button" onClick={() => setStep(i)} aria-current={step === i ? 'step' : undefined}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold whitespace-nowrap ${step === i ? 'bg-[#c54300] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>
      <p className="text-[11px] text-slate-500" aria-live="polite">
        Status: <strong>{status}</strong>
        {draftSavedAt && !savedId ? ` · Draft autosaved at ${draftSavedAt} (stored in your account, not just this browser)` : ''}
        {kind === 'auction' ? ' · Auction listing: after publishing, set bidding dates in My Auctions.' : ''}
      </p>
      {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{notice}</p>}
      {missing.length > 0 && (
        <div role="alert" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <strong>Before publishing, fix:</strong>
          <ul className="mt-1 list-inside list-disc">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}

      <div className="mt-3 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {step === 0 && (
            <section aria-label="Basic information" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <label className={`${lbl} sm:col-span-2`}>Product name *
                  <input className={field} value={form.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Samsung Galaxy A55 5G — 256GB, Dual SIM" />
                </label>
                <label className={`${lbl} sm:col-span-2`}>Subtitle
                  <input className={field} value={form.subtitle} maxLength={300} onChange={(e) => set({ subtitle: e.target.value })} placeholder="One-line selling point" />
                </label>
                <label className={`${lbl} sm:col-span-2`}>Short description
                  <textarea className={field} rows={2} maxLength={500} value={form.shortDescription} onChange={(e) => set({ shortDescription: e.target.value })} placeholder="Shown in search results and on the product card" />
                </label>
              </div>
              <CategoryCascade value={form.categoryId} onChange={(id, path) => set({ categoryId: id, categoryPath: path })} />
              <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className={lbl}>Brand<input className={field} value={form.brandName} onChange={(e) => set({ brandName: e.target.value })} /></label>
                <label className={lbl}>Manufacturer<input className={field} value={form.manufacturer} onChange={(e) => set({ manufacturer: e.target.value })} /></label>
                <label className={lbl}>Model number<input className={field} value={form.modelNumber} onChange={(e) => set({ modelNumber: e.target.value })} /></label>
                <label className={lbl}>Your SKU<input className={field} value={form.sku} onChange={(e) => set({ sku: e.target.value })} placeholder="Unique in your catalogue" /></label>
                <label className={lbl}>Condition
                  <select className={field} value={form.condition} onChange={(e) => set({ condition: e.target.value })}>
                    <option value="NEW">New</option><option value="REFURBISHED">Refurbished</option>
                    <option value="USED_LIKE_NEW">Used — like new</option><option value="USED_GOOD">Used — good</option>
                    <option value="USED_ACCEPTABLE">Used — acceptable</option><option value="FOR_PARTS">For parts / not working</option>
                  </select>
                </label>
                <label className={lbl}>Country of origin<input className={field} value={form.countryOfOrigin} onChange={(e) => set({ countryOfOrigin: e.target.value })} placeholder="Country of manufacture or origin" /></label>
                <label className={`${lbl} sm:col-span-2`}>Warranty<input className={field} value={form.warrantyInfo} onChange={(e) => set({ warrantyInfo: e.target.value })} placeholder="e.g. 12 months manufacturer warranty" /></label>
                <label className={lbl}>Barcode format
                  <select className={field} value={form.barcodeFormat} onChange={(e) => set({ barcodeFormat: e.target.value })}>
                    {['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'GTIN_14', 'CODE_128', 'QR', 'OTHER'].map((f) => <option key={f}>{f}</option>)}
                  </select>
                </label>
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold">Barcode (EAN / UPC / ISBN / GTIN)</p>
                <BarcodeScanner onDetected={(code) => set({ barcode: code })} />
                {form.barcode && <p className="mt-1 text-[11px] text-slate-500">Recorded barcode: <strong>{form.barcode}</strong></p>}
              </div>
              <RichTextEditor value={form.description} onChange={(html) => set({ description: html })} />
              <AiAssistPanel context={{ name: form.name, description: form.description, shortDescription: form.shortDescription, brand: form.brandName, categoryPath: form.categoryPath, attributes: form.attributes }} onApply={applyAi} />
            </section>
          )}

          {step === 1 && (
            <section aria-label="Images and media" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <MediaManagerPro
                media={form.media} documents={form.documents} videoUrls={form.videoUrls} images360={form.images360}
                limits={limits} bgRemovalConfigured={bgRemoval}
                onChange={(patch) => set(patch as Partial<FormState>)}
              />
              {isDigital && (
                <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <legend className="px-1 text-xs font-bold">Downloadable file (delivered securely after payment)</legend>
                  <DigitalFileField
                    url={form.digitalFileUrl}
                    onUploaded={(url, size, mime) => set({ digitalFileUrl: url, digitalFileSize: size, digitalContentType: mime ?? '' })}
                  />
                  <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-3">
                    <label className={lbl}>Max downloads per buyer<input type="number" min="1" className={field} value={form.maxDownloads} onChange={(e) => set({ maxDownloads: e.target.value })} placeholder="Unlimited" /></label>
                    <label className={lbl}>Access expiry (days)<input type="number" min="1" className={field} value={form.expiryDays} onChange={(e) => set({ expiryDays: e.target.value })} placeholder="Never" /></label>
                    <label className="flex items-center gap-2 pt-5 text-xs font-semibold"><input type="checkbox" checked={form.licenseEnabled} onChange={(e) => set({ licenseEnabled: e.target.checked })} /> Issue license keys</label>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">Files are served only to buyers with granted access through the existing digital-download system (download caps and license keys enforced server-side).</p>
                </fieldset>
              )}
            </section>
          )}

          {step === 2 && (
            <section aria-label="Pricing and offers" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className={lbl}>Regular price *<input type="number" min="0" step="0.01" className={field} value={form.price} onChange={(e) => set({ price: e.target.value })} /></label>
                <label className={lbl}>Sale price<input type="number" min="0" step="0.01" className={field} value={form.salePrice} onChange={(e) => set({ salePrice: e.target.value })} /></label>
                <label className={lbl}>Discount<input className={field} readOnly value={discountPct ? `${discountPct}% off` : '—'} aria-label="Discount percentage (calculated)" /></label>
                <label className={lbl}>Compare-at price<input type="number" min="0" step="0.01" className={field} value={form.compareAtPrice} onChange={(e) => set({ compareAtPrice: e.target.value })} /></label>
                <label className={lbl}>Wholesale price<input type="number" min="0" step="0.01" className={field} value={form.wholesalePrice} onChange={(e) => set({ wholesalePrice: e.target.value })} /></label>
                <label className={lbl}>Cost price <span className="font-normal text-slate-400">(private — never shown to buyers)</span><input type="number" min="0" step="0.01" className={field} value={form.costPrice} onChange={(e) => set({ costPrice: e.target.value })} /></label>
                <label className={lbl}>Currency
                  <select className={field} value={form.currency} onChange={(e) => set({ currency: e.target.value })}>
                    {['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR'].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className={lbl}>Promotion starts<input type="datetime-local" className={field} value={form.promotionStartsAt} onChange={(e) => set({ promotionStartsAt: e.target.value })} /></label>
                <label className={lbl}>Promotion ends<input type="datetime-local" className={field} value={form.promotionEndsAt} onChange={(e) => set({ promotionEndsAt: e.target.value })} /></label>
                <label className={lbl}>Min order qty<input type="number" min="1" className={field} value={form.minOrderQty} onChange={(e) => set({ minOrderQty: e.target.value })} /></label>
                <label className={lbl}>Max order qty<input type="number" min="1" className={field} value={form.maxOrderQty} onChange={(e) => set({ maxOrderQty: e.target.value })} placeholder="No limit" /></label>
                <label className={lbl}>Tax class
                  <select className={field} value={form.taxClass} onChange={(e) => set({ taxClass: e.target.value })}>
                    <option value="STANDARD">Standard VAT</option><option value="REDUCED">Reduced</option><option value="ZERO">Zero-rated</option><option value="EXEMPT">Exempt</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 pt-5 text-xs font-semibold"><input type="checkbox" checked={form.taxInclusive} onChange={(e) => set({ taxInclusive: e.target.checked })} /> Prices include tax</label>
                <label className="flex items-center gap-2 pt-5 text-xs font-semibold"><input type="checkbox" checked={form.negotiable} onChange={(e) => set({ negotiable: e.target.checked })} /> Price is negotiable</label>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wide text-slate-600">Tiered / bulk pricing</h3>
                  <button type="button" className={secondary} onClick={() => set({ pricingTiers: [...form.pricingTiers, { minQty: '', maxQty: '', price: '' }] })}>+ Add tier</button>
                </div>
                {form.pricingTiers.map((t, i) => (
                  <div key={i} className="mt-2 flex flex-wrap items-end gap-2">
                    <label className={lbl}>From qty<input type="number" min="1" className={`${field} w-24`} value={t.minQty} onChange={(e) => set({ pricingTiers: form.pricingTiers.map((x, j) => (j === i ? { ...x, minQty: e.target.value } : x)) })} /></label>
                    <label className={lbl}>To qty<input type="number" min="1" className={`${field} w-24`} value={t.maxQty} placeholder="∞" onChange={(e) => set({ pricingTiers: form.pricingTiers.map((x, j) => (j === i ? { ...x, maxQty: e.target.value } : x)) })} /></label>
                    <label className={lbl}>Price each<input type="number" min="0" step="0.01" className={`${field} w-32`} value={t.price} onChange={(e) => set({ pricingTiers: form.pricingTiers.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)) })} /></label>
                    <button type="button" className={`${secondary} !text-red-700`} onClick={() => set({ pricingTiers: form.pricingTiers.filter((_, j) => j !== i) })}>Remove</button>
                  </div>
                ))}
                <p className="mt-1 text-[11px] text-slate-500">Example: 1–9 @ ₦25,000 · 10–49 @ ₦23,000 · 50+ @ ₦19,000. Tiers are validated on the server and applied at checkout by quantity.</p>
              </div>
            </section>
          )}

          {step === 3 && (
            <section aria-label="Variations" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <p className="text-xs text-slate-600">
                {isVariable ? 'Build every sellable combination (e.g. Color × Size). Each gets its own SKU, price, stock and image.' : 'Optional for simple products — add variations only if buyers choose size, colour, storage, material…'}
              </p>
              <VariationGenerator variations={form.variations} basePrice={Number(form.price) || 0}
                imageUrls={form.media.filter((m) => m.type === 'image').map((m) => m.url)}
                onChange={(v) => set({ variations: v })} />
            </section>
          )}

          {step === 4 && (
            <section aria-label="Inventory" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              {isDigital ? (
                <p className="text-xs text-slate-600">Digital products do not need stock. Set a quantity only if you sell a limited number of licenses/copies.</p>
              ) : null}
              <div className="grid min-w-0 gap-4 sm:grid-cols-3">
                <label className={lbl}>Available stock<input type="number" min="0" className={field} value={form.stock} onChange={(e) => set({ stock: e.target.value })} /></label>
                <label className={lbl}>Low-stock alert at<input type="number" min="0" className={field} value={form.lowStockThreshold} onChange={(e) => set({ lowStockThreshold: e.target.value })} /></label>
                <label className={lbl}>Pre-order release<input type="datetime-local" className={field} value={form.preorderReleaseAt} onChange={(e) => set({ preorderReleaseAt: e.target.value })} /></label>
                <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.allowBackorder} onChange={(e) => set({ allowBackorder: e.target.checked })} /> Allow backorders when out of stock</label>
                <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={form.allowPreorder} onChange={(e) => set({ allowPreorder: e.target.checked })} /> Accept pre-orders</label>
              </div>
              {form.variations.length > 0 && <p className="text-[11px] text-slate-500">Variation stock is tracked per combination (Step 4); the catalogue total mirrors the sum after saving.</p>}
              <p className="text-[11px] text-slate-500">Stock movements are recorded in the inventory ledger with before/after balances. Multi-warehouse allocation lives under <Link href="/vendor/products/inventory" className="text-[#c54300] underline">Inventory & Warehouses</Link>. Orders decrement stock transactionally — overselling is prevented on the server.</p>
            </section>
          )}

          {step === 5 && (
            <section aria-label="Shipping and delivery" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              {isDigital ? (
                <p className="text-xs text-slate-600">Digital products are delivered electronically — no shipping needed. Skip this step.</p>
              ) : (
                <>
                  <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <label className={lbl}>Weight (grams)<input type="number" min="0" className={field} value={form.weightGrams} onChange={(e) => set({ weightGrams: e.target.value })} /></label>
                    <label className={lbl}>Length (cm)<input type="number" min="0" step="0.1" className={field} value={form.lengthCm} onChange={(e) => set({ lengthCm: e.target.value })} /></label>
                    <label className={lbl}>Width (cm)<input type="number" min="0" step="0.1" className={field} value={form.widthCm} onChange={(e) => set({ widthCm: e.target.value })} /></label>
                    <label className={lbl}>Height (cm)<input type="number" min="0" step="0.1" className={field} value={form.heightCm} onChange={(e) => set({ heightCm: e.target.value })} /></label>
                    <label className={lbl}>Shipping class
                      <select className={field} value={form.shipClass} onChange={(e) => set({ shipClass: e.target.value })}>
                        <option value="standard">Standard</option><option value="fragile">Fragile</option><option value="hazmat">Hazardous</option><option value="cold_chain">Cold chain</option><option value="oversize">Oversize</option>
                      </select>
                    </label>
                    <label className={lbl}>Handling time (days)<input type="number" min="0" className={field} value={form.handlingDays} onChange={(e) => set({ handlingDays: e.target.value })} /></label>
                    <label className="flex items-center gap-2 pt-5 text-xs font-semibold"><input type="checkbox" checked={form.pickupAvailable} onChange={(e) => set({ pickupAvailable: e.target.checked })} /> Customer pickup available</label>
                    <label className="flex items-center gap-2 pt-5 text-xs font-semibold"><input type="checkbox" checked={form.temperatureSensitive} onChange={(e) => set({ temperatureSensitive: e.target.checked })} /> Temperature sensitive</label>
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black uppercase tracking-wide text-slate-600">Delivery zones & charges</h3>
                      <button type="button" className={secondary} onClick={() => set({ shippingRules: [...form.shippingRules, { zone: 'local', baseRate: '', perKgRate: '', freeThreshold: '', deliveryMin: '', deliveryMax: '' }] })}>+ Add zone</button>
                    </div>
                    {form.shippingRules.map((r, i) => (
                      <div key={i} className="mt-2 grid min-w-0 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                        <label className={lbl}>Zone
                          <select className={field} value={r.zone} onChange={(e) => set({ shippingRules: form.shippingRules.map((x, j) => (j === i ? { ...x, zone: e.target.value } : x)) })}>
                            <option value="local">Local</option><option value="regional">Regional</option><option value="national">National</option><option value="international">International</option>
                          </select>
                        </label>
                        <label className={lbl}>Base fee<input type="number" min="0" className={field} value={r.baseRate} onChange={(e) => set({ shippingRules: form.shippingRules.map((x, j) => (j === i ? { ...x, baseRate: e.target.value } : x)) })} /></label>
                        <label className={lbl}>Per-kg fee<input type="number" min="0" className={field} value={r.perKgRate} onChange={(e) => set({ shippingRules: form.shippingRules.map((x, j) => (j === i ? { ...x, perKgRate: e.target.value } : x)) })} /></label>
                        <label className={lbl}>Free above<input type="number" min="0" className={field} value={r.freeThreshold} onChange={(e) => set({ shippingRules: form.shippingRules.map((x, j) => (j === i ? { ...x, freeThreshold: e.target.value } : x)) })} /></label>
                        <label className={lbl}>Days min–max<span className="flex gap-1"><input type="number" min="0" className={field} value={r.deliveryMin} onChange={(e) => set({ shippingRules: form.shippingRules.map((x, j) => (j === i ? { ...x, deliveryMin: e.target.value } : x)) })} /><input type="number" min="0" className={field} value={r.deliveryMax} onChange={(e) => set({ shippingRules: form.shippingRules.map((x, j) => (j === i ? { ...x, deliveryMax: e.target.value } : x)) })} /></span></label>
                        <button type="button" className={`${secondary} mt-5 !text-red-700`} onClick={() => set({ shippingRules: form.shippingRules.filter((_, j) => j !== i) })}>Remove</button>
                      </div>
                    ))}
                    <p className="mt-1 text-[11px] text-slate-500">Weight, dimensions and zones feed the existing WMPC Delivery Service quotes at checkout — they are not a separate system.</p>
                  </div>
                </>
              )}
            </section>
          )}

          {step === 6 && (
            <section aria-label="Specifications" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              {!form.categoryId && <p className="text-xs text-amber-800">Choose a category in Step 1 to see its required specifications.</p>}
              {attrDefs.map((def) => {
                const current = form.attributes.find((a) => a.name.toLowerCase() === def.name.toLowerCase())?.value ?? '';
                const update = (value: string) => {
                  const rest = form.attributes.filter((a) => a.name.toLowerCase() !== def.name.toLowerCase());
                  set({ attributes: value ? [...rest, { name: def.name, value }] : rest });
                };
                return (
                  <label key={def.id} className={lbl}>
                    {def.name}{def.is_required ? ' *' : ''}{def.unit ? ` (${def.unit})` : ''}
                    {def.field_type === 'select' && def.options?.length ? (
                      <select className={field} value={current} onChange={(e) => update(e.target.value)}>
                        <option value="">— choose —</option>{def.options.map((o) => <option key={o}>{o}</option>)}
                      </select>
                    ) : def.field_type === 'boolean' ? (
                      <select className={field} value={current} onChange={(e) => update(e.target.value)}>
                        <option value="">—</option><option>Yes</option><option>No</option>
                      </select>
                    ) : def.field_type === 'textarea' ? (
                      <textarea className={field} rows={2} value={current} onChange={(e) => update(e.target.value)} />
                    ) : (
                      <input type={def.field_type === 'number' ? 'number' : 'text'} className={field} value={current} onChange={(e) => update(e.target.value)} />
                    )}
                    {def.help_text && <span className="font-normal text-slate-400">{def.help_text}</span>}
                  </label>
                );
              })}
              <div>
                <h3 className="text-xs font-black uppercase tracking-wide text-slate-600">Additional specifications</h3>
                {form.attributes.filter((a) => !attrDefs.some((d) => d.name.toLowerCase() === a.name.toLowerCase())).map((a, i) => (
                  <div key={i} className="mt-2 flex gap-2">
                    <input className={`${field} w-40`} value={a.name} placeholder="Name (e.g. Material)"
                      onChange={(e) => set({ attributes: form.attributes.map((x) => (x === a ? { ...x, name: e.target.value } : x)) })} />
                    <input className={`${field} flex-1`} value={a.value} placeholder="Value (e.g. Stainless steel)"
                      onChange={(e) => set({ attributes: form.attributes.map((x) => (x === a ? { ...x, value: e.target.value } : x)) })} />
                    <button type="button" className={`${secondary} !text-red-700`} onClick={() => set({ attributes: form.attributes.filter((x) => x !== a) })}>✕</button>
                  </div>
                ))}
                <button type="button" className={`${secondary} mt-2`} onClick={() => set({ attributes: [...form.attributes, { name: '', value: '' }] })}>+ Add specification</button>
              </div>
              <label className={lbl}>Product tags (comma-separated)
                <input className={field} value={form.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="ankara, wedding, cotton" />
              </label>
            </section>
          )}

          {step === 7 && (
            <section aria-label="SEO" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <SeoFields form={form} set={set} field={field} lbl={lbl} secondary={secondary} setError={setError} />
            </section>
          )}

          {step === 8 && (
            <section aria-label="Review and publish" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <dl className="grid min-w-0 gap-2 text-xs sm:grid-cols-2">
                {[
                  ['Name', form.name || '—'], ['Category', form.categoryPath || 'Not selected'],
                  ['Price', form.price ? formatMoneyDisplay(form.price, form.currency) : '—'],
                  ['Sale price', form.salePrice ? formatMoneyDisplay(form.salePrice, form.currency) : '—'],
                  ['Stock', form.variations.length ? `${form.variations.reduce((s, v) => s + (v.stock ?? 0), 0)} across ${form.variations.length} variations` : form.stock],
                  ['Images', `${form.media.filter((m) => m.type === 'image').length}`],
                  ['Type', `${form.productType}${form.saleMode !== 'BUY_NOW' ? ` · ${form.saleMode}` : ''}`],
                  ['Status', status],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-slate-50 px-3 py-2"><dt className="text-[9px] font-black uppercase tracking-wide text-slate-500">{k}</dt><dd className="mt-0.5 break-words font-semibold">{v}</dd></div>
                ))}
              </dl>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondary} disabled={saving} onClick={() => act('save_draft')}>💾 Save as draft</button>
                <button type="button" className={secondary} disabled={saving} onClick={() => act('submit_review')}>📨 Submit for approval</button>
                <button type="button" className={primary} disabled={saving} onClick={() => act('publish_now')}>{saving ? 'Working…' : '🚀 Publish now'}</button>
                {savedId && status !== 'DRAFT' && <button type="button" className={secondary} disabled={saving} onClick={() => act('unpublish')}>Unpublish</button>}
                {savedId && <button type="button" className={`${secondary} !text-red-700`} disabled={saving} onClick={() => act('archive')}>Archive</button>}
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className={lbl}>Or schedule publication
                  <input type="datetime-local" className={field} value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
                </label>
                <button type="button" className={secondary} disabled={saving || !scheduleAt} onClick={() => act('schedule')}>🕒 Schedule</button>
                {limits?.requireApproval && <p className="text-[11px] text-slate-500">This marketplace requires admin approval — “Publish now” will submit for review.</p>}
              </div>
              {savedId && (
                <p className="text-xs text-slate-600">
                  {!adminMode && isDigital && <Link href={`/vendor/products/licensing?productId=${savedId}`} className="block text-[#c54300] underline">Configure managed licensing</Link>}
                  Customer page: <Link href={`/products/${savedId}`} className="text-[#c54300] underline">/products/{savedId}</Link>
                  {kind === 'auction' || form.saleMode === 'AUCTION' ? <> · <Link href="/vendor/auctions" className="text-[#c54300] underline">Configure auction dates & bidding →</Link></> : null}
                </p>
              )}
            </section>
          )}

          {/* Nav */}
          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur">
            <button type="button" className={secondary} disabled={step === 0} onClick={() => setStep(step - 1)}>← Back</button>
            <span className="text-[11px] font-semibold text-slate-500">Step {step + 1} of {STEPS.length} — {STEPS[step]}</span>
            <span className="flex gap-2">
              <button type="button" className={secondary} disabled={saving} onClick={() => save()}>{saving ? 'Saving…' : '💾 Save'}</button>
              {step < STEPS.length - 1
                ? <button type="button" className={primary} onClick={() => setStep(step + 1)}>Continue →</button>
                : <button type="button" className={primary} disabled={saving} onClick={() => act('publish_now')}>🚀 Publish</button>}
            </span>
          </div>
        </div>

        {/* Live preview + quality */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:self-start" aria-label="Live preview">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <p className="border-b border-slate-100 px-3 py-2 text-[10px] font-black uppercase tracking-wide text-slate-500">Customer preview</p>
            {cover ? <img src={cover.variants?.medium || cover.url} alt={cover.alt || form.name} className="aspect-square w-full object-cover" /> :
              <div className="flex aspect-square items-center justify-center bg-slate-50 text-4xl" aria-hidden>📦</div>}
            <div className="space-y-1 p-3">
              <p className="text-sm font-bold break-words">{form.name || 'Your product name'}</p>
              {form.subtitle && <p className="text-xs text-slate-500">{form.subtitle}</p>}
              <p className="text-base font-black text-[#c54300]">
                {form.salePrice && Number(form.salePrice) > 0 ? formatMoneyDisplay(form.salePrice, form.currency) : form.price ? formatMoneyDisplay(form.price, form.currency) : '₦0'}
                {discountPct > 0 && <span className="ml-2 align-middle text-xs font-bold text-slate-400 line-through">{formatMoneyDisplay(form.price, form.currency)}</span>}
                {discountPct > 0 && <span className="ml-1 rounded bg-red-50 px-1 text-[10px] font-black text-red-700">-{discountPct}%</span>}
              </p>
              {form.shortDescription && <p className="line-clamp-3 text-xs text-slate-600">{form.shortDescription}</p>}
              <p className="text-[11px] text-slate-400">{form.categoryPath || 'Uncategorised'} · {form.variations.length ? `${form.variations.length} variations` : 'Simple product'}{form.allowPreorder ? ' · Pre-order' : ''}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-2 text-xs font-black uppercase tracking-wide text-slate-600">Listing quality</h3>
            <QualityPanel quality={quality} />
          </div>
          <button type="button" className={`${secondary} w-full`} onClick={() => router.push('/vendor/products')}>← Back to all products</button>
        </aside>
      </div>
    </div>
  );
}

function DigitalFileField({ url, onUploaded }: { url: string; onUploaded: (url: string, size?: number, mime?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div>
      <input type="file" className="block w-full text-xs" disabled={busy} onChange={async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setBusy(true); setError('');
        try { const up = await vendorProductsApi.uploadFile(file, 'digital'); onUploaded(up.url, up.sizeBytes, up.mimeType); }
        catch { setError('Upload failed. Files must be 10 MB or smaller on this storage plan — compress the file (ZIP) and retry.'); }
        setBusy(false);
      }} />
      {url && <p className="mt-1 break-all text-[11px] text-emerald-800">Stored: {url}</p>}
      {error && <p role="alert" className="mt-1 text-[11px] text-red-700">{error}</p>}
      {busy && <p className="mt-1 text-[11px] text-slate-500">Uploading…</p>}
    </div>
  );
}

function SeoFields({ form, set, field, lbl, secondary, setError }: {
  form: FormState; set: (p: Partial<FormState>) => void; field: string; lbl: string; secondary: string; setError: (s: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function suggest() {
    setBusy(true);
    try {
      const s = await vendorProductsApi.seoSuggest({ name: form.name, description: form.shortDescription, brandName: form.brandName, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean) }) as Record<string, unknown>;
      set({
        seoTitle: String(s.seo_title ?? form.seoTitle), seoDescription: String(s.seo_description ?? form.seoDescription),
        seoSlug: String(s.slug ?? form.seoSlug),
        metaKeywords: Array.isArray(s.meta_keywords) ? (s.meta_keywords as string[]).join(', ') : form.metaKeywords,
        ogTitle: String(s.og_title ?? form.ogTitle), ogDescription: String(s.og_description ?? form.ogDescription),
      });
    } catch { setError('SEO suggestions are unavailable right now — fill the fields manually.'); }
    setBusy(false);
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">Auto-generated suggestions are fully editable. Schema.org Product structured data is generated on save.</p>
        <button type="button" className={secondary} disabled={busy || !form.name} onClick={suggest}>{busy ? 'Generating…' : '✨ Generate suggestions'}</button>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <label className={lbl}>SEO title ({form.seoTitle.length}/60)<input className={field} maxLength={70} value={form.seoTitle} onChange={(e) => set({ seoTitle: e.target.value })} /></label>
        <label className={lbl}>URL slug<input className={field} value={form.seoSlug} onChange={(e) => set({ seoSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="auto from name" /></label>
        <label className={`${lbl} sm:col-span-2`}>Meta description ({form.seoDescription.length}/160)<textarea className={field} rows={2} maxLength={320} value={form.seoDescription} onChange={(e) => set({ seoDescription: e.target.value })} /></label>
        <label className={`${lbl} sm:col-span-2`}>Search keywords (comma-separated)<input className={field} value={form.metaKeywords} onChange={(e) => set({ metaKeywords: e.target.value })} /></label>
        <label className={lbl}>Social title (Open Graph)<input className={field} value={form.ogTitle} onChange={(e) => set({ ogTitle: e.target.value })} /></label>
        <label className={lbl}>Social image URL<input className={field} value={form.ogImage} onChange={(e) => set({ ogImage: e.target.value })} placeholder="Defaults to cover image" /></label>
        <label className={`${lbl} sm:col-span-2`}>Social description<textarea className={field} rows={2} value={form.ogDescription} onChange={(e) => set({ ogDescription: e.target.value })} /></label>
        <label className={lbl}>Canonical URL<input className={field} value={form.canonicalUrl} onChange={(e) => set({ canonicalUrl: e.target.value })} placeholder="Leave blank for default" /></label>
        <label className="flex items-center gap-2 pt-5 text-xs font-semibold"><input type="checkbox" checked={form.noIndex} onChange={(e) => set({ noIndex: e.target.checked })} /> Hide from search engines (noindex)</label>
      </div>
      <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
        <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">Search result preview</p>
        <p className="mt-1 text-sm font-semibold text-[#1a0dab]">{form.seoTitle || form.name || 'Product title'}</p>
        <p className="text-xs text-[#006621]">windels.com › products › {form.seoSlug || 'your-product'}</p>
        <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{form.seoDescription || form.shortDescription || 'Meta description will appear here.'}</p>
      </div>
    </>
  );
}
