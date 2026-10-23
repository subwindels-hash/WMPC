'use client';
import { useState } from 'react';
import api from '@/lib/api';
import styles from '@/components/marketplace/marketplace.module.css';

interface Variation {
  id?: number;
  sku?: string;
  name: string;
  attributes: Record<string, string>;
  price_adjustment: number;
  stock: number;
}

export default function VariationManager({ productId, initial = [], currency = 'NGN' }: { productId: number; initial?: Variation[]; currency?: string }) {
  const [variations, setVariations] = useState<Variation[]>(initial);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [attrs, setAttrs] = useState('{"color":"Red","size":"Large"}');
  const [priceAdj, setPriceAdj] = useState(0);
  const [stock, setStock] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const add = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const parsed = JSON.parse(attrs);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Attributes must be a JSON object');
      if (!Object.values(parsed).every(value => typeof value === 'string')) throw new Error('Attributes must contain string values');
      if (!Number.isFinite(priceAdj)) throw new Error('Price adjustment must be finite');
      if (!name.trim() && !Object.keys(parsed).length) throw new Error('A variation name or attribute is required');
      if (!Number.isSafeInteger(stock) || stock < 0) throw new Error('Stock must be a non-negative whole number');
      const response = await api.post(`/unified-products/${productId}/variations`, { name: name.trim() || Object.values(parsed).join(' / '), sku: sku || undefined, attributes: parsed, priceAdjustment: Number(priceAdj), stock: Number(stock) });
      if (!response.data?.data?.id) throw new Error('Invalid saved variation response');
      setVariations(current => [...current, response.data.data]);
      setName(''); setSku('');
    } catch (cause) { setError(cause instanceof SyntaxError ? 'Attributes must be valid JSON.' : 'Variation was not saved. Check the fields and your permission, then retry.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="border rounded p-4 space-y-3">
      <h4 className="font-semibold">Variations — unlimited axes (color, size, material, storage, etc.)</h4>
      <p className="text-xs text-gray-500">Save variation names, SKUs, attributes, stock and price adjustments to the existing product service. Price adjustments are in the product&apos;s listing currency ({currency}) — variations inherit it so the maths stays exact. Variant-specific checkout is not enabled in the current cart contract.</p>
      <div className="grid md:grid-cols-2 gap-3">
        <input className="border rounded p-2" aria-label="Variation name" placeholder="Name e.g. Red / Large" value={name} onChange={e => setName(e.target.value)} />
        <input className="border rounded p-2" aria-label="Variation SKU" placeholder="SKU optional" value={sku} onChange={e => setSku(e.target.value)} />
        <input className="border rounded p-2 font-mono text-xs" aria-label="Variation attributes JSON" placeholder='Attributes JSON e.g. {"color":"Red"}' value={attrs} onChange={e => setAttrs(e.target.value)} />
        <div className="flex gap-2">
          <input type="number" className="min-w-0 border rounded p-2 flex-1" aria-label={`Variation price adjustment (${currency})`} placeholder={`Price adjustment (${currency})`} value={priceAdj} onChange={e => setPriceAdj(Number(e.target.value))} />
          <input type="number" className="min-w-0 border rounded p-2 flex-1" aria-label="Variation stock" min="0" placeholder="Stock" value={stock} onChange={e => setStock(Number(e.target.value))} />
        </div>
      </div>
      <button disabled={busy} onClick={add} type="button" className={styles.button}>{busy ? 'Saving…' : 'Save variation'}</button>{error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <div className="space-y-2 mt-3">
        {variations.map((v, i) => (
          <div key={i} className="flex justify-between items-center bg-gray-50 dark:bg-gray-800 p-2 rounded text-sm">
            <div><span className="font-medium">{v.name}</span> <span className="text-gray-500">{JSON.stringify(v.attributes)}</span></div>
            <div className="flex gap-3"><span>{v.price_adjustment >= 0 ? '+' : ''}{v.price_adjustment} {currency}</span><span>{v.stock} units</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}
