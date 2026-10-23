'use client';

import { useState } from 'react';
import styles from '@/components/marketplace/marketplace.module.css';
import PriceCurrencyField from '@/components/products/PriceCurrencyField';

export interface ProductDetailsUpdate {
  name: string;
  description: string;
  price: number;
  /** Listing currency (ISO 4217). The original price stays in this currency. */
  currency: string;
  stock: number;
}
interface Props {
  initial: { name?: string; description?: string; price?: string | number; stock?: number; currency?: string; product_type?: string; sku?: string };
  onSubmit: (data: ProductDetailsUpdate) => Promise<void>;
}

/** Edit only fields actually accepted by PUT /products/:id. Creation remains in
 * TypedProductBuilder. Do not silently discard SKU/type-extension edits or tags. */
export default function UnifiedProductForm({ onSubmit, initial }: Props) {
  const [name, setName] = useState(initial.name ?? '');
  const [description, setDescription] = useState(initial.description ?? '');
  const [price, setPrice] = useState(String(initial.price ?? ''));
  const [currency, setCurrency] = useState(initial.currency || '');
  const [stock, setStock] = useState(String(initial.stock ?? ''));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError(''); setSaved(false);
    const amount = Number(price); const quantity = Number(stock);
    if (name.trim().length < 2 || !price.trim() || !Number.isFinite(amount) || amount <= 0 || !stock.trim() || !Number.isSafeInteger(quantity) || quantity < 0) {
      setError('Enter a name of at least two characters, a positive price and a non-negative whole stock quantity.'); return;
    }
    setLoading(true);
    try {
      await onSubmit({ name: name.trim(), description, price: amount, currency: (currency || initial.currency || 'NGN').toUpperCase(), stock: quantity });
      setSaved(true);
    } catch { setError('Product details were not confirmed saved. Your entries have been kept. Check your permission or connection and retry.'); }
    finally { setLoading(false); }
  }
  return <form aria-label="Edit product details" onSubmit={submit} className="space-y-4">
    <p className="text-xs leading-5 text-neutral-600">Type: {initial.product_type || 'Not recorded'}{initial.sku ? ` · SKU: ${initial.sku}` : ''}. This form updates core listing fields only. Existing type-specific settings are shown separately; changing those requires a supported update workflow. Tags and other settings are left unchanged.</p>
    <fieldset disabled={loading} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <label className="text-xs font-semibold">Product name<input name="name" className={`${styles.searchInput} mt-1`} required minLength={2} maxLength={200} value={name} onChange={event => setName(event.target.value)} /></label>
      <div className="sm:col-span-2">
        <PriceCurrencyField
          label={`Price (${(currency || initial.currency || 'NGN').toUpperCase()})`}
          amount={price}
          onAmountChange={setPrice}
          currency={(currency || initial.currency || '').toUpperCase()}
          onCurrencyChange={setCurrency}
          fallbackOptions={[initial.currency || 'NGN']}
          required
          disabled={loading}
          amountName="price"
          currencyName="currency"
        />
      </div>
      <label className="text-xs font-semibold">Catalog stock<input name="stock" type="number" className={`${styles.searchInput} mt-1`} required min="0" step="1" value={stock} onChange={event => setStock(event.target.value)} /></label>
      <label className="text-xs font-semibold sm:col-span-2">Description<textarea name="description" className={`${styles.searchInput} mt-1`} rows={4} maxLength={5000} value={description} onChange={event => setDescription(event.target.value)} /></label>
    </fieldset>
    <button type="submit" disabled={loading} className={styles.button}>{loading ? 'Saving…' : 'Save product details'}</button>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {saved && <p role="status" className="text-sm text-green-800">Product details saved.</p>}
  </form>;
}
