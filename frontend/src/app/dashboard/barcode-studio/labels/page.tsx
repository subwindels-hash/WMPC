'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';
import PreviewPane from '@/components/barcodeStudio/PreviewPane';
import api from '@/lib/api';

type Template = {
  id: string;
  name: string;
  kind: string;
  status: 'IMPLEMENTED' | 'PLANNED';
  provenance: string;
  requires?: string;
  definition?: { width_mm: number; height_mm: number } | null;
};

type Rendered = { format: 'PDF' | 'PNG'; content: string; widthMm: number; heightMm: number; templateId: string | null };

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please try again.';
};

/** Suggested fill-in keys per built-in template. */
const SUGGESTED_FIELDS: Record<string, Array<{ key: string; label: string; example: string }>> = {
  product_label_50x30: [
    { key: 'name', label: 'Product name', example: 'Wireless Mouse' },
    { key: 'sku', label: 'SKU / barcode data', example: 'WMPC-SKU-0001' },
    { key: 'price', label: 'Price', example: '₦12,500' },
  ],
  asset_label_60x40: [
    { key: 'assetId', label: 'Asset ID', example: 'WMPC-AST-0042' },
    { key: 'assetName', label: 'Description', example: 'Dell U2723 monitor' },
    { key: 'custodian', label: 'Custodian', example: 'Operations' },
    { key: 'location', label: 'Location', example: 'Lagos HQ — Desk 12' },
    { key: 'url', label: 'QR target', example: '/products/1' },
  ],
  shelf_label_100x50: [
    { key: 'name', label: 'Product name', example: 'Ade Real Drinking Water 75cl' },
    { key: 'meta', label: 'Meta line', example: 'Pack of 12' },
    { key: 'price', label: 'Price', example: '₦8,900' },
    { key: 'sku', label: 'SKU / barcode data', example: '4006381333931' },
  ],
  box_label_100x75: [
    { key: 'orderNumber', label: 'Order number', example: 'WMPC-20260803-0001' },
    { key: 'recipient', label: 'Recipient', example: 'Ada Okonkwo' },
    { key: 'address', label: 'Address', example: '14 Admiralty Way, Lekki, Lagos' },
    { key: 'packageNote', label: 'Note', example: 'Fragile — this way up' },
    { key: 'orderUrl', label: 'QR target', example: '/orders/WMPC-20260803-0001' },
  ],
  generic_label_70x40: [
    { key: 'line1', label: 'Line 1', example: 'Bin A-14' },
    { key: 'line2', label: 'Line 2', example: 'Reserve stock' },
    { key: 'code', label: 'Barcode data', example: 'BIN-A14' },
  ],
};

