'use client';
import { useState } from 'react';

interface Variation {
  id?: number;
  sku?: string;
  name: string;
  attributes: Record<string, string>;
  price_adjustment: number;
  stock: number;
}

export default function VariationManager({ productId, initial = [] }: { productId: number; initial?: Variation[] }) {
  const [variations, setVariations] = useState<Variation[]>(initial);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [attrs, setAttrs] = useState('{"color":"Red","size":"Large"}');
  const [priceAdj, setPriceAdj] = useState(0);
  const [stock, setStock] = useState(0);

  const add = () => {
    try {
      const parsed = JSON.parse(attrs);
      setVariations([...variations, { name: name || Object.values(parsed).join(' / '), sku, attributes: parsed, price_adjustment: Number(priceAdj), stock: Number(stock) }]);
      setName('');
      setSku('');
    } catch {
      alert('Invalid attributes JSON');
    }
  };

  return (
    <div className="border rounded p-4 space-y-3">
      <h4 className="font-semibold">Variations — unlimited axes (color, size, material, storage, etc.)</h4>
      <p className="text-xs text-gray-500">Each variation carries its own SKU/barcode/quantity/weight/price/sale price/cost/media/360°/availability/status.</p>
      <div className="grid md:grid-cols-2 gap-3">
        <input className="border rounded p-2" placeholder="Name e.g. Red / Large" value={name} onChange={e => setName(e.target.value)} />
        <input className="border rounded p-2" placeholder="SKU optional" value={sku} onChange={e => setSku(e.target.value)} />
        <input className="border rounded p-2 font-mono text-xs" placeholder='Attributes JSON e.g. {"color":"Red"}' value={attrs} onChange={e => setAttrs(e.target.value)} />
        <div className="flex gap-2">
          <input type="number" className="border rounded p-2 flex-1" placeholder="Price adjustment" value={priceAdj} onChange={e => setPriceAdj(Number(e.target.value))} />
          <input type="number" className="border rounded p-2 flex-1" placeholder="Stock" value={stock} onChange={e => setStock(Number(e.target.value))} />
        </div>
      </div>
      <button onClick={add} type="button" className="bg-gray-900 text-white px-4 py-2 rounded text-sm">Add Variation</button>
      <div className="space-y-2 mt-3">
        {variations.map((v, i) => (
          <div key={i} className="flex justify-between items-center bg-gray-50 dark:bg-gray-800 p-2 rounded text-sm">
            <div><span className="font-medium">{v.name}</span> <span className="text-gray-500">{JSON.stringify(v.attributes)}</span></div>
            <div className="flex gap-3"><span>{v.price_adjustment >= 0 ? '+' : ''}{v.price_adjustment}</span><span>{v.stock} units</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}
