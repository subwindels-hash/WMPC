'use client';
import { useEffect, useMemo, useState } from 'react';
import VariantOptionsEditor, { draftToOptions, emptyVariantDraft, type VariantDraft } from '@/components/products/VariantOptionsEditor';
import ProductMediaInput, { type ProductMediaDraft } from '@/components/products/ProductMediaInput';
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

const API = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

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
  const [values, setValues] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [variantDraft, setVariantDraft] = useState<VariantDraft>(emptyVariantDraft);
  const [mediaDraft, setMediaDraft] = useState<ProductMediaDraft>({ images: [], videos: [] });
  const [msg, setMsg] = useState('');
  const [result, setResult] = useState<{ product: { id: number; name: string; status: string } } | null>(null);

  useEffect(() => {
    setValues({});
    setVariantDraft(emptyVariantDraft);
    setMediaDraft({ images: [], videos: [] });
    setResult(null);
    setMsg('');
    fetch(`${API}/api/v1/product-types/${type}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('wmpc_access_token')}` },
    })
      .then((r) => r.json())
      .then((d) => setSchema(d.data ?? null))
      .catch(() => setMsg('Could not load the type workflow schema'));
  }, [type]);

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
      <div className="border rounded-xl p-6">
        <button onClick={onBack} className="text-xs text-blue-600 mb-4">← Choose a different type</button>
        <div className="text-sm text-gray-500">{msg || 'Loading workflow…'}</div>
      </div>
    );
  }

  const renderField = (f: WorkflowField) => {
    const v = values[f.key];
    const id = `product-field-${f.key}`;
    const baseCls = 'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm';
    if (f.kind === 'textarea') return <textarea id={id} rows={3} placeholder={f.placeholder} className={baseCls} value={v ?? ''} onChange={(e) => set(f.key, e.target.value)} />;
    if (f.kind === 'select')
      return (
        <select id={id} className={baseCls} value={v ?? ''} onChange={(e) => set(f.key, e.target.value)}>
          <option value="">Select…</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>{o}</option>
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

      <div className="grid md:grid-cols-2 gap-4">
        {core.map((f) => (
          <div key={f.key} className={f.kind === 'textarea' || f.kind === 'json' ? 'md:col-span-2' : ''}>
            <label htmlFor={`product-field-${f.key}`} className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
              {f.label} {f.required && <span className="text-red-500">*</span>}
            </label>
            {renderField(f)}
          </div>
        ))}
      </div>

      <ProductMediaInput value={mediaDraft} onChange={setMediaDraft} disabled={busy} />

      {type === 'PHYSICAL' && <VariantOptionsEditor value={variantDraft} onChange={setVariantDraft} disabled={busy} />}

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
        <button disabled={busy} onClick={() => submit(false)} className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-semibold disabled:opacity-50">
          Save draft
        </button>
        <button disabled={busy} onClick={() => submit(true)} className="px-4 py-2 rounded-lg bg-black text-white text-sm font-semibold disabled:opacity-50">
          Publish product
        </button>
      </div>
    </div>
  );
}
