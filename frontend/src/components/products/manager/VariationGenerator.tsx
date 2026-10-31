'use client';
import { useState } from 'react';
import { vendorProductsApi } from '@/lib/vendorProducts';

export interface WizardVariation {
  sku?: string; barcode?: string; name: string; attributes: Record<string, string>;
  regularPrice?: number; salePrice?: number; stock?: number; weightGrams?: number;
  lengthCm?: number; widthCm?: number; heightCm?: number; imageUrl?: string; isActive?: boolean;
}

/** Axes (Color × Size…) → server-generated combinations → per-variation SKU/price/stock grid. */
export default function VariationGenerator({ variations, basePrice, imageUrls, onChange }: {
  variations: WizardVariation[]; basePrice: number; imageUrls: string[];
  onChange: (v: WizardVariation[]) => void;
}) {
  const [axes, setAxes] = useState<Array<{ name: string; values: string }>>([{ name: 'Size', values: 'S, M, L' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function generate() {
    setBusy(true); setError('');
    try {
      const combos = await vendorProductsApi.combinations(
        axes.map((a) => ({ name: a.name, values: a.values.split(',').map((v) => v.trim()) })),
      );
      const byKey = new Map(variations.map((v) => [JSON.stringify(Object.entries(v.attributes).sort()), v]));
      onChange(combos.map((c) => byKey.get(JSON.stringify(Object.entries(c.attributes).sort())) ?? {
        name: c.name, attributes: c.attributes, regularPrice: basePrice || undefined, stock: 0, isActive: true,
      }));
    } catch (e) {
      setError((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Could not generate combinations.');
    }
    setBusy(false);
  }

  const small = 'rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:border-[#c54300] hover:text-[#c54300] disabled:opacity-50';
  const num = (v: string) => (v === '' ? undefined : Number(v));
  return (
    <div className="min-w-0 space-y-3">
      <div className="space-y-2">
        {axes.map((axis, i) => (
          <div key={i} className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold">Attribute
              <input className="mt-1 block w-36 rounded-md border border-slate-200 px-2 py-2 text-sm" value={axis.name}
                onChange={(e) => setAxes(axes.map((a, j) => (j === i ? { ...a, name: e.target.value } : a)))} placeholder="Color" />
            </label>
            <label className="min-w-0 flex-1 text-xs font-semibold">Values (comma-separated)
              <input className="mt-1 block w-full min-w-40 rounded-md border border-slate-200 px-2 py-2 text-sm" value={axis.values}
                onChange={(e) => setAxes(axes.map((a, j) => (j === i ? { ...a, values: e.target.value } : a)))} placeholder="Black, White, Red" />
            </label>
            <button type="button" className={`${small} !text-red-700`} onClick={() => setAxes(axes.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={small} onClick={() => setAxes([...axes, { name: '', values: '' }])}>+ Add attribute</button>
          <button type="button" className={`${small} !border-[#c54300] !bg-[#c54300] !text-white`} disabled={busy} onClick={generate}>{busy ? 'Generating…' : 'Generate combinations'}</button>
          {!!variations.length && <button type="button" className={`${small} !text-red-700`} onClick={() => onChange([])}>Clear variations</button>}
        </div>
        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
        <p className="text-[11px] text-slate-500">Existing combinations keep their prices/stock when you regenerate. Duplicate combinations and SKUs are rejected on save.</p>
      </div>

      {!!variations.length && (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wide text-slate-500">
              <tr>{['Variation', 'SKU', 'Barcode', 'Price', 'Sale price', 'Stock', 'Weight (g)', 'Image', 'On sale', ''].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr>
            </thead>
            <tbody>
              {variations.map((v, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="px-2 py-1.5 font-semibold">{v.name}</td>
                  {(['sku', 'barcode'] as const).map((k) => (
                    <td key={k} className="px-2 py-1.5">
                      <input className="w-28 rounded border border-slate-200 px-1.5 py-1" value={v[k] ?? ''}
                        onChange={(e) => onChange(variations.map((x, j) => (j === i ? { ...x, [k]: e.target.value || undefined } : x)))} />
                    </td>
                  ))}
                  {(['regularPrice', 'salePrice', 'stock', 'weightGrams'] as const).map((k) => (
                    <td key={k} className="px-2 py-1.5">
                      <input type="number" min="0" step={k === 'regularPrice' || k === 'salePrice' ? '0.01' : '1'} className="w-24 rounded border border-slate-200 px-1.5 py-1" value={v[k] ?? ''}
                        onChange={(e) => onChange(variations.map((x, j) => (j === i ? { ...x, [k]: num(e.target.value) } : x)))} />
                    </td>
                  ))}
                  <td className="px-2 py-1.5">
                    <select className="w-32 rounded border border-slate-200 px-1.5 py-1" value={v.imageUrl ?? ''}
                      onChange={(e) => onChange(variations.map((x, j) => (j === i ? { ...x, imageUrl: e.target.value || undefined } : x)))}>
                      <option value="">— product cover —</option>
                      {imageUrls.map((u, n) => <option key={u} value={u}>Image {n + 1}</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input type="checkbox" checked={v.isActive ?? true} aria-label={`${v.name} on sale`}
                      onChange={(e) => onChange(variations.map((x, j) => (j === i ? { ...x, isActive: e.target.checked } : x)))} />
                  </td>
                  <td className="px-2 py-1.5">
                    <button type="button" className={`${small} !text-red-700`} onClick={() => onChange(variations.filter((_, j) => j !== i))}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
