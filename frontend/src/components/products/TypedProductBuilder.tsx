'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import VariantOptionsEditor, { draftToOptions, emptyVariantDraft, type VariantDraft } from '@/components/products/VariantOptionsEditor';
import AnimalSellerEligibilityPanel from '@/components/products/AnimalSellerEligibilityPanel';
import ProductMediaInput, { type ProductMediaDraft } from '@/components/products/ProductMediaInput';
import PriceCurrencyField from '@/components/products/PriceCurrencyField';
import CategoryPicker from '@/components/products/CategoryPicker';
import { SERVICE_CATEGORIES } from '@/lib/serviceCategories';
import api from '@/lib/api';

interface WorkflowField {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'select' | 'boolean' | 'list' | 'json';
  required: boolean;
  group: 'core' | 'type';
  options?: string[];
  placeholder?: string;
  help?: string;
}

interface TypeSchema {
  type: string;
  name: string;
  icon: string;
  description: string;
  fields: WorkflowField[];
  isActive: boolean;
}

interface Props {
  type: string;
  onBack: () => void;
  onCreated?: (result: { product: { id: number; name: string; status: string } }) => void;
}

function parseJson(text: string): { ok: boolean; value?: unknown; error?: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, error: 'Invalid JSON' };
  }
}

/**
 * Spec §1/§2 — type-specific product creation workflow. The backend
 * `/product-types/:type` schema decides which fields are rendered, so a
 * physical product shows inventory/SKU/shipping while a digital product
 * shows files/license/downloads. Validation is double-checked by the
 * backend (`POST /product-types/:type/products`).
 */
