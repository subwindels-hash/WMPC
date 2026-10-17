'use client';
import { useEffect, useState } from 'react';
import api from '@/lib/api';
import styles from '@/components/marketplace/marketplace.module.css';

export interface ProductInventory {
  quantity: number;
  reserved: number;
  available: number;
  incoming: number;
  damaged: number;
  low_stock_threshold: number;
  restock_threshold: number;
}
const fields = [['quantity', 'Quantity'], ['reserved', 'Reserved'], ['available', 'Available'], ['incoming', 'Incoming'], ['damaged', 'Damaged'], ['low_stock_threshold', 'Low-stock threshold']] as const;

/** Existing owner-protected inventory service; no fictional stock or adjustments.
 * Its GET initializes the ledger from catalog stock when no ledger exists. */
export default function InventoryPanel({ productId }: { productId: number }) {
  const [inventory, setInventory] = useState<ProductInventory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false; const controller = new AbortController();
    setLoading(true); setError(''); setInventory(null);
    api.get(`/catalog/inventory/${productId}`, { signal: controller.signal }).then(response => {
      const value = response.data?.data;
      if (!value || !fields.every(([key]) => typeof value[key] === 'number' && Number.isFinite(value[key]))) throw new Error('Invalid inventory response');
      if (!cancelled) setInventory(value);
    }).catch(() => { if (!cancelled) setError('Inventory records could not be loaded. No stock values have been substituted.'); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [productId, revision]);
  return <section className={styles.panel} aria-label="Product inventory records">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-bold">Inventory records</h2><button className={styles.secondary} disabled={loading} onClick={() => setRevision(value => value + 1)}>Refresh inventory</button></div>
    <p className="my-3 text-xs leading-5 text-neutral-600">Recorded inventory-ledger values, not a live stock guarantee. Catalog stock is shown above; records may differ. The existing service initializes a missing ledger from catalog stock. Checkout remains authoritative.</p>
    {loading ? <p role="status">Loading inventory…</p> : error ? <p role="alert" className="text-sm text-red-800">{error}</p> : inventory && <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{fields.map(([key, label]) => <div key={key} className="rounded border border-neutral-200 p-3"><dt className="text-xs text-neutral-600">{label}</dt><dd className="mt-1 text-lg font-bold">{inventory[key].toLocaleString()}</dd></div>)}</dl>
      {inventory.available <= inventory.low_stock_threshold && <p className="mt-3 text-xs font-semibold text-red-800">Recorded availability is at or below the low-stock threshold.</p>}
    </>}
  </section>;
}