function LabelDesigner() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [planned, setPlanned] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState('product_label_50x30');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState<Array<{ key: string; value: string }>>([]);
  const [format, setFormat] = useState<'PDF' | 'PNG'>('PDF');
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'builtins' | 'planned'>('builtins');

  useEffect(() => {
    api.get('/barcode-studio/templates')
      .then((res) => {
        setTemplates(res.data?.data?.builtins ?? []);
        setPlanned(res.data?.data?.planned ?? []);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const suggested = SUGGESTED_FIELDS[id] ?? [];
    const initial: Record<string, string> = {};
    suggested.forEach((s) => { initial[s.key] = s.example; });
    setFields(initial);
    setCustom([]);
    setRendered(null);
  };

  const render = async () => {
    setBusy(true);
    setError('');
    const merged: Record<string, string> = { ...fields };
    custom.forEach((c) => { if (c.key.trim()) merged[c.key.trim()] = c.value; });
    try {
      const res = await api.post('/barcode-studio/labels/render', { templateId, fields: merged, format });
      setRendered(res.data.data as Rendered);
    } catch (e) {
      setRendered(null);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const suggested = SUGGESTED_FIELDS[templateId] ?? [];

  return (
    <StudioShell
      title="Label Designer"
      subtitle="Choose a template → enter information → preview → generate → download or print. The preview is the actual printable document (same server render), so what you see is what prints."
    >
      <div className="mb-4 flex gap-2">
        <button type="button" onClick={() => setTab('builtins')}
          className={`rounded-md px-3 py-1.5 text-sm ${tab === 'builtins' ? 'bg-[#1a4f8b] text-white' : 'border border-neutral-300 text-neutral-700'}`}>
          Built-in templates
        </button>
        <button type="button" onClick={() => setTab('planned')}
          className={`rounded-md px-3 py-1.5 text-sm ${tab === 'planned' ? 'bg-[#1a4f8b] text-white' : 'border border-neutral-300 text-neutral-700'}`}>
          Industry standards (roadmap)
        </button>
      </div>

      {tab === 'planned' ? (
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <p className="mb-3 text-sm text-neutral-600">
            These layouts are listed for coverage honesty. Each must be implemented from its specification and verified
            before it can be rendered — the studio refuses them today rather than printing something that merely
            <em> looks</em> compliant.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {planned.map((t) => (
              <li key={t.id} className="rounded-md border border-amber-200 bg-amber-50 p-3">
                <p className="font-semibold text-amber-900">{t.name}</p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-amber-700">Under development</p>
                <p className="mt-1 text-xs text-amber-900/80">{t.requires}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
            <div>
              <label htmlFor="tpl" className="mb-1 block text-sm font-medium text-neutral-700">Template</label>
              <select id="tpl" value={templateId} onChange={(e) => applyTemplate(e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm">
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} ({t.definition ? `${t.definition.width_mm} × ${t.definition.height_mm} mm` : '—'})</option>
                ))}
              </select>
              {templates.find((t) => t.id === templateId)?.provenance ? (
                <p className="mt-1 text-xs text-neutral-500">{templates.find((t) => t.id === templateId)?.provenance}</p>
              ) : null}
            </div>

            <div className="space-y-3">
              {suggested.map((s) => (
                <label key={s.key} className="block text-xs font-medium text-neutral-600">
                  {s.label}
                  <input
                    value={fields[s.key] ?? ''}
                    onChange={(e) => setFields((f) => ({ ...f, [s.key]: e.target.value }))}
                    placeholder={s.example}
                    className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
                  />
                </label>
              ))}
              {custom.map((c, i) => (
                <div key={`c-${i}`} className="flex gap-2">
                  <input placeholder="key" value={c.key}
                    onChange={(e) => setCustom((arr) => arr.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))}
                    className="w-1/3 rounded-md border border-neutral-300 px-2 py-2 text-sm" />
                  <input placeholder="value" value={c.value}
                    onChange={(e) => setCustom((arr) => arr.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                    className="flex-1 rounded-md border border-neutral-300 px-2 py-2 text-sm" />
                  <button type="button" aria-label="Remove field" onClick={() => setCustom((arr) => arr.filter((_, j) => j !== i))}
                    className="rounded-md border border-neutral-300 px-2 text-red-600">✕</button>
                </div>
              ))}
              <button type="button" onClick={() => setCustom((arr) => [...arr, { key: '', value: '' }])}
                className="text-sm text-[#1a4f8b] hover:underline">+ Add custom field</button>
            </div>

            <div className="flex items-end gap-3">
              <label className="text-xs font-medium text-neutral-600">Output
                <select value={format} onChange={(e) => setFormat(e.target.value as 'PDF' | 'PNG')}
                  className="mt-1 block w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm">
                  <option value="PDF">PDF</option>
                  <option value="PNG">PNG (300 dpi)</option>
                </select>
              </label>
              <button type="button" onClick={() => { void render(); }} disabled={busy}
                className="flex-1 rounded-md bg-[#1a4f8b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16406f] disabled:opacity-50">
                {busy ? 'Rendering…' : 'Generate label'}
              </button>
            </div>

            {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
          </div>

          <div>
            {rendered ? (
              <PreviewPane
                format={rendered.format}
                content={rendered.content}
                fileName={`label-${templateId}`}
                caption={`${rendered.widthMm} × ${rendered.heightMm} mm`}
              />
            ) : (
              <div className="flex min-h-[260px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
                Fill in the template fields and press Generate label.
              </div>
            )}
          </div>
        </div>
      )}
    </StudioShell>
  );
}

export default function LabelDesignerPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY']}>
      <DashboardLayout>
        <LabelDesigner />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