export default function TypedProductBuilder({ type, onBack, onCreated }: Props) {
  const [schema, setSchema] = useState<TypeSchema | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(true);
  const [schemaError, setSchemaError] = useState('');
  const [schemaRetry, setSchemaRetry] = useState(0);
  const [values, setValues] = useState<Record<string, any>>({});
  const [animalSellerApproved, setAnimalSellerApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [variantDraft, setVariantDraft] = useState<VariantDraft>(emptyVariantDraft);
  const [mediaDraft, setMediaDraft] = useState<ProductMediaDraft>({ images: [], videos: [] });
  const [msg, setMsg] = useState('');
  const [result, setResult] = useState<{ product: { id: number; name: string; status: string } } | null>(null);

  useEffect(() => {
    let active = true;
    setSchema(null);
    setSchemaLoading(true);
    setSchemaError('');
    setValues({});
    setAnimalSellerApproved(false);
    setVariantDraft(emptyVariantDraft);
    setMediaDraft({ images: [], videos: [] });
    setResult(null);
    setMsg('');
    api.get(`/product-types/${encodeURIComponent(type)}`)
      .then(({ data }) => {
        if (!active) return;
        if (data?.data && Array.isArray(data.data.fields)) setSchema(data.data as TypeSchema);
        else setSchemaError('The product workflow returned an unexpected response.');
      })
      .catch((error) => {
        if (!active) return;
        const message = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
        setSchemaError(message || 'Could not load the type workflow schema.');
      })
      .finally(() => {
        if (active) setSchemaLoading(false);
      });
    return () => { active = false; };
  }, [type, schemaRetry]);

  const handleAnimalApprovalChange = useCallback((approved: boolean) => {
    setAnimalSellerApproved(approved);
  }, []);

  const fields = useMemo(() => schema?.fields ?? [], [schema]);
  const core = useMemo(() => fields.filter((f) => f.group === 'core'), [fields]);
  const typeFields = useMemo(() => fields.filter((f) => f.group === 'type'), [fields]);

  const set = (key: string, v: any) => setValues((s) => ({ ...s, [key]: v }));

  const collect = (): { ok: boolean; payload: Record<string, unknown>; missing: string[] } => {
    const payload: Record<string, unknown> = {};
    const missing: string[] = [];
    for (const f of fields) {
      let v = values[f.key];
      if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) {
        if (f.required) {
          missing.push(f.label);
          continue;
        }
        continue;
      }
      if (f.kind === 'number') v = Number(v);
      if (f.kind === 'boolean') v = v === true || v === 'true';
      if (f.kind === 'list') {
        if (Array.isArray(v)) v = v.filter((x) => String(x).trim().length > 0);
        else v = String(v).split('\n').map((x) => x.trim()).filter(Boolean);
      }
      if (f.kind === 'json') {
        const parsed = parseJson(String(v));
        if (!parsed.ok) {
          missing.push(`${f.label} (${parsed.error})`);
          continue;
        }
        v = parsed.value;
      }
      payload[f.key] = v;
    }
    return { ok: missing.length === 0, payload, missing };
  };

  const submit = async (publish: boolean) => {
    setBusy(true);
    setMsg('');
    if (type === 'ANIMAL' && !animalSellerApproved) {
      setMsg('Your animal seller application must be approved before you can create an animal listing.');
      setBusy(false);
      return;
    }
    const { ok, payload, missing } = collect();
    if (!ok) {
      setMsg(`Please fix: ${missing.join(', ')}`);
      setBusy(false);
      return;
    }
    // Colour / size / weight options apply to physical goods only.
    const variant = type === 'PHYSICAL' ? draftToOptions(variantDraft) : { options: null };
    if (variant.error) {
      setMsg(variant.error);
      setBusy(false);
      return;
    }
    // Typed image URLs (if the type has an images field) plus uploaded/linked photos, and the videos.
    const typed = Array.isArray(payload.images) ? (payload.images as string[]) : typeof payload.images === 'string' ? [payload.images] : [];
    const images = [...typed, ...mediaDraft.images].filter((url, i, all) => all.indexOf(url) === i);
    const videos = mediaDraft.videos.filter((url, i, all) => all.indexOf(url) === i);
    try {
      const { data: d } = await api.post(`/product-types/${type}/products`, {
        ...payload,
        ...(images.length || videos.length ? { images, videos } : {}),
        publish,
      });
      const created = d.data;
      let optionsNote = '';
      if (variant.options) {
        // Saved right after create through the product update route (owner-checked).
        try {
          await api.put(`/products/${created.product.id}`, { variantOptions: variant.options });
        } catch {
          optionsNote = ' — but the colour/size/weight options could not be saved; add them from Edit';
        }
      }
      setResult(created);
      setMsg(`✅ Created ${created.product.name} as ${created.product.product_type} (${created.product.status})${optionsNote}`);
      onCreated?.(created);
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setMsg(message || 'Creation failed — check the highlighted fields');
    }
    setBusy(false);
  };

  if (!schema) {
    return (
      <div className="space-y-4 rounded-xl border p-6">
        <button type="button" onClick={onBack} className="text-xs text-blue-600">← Choose a different type</button>
        {schemaLoading ? (
          <div role="status" className="text-sm text-gray-500">Loading workflow…</div>
        ) : (
          <div className="space-y-3">
            <div role="alert" className="text-sm text-red-700">{schemaError || 'The product workflow is unavailable.'}</div>
            <button type="button" onClick={() => setSchemaRetry((attempt) => attempt + 1)} className="rounded border px-3 py-1.5 text-sm font-medium">
              Retry loading workflow
            </button>
          </div>
        )}
      </div>
    );
  }

  const renderField = (f: WorkflowField) => {
    const v = values[f.key];
    const id = `product-field-${f.key}`;
    // The currency selector is rendered BESIDE its paired price field by
    // PriceCurrencyField (auto-suggest + live options + converted preview).
    if (f.key === 'currency') return null;
    const baseCls = 'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm';
    if (f.kind === 'textarea') return <textarea id={id} rows={3} placeholder={f.placeholder} className={baseCls} value={v ?? ''} onChange={(e) => set(f.key, e.target.value)} />;
    if (f.kind === 'select')
      return (
        <select id={id} className={baseCls} value={v ?? ''} onChange={(e) => set(f.key, e.target.value)}>
          <option value="">Select…</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>{f.key === 'serviceCategory' ? SERVICE_CATEGORIES.find((category) => category.slug === o)?.label ?? o : o}</option>
          ))}
        </select>
      );
    if (f.kind === 'boolean')
      return (
        <label className="flex items-center gap-2 text-sm">
          <input id={id} type="checkbox" checked={v === true} onChange={(e) => set(f.key, e.target.checked)} />
          {f.label}
        </label>
      );
    if (f.kind === 'list') return <textarea id={id} rows={3} placeholder={f.placeholder ?? 'One per line'} className={baseCls} value={Array.isArray(v) ? v.join('\n') : (v ?? '')} onChange={(e) => set(f.key, e.target.value.split('\n'))} />;
    if (f.kind === 'json') return <textarea id={id} rows={4} placeholder={f.placeholder ?? '{}'} className={`${baseCls} font-mono text-xs`} value={typeof v === 'string' ? v : JSON.stringify(v ?? '', null, 2)} onChange={(e) => set(f.key, e.target.value)} />;
    return <input id={id} type={f.kind === 'number' ? 'number' : 'text'} placeholder={f.placeholder} className={baseCls} value={v ?? ''} onChange={(e) => set(f.key, e.target.value)} />;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="text-xs text-blue-600">← Choose a different type</button>
        <span className="text-2xl">{schema.icon}</span>
        <div>
          <div className="text-lg font-bold">{schema.name}</div>
          <div className="text-xs text-gray-500">{schema.description}</div>
        </div>
      </div>

      {/* Catalogue filing: the vendor picks the department, subcategory and
          (optionally) child category their listing belongs to. Sent as
          `categoryId` on POST /product-types/:type/products. */}
      <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
        <CategoryPicker
          value={typeof values.categoryId === 'number' ? values.categoryId : null}
          onChange={(categoryId) => set('categoryId', categoryId ?? undefined)}
          disabled={busy}
        />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {core.map((f, index) => {
          if (f.key === 'currency') return null;
          const currencyField = core.find((c) => c.key === 'currency');
          const pairedPrice = f.kind === 'number' && core[index + 1]?.key === 'currency';
          if (pairedPrice) {
            // Currency selector beside the price: auto-suggests the vendor's
            // saved currency, live enabled-currency options, converted preview.
            return (
              <div key={`${f.key}-with-currency`} className="md:col-span-2">
                <PriceCurrencyField
                  label={`${f.label}${f.required ? ' *' : ''}`}
                  help={currencyField?.help}
                  amount={values[f.key] ?? ''}
                  onAmountChange={(value) => set(f.key, value)}
                  currency={values.currency ?? ''}
                  onCurrencyChange={(code) => set('currency', code)}
                  fallbackOptions={currencyField?.options}
                  required={f.required}
                  disabled={busy}
                />
              </div>
            );
          }
          return (
            <div key={f.key} className={f.kind === 'textarea' || f.kind === 'json' ? 'md:col-span-2' : ''}>
              <label htmlFor={`product-field-${f.key}`} className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                {f.label} {f.required && <span className="text-red-500">*</span>}
              </label>
              {renderField(f)}
            </div>
          );
        })}
      </div>

      <ProductMediaInput value={mediaDraft} onChange={setMediaDraft} disabled={busy} />

      {type === 'PHYSICAL' && <VariantOptionsEditor value={variantDraft} onChange={setVariantDraft} disabled={busy} />}

      {type === 'ANIMAL' && (
        <AnimalSellerEligibilityPanel
          category={values.animalCategory}
          species={values.species}
          onApprovalChange={handleAnimalApprovalChange}
        />
      )}

      {typeFields.length > 0 && (
        <div className="border-t pt-4">
          <div className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-3">Type-specific configuration</div>
          <div className="grid md:grid-cols-2 gap-4">
            {typeFields.map((f) => (
              <div key={f.key} className={f.kind === 'textarea' || f.kind === 'json' || f.kind === 'list' ? 'md:col-span-2' : ''}>
                <label htmlFor={`product-field-${f.key}`} className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                  {f.label} {f.required && <span className="text-red-500">*</span>}
                </label>
                {renderField(f)}
                {f.help && <div className="text-[10px] text-gray-400 mt-1">{f.help}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {msg && <div className="text-sm rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-3">{msg}</div>}
      {result && (
        <div className="text-sm rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 p-3">
          Created <b>{result.product.name}</b> ({result.product.status}).{' '}
          <a href={`/vendor/products/${result.product.id}/edit`} className="underline text-blue-600">Edit product →</a>
        </div>
      )}

      <div className="flex gap-3">
        <button disabled={busy || (type === 'ANIMAL' && !animalSellerApproved)} onClick={() => submit(false)} className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-semibold disabled:opacity-50">
          Save draft
        </button>
        <button disabled={busy || (type === 'ANIMAL' && !animalSellerApproved)} onClick={() => submit(true)} className="px-4 py-2 rounded-lg bg-black text-white text-sm font-semibold disabled:opacity-50">
          Publish product
        </button>
      </div>
    </div>
  );
}
