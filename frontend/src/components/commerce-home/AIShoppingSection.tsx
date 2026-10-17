'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { formatNaira } from '@/lib/constants';
import type { Product } from '@/types/product.types';
import { parseNaturalLanguage } from '@/components/enterprise-home/EnterpriseHeader';

const ACTIONS: Array<{ label: string; icon: string; mode: string }> = [
  { label: 'Find Products', icon: '🔍', mode: 'products' },
  { label: 'Compare', icon: '⚖️', mode: 'compare' },
  { label: 'Find Best Deal', icon: '💎', mode: 'deals' },
  { label: 'Find Nearby', icon: '📍', mode: 'nearby' },
  { label: 'Ask AI', icon: '✨', mode: 'ai' },
];

const COMPARE_ROWS: Array<[string, (product: Product) => string]> = [
  ['Price', product => formatNaira(product.display_price ?? Number(product.price))],
  ['Rating', product => `${Number(product.average_rating).toFixed(1)} ★ (${product.rating_count})`],
  ['Seller', product => product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'],
  ['Stock', product => (Number(product.stock) > 0 ? 'In stock' : 'Out of stock')],
  ['Type', product => String(product.product_type || 'PHYSICAL')],
];

export function AIShoppingSection({ products }: { products: Product[] }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [compareIds, setCompareIds] = useState<number[]>([]);

  function run(mode: string) {
    const text = prompt.trim() || 'what should I buy today?';
    const params = new URLSearchParams();
    params.set('q', text);
    const parsed = parseNaturalLanguage(text);
    if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
    if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
    if (mode === 'deals') params.set('deals', '1');
    if (mode === 'nearby') params.set('nearby', '1');
    if (mode === 'compare') { setCompareIds(products.slice(0, 3).map(product => product.id)); return; }
    if (mode === 'ai') params.set('ai', '1');
    router.push(`/search?${params.toString()}`);
  }

  const compared = useMemo(() => products.filter(product => compareIds.includes(product.id)).slice(0, 3), [products, compareIds]);
  const toggle = (id: number) => setCompareIds(prev => (prev.includes(id) ? prev.filter(value => value !== id) : prev.length < 3 ? [...prev, id] : prev));

  return (
    <section aria-label="AI shopping" className="overflow-hidden rounded-2xl bg-gradient-to-r from-primary-950 via-primary-950 to-slate-950 p-5 text-white shadow-lg sm:p-7">
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[9px] font-black uppercase tracking-widest backdrop-blur">✨ Windels AI</span>
          <h2 className="mt-3 text-2xl font-black leading-tight tracking-tight sm:text-3xl">Shop Smarter With Windels AI</h2>
          <p className="mt-2 max-w-md text-xs leading-5 text-primary-100">Tell Windels what you&apos;re looking for in plain language — budgets, locations and preferences included.</p>
          <form onSubmit={event => { event.preventDefault(); run('products'); }} className="mt-5 flex h-13 overflow-hidden rounded-xl border border-white/20 bg-white/10 backdrop-blur focus-within:border-primary-300">
            <input value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="I need a laptop for university under ₦500,000" aria-label="Tell Windels AI what you're looking for" className="h-13 min-w-0 flex-1 bg-transparent px-4 text-sm text-white placeholder:text-primary-200/60 outline-none" />
            <button type="submit" className="flex items-center gap-2 bg-white px-5 text-xs font-extrabold text-primary-900 transition hover:bg-primary-50">Find<MarketplaceIcon name="arrowRight" className="h-4 w-4" /></button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {ACTIONS.map(action => (
              <button key={action.label} onClick={() => run(action.mode)} className="rounded-full bg-white/10 px-3.5 py-2 text-[10px] font-bold text-primary-100 ring-1 ring-white/15 backdrop-blur transition hover:bg-white/20">{action.icon} {action.label}</button>
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-white/8 p-4 ring-1 ring-white/10 backdrop-blur">
          <p className="text-[10px] font-black uppercase tracking-widest text-primary-300">⚖️ Compare Products</p>
          <p className="mt-1 text-[10px] text-primary-100">Pick up to 3 products to compare price, rating, seller and stock side by side.</p>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {products.slice(0, 8).map(product => (
              <button key={product.id} onClick={() => toggle(product.id)} aria-pressed={compareIds.includes(product.id)} className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[9px] font-bold transition ${compareIds.includes(product.id) ? 'bg-white text-primary-900' : 'bg-white/10 text-primary-100 ring-1 ring-white/15 hover:bg-white/20'}`}>
                {compareIds.includes(product.id) ? '✓ ' : '+'}{product.name.slice(0, 22)}{product.name.length > 22 ? '…' : ''}
              </button>
            ))}
          </div>
          {compared.length > 1 ? (
            <div className="mt-3 overflow-x-auto rounded-xl bg-white text-slate-900">
              <table className="w-full min-w-[420px] text-left text-[10px]">
                <thead>
                  <tr className="border-b border-slate-100 text-[9px] uppercase tracking-wider text-slate-400">
                    <th className="px-3 py-2">Feature</th>
                    {compared.map(product => <th key={product.id} className="px-3 py-2 font-bold text-slate-700">{product.name.slice(0, 18)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {COMPARE_ROWS.map(row => (
                    <tr key={row[0]} className="border-b border-slate-50">
                      <td className="px-3 py-2 font-bold text-slate-500">{row[0]}</td>
                      {compared.map(product => <td key={product.id} className="px-3 py-2 font-semibold">{row[1](product)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 rounded-xl bg-white/10 py-8 text-center text-[10px] text-primary-100">Select 2–3 products to see the comparison table.</p>
          )}
          <p className="mt-3 text-[9px] text-primary-200/80">Ask Windels AI to explain the differences between any products.</p>
        </div>
      </div>
      <p className="mt-4 text-center text-[9px] text-primary-200/70">Examples: “Find me a good phone under ₦300,000 near Abuja” · “Best laptop for programming” · “Compare these products”</p>
      <Link href="/search?ai=1" className="sr-only">Open AI search</Link>
    </section>
  );
}
