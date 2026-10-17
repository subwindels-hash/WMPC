'use client';
import { useEffect, useState } from 'react';
import api from '@/lib/api';
import styles from '@/components/marketplace/marketplace.module.css';

interface ProductMedia { id: number; url: string; type: string; alt?: string | null; is_primary?: boolean }
const TYPES = ['image', 'video', 'audio', 'doc', 'pdf', 'manual'];
function safeUrl(value: string) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol); } catch { return false; }
}

/** Manage actual media records through the existing catalog API. This endpoint
 * registers URLs; it does not upload files or perform camera/360 reconstruction. */
export default function MediaManager({ productId }: { productId: number }) {
  const [items, setItems] = useState<ProductMedia[]>([]);
  const [url, setUrl] = useState('');
  const [alt, setAlt] = useState('');
  const [type, setType] = useState('image');
  const [primary, setPrimary] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false; const controller = new AbortController();
    setLoading(true); setError(''); setItems([]);
    api.get(`/catalog/media/${productId}`, { signal: controller.signal }).then(response => {
      if (!Array.isArray(response.data?.data)) throw new Error('Invalid media response');
      if (!cancelled) setItems(response.data.data);
    }).catch(() => { if (!cancelled) setError('Media records could not be loaded. Please retry.'); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [productId, revision]);
  async function add(event: React.FormEvent) {
    event.preventDefault(); if (saving) return;
    setSaved(false); setError('');
    if (!safeUrl(url.trim())) { setError('Enter a valid HTTPS or HTTP media URL.'); return; }
    setSaving(true);
    try {
      const response = await api.post(`/catalog/media/${productId}`, { url: url.trim(), type, alt: alt.trim(), isPrimary: primary });
      if (!response.data?.data?.id) throw new Error('Unconfirmed media save');
      setUrl(''); setAlt(''); setPrimary(false); setSaved(true); setRevision(value => value + 1);
    } catch { setError('Media was not confirmed saved. Your entries have been kept; verify your permission or connection and retry.'); }
    finally { setSaving(false); }
  }
  return <section aria-label="Product media" className={styles.panel}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-bold">Product media</h2><button disabled={loading || saving} className={styles.secondary} onClick={() => setRevision(value => value + 1)}>Refresh media</button></div>
    <p className="my-3 text-xs leading-5 text-neutral-600">Register an existing media URL. Local file upload, camera capture and 360°/3D generation are not supported by this editor; no captures or generated assets are simulated.</p>
    {loading ? <p role="status">Loading media…</p> : <ul className="mb-4 space-y-2">{items.map(item => <li key={item.id} className="break-words rounded border border-neutral-200 p-3 text-xs"><span>{item.type}{item.is_primary ? ' · Primary' : ''}</span>{safeUrl(item.url) ? <a className="ml-3 text-orange-800 underline" href={item.url} target="_blank" rel="noopener noreferrer">{item.alt || item.url}</a> : <span className="ml-3">Media URL unavailable</span>}</li>)}{!items.length && !error && <li className="text-xs text-neutral-600">No media records.</li>}</ul>}
    <form onSubmit={add} aria-label="Add product media URL" className="space-y-3">
      <fieldset disabled={saving || loading} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold">Media URL<input required type="url" className={`${styles.searchInput} mt-1`} value={url} onChange={event => setUrl(event.target.value)} /></label>
        <label className="text-xs font-semibold">Media description<input className={`${styles.searchInput} mt-1`} value={alt} onChange={event => setAlt(event.target.value)} /></label>
        <label className="text-xs font-semibold">Media type<select className={`${styles.searchInput} mt-1`} value={type} onChange={event => setType(event.target.value)}>{TYPES.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={primary} onChange={event => setPrimary(event.target.checked)} />Set as primary media</label>
      </fieldset>
      <button disabled={saving || loading} className={styles.button}>{saving ? 'Saving…' : 'Save media URL'}</button>
    </form>
    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    {saved && <p role="status" className="mt-3 text-sm text-green-800">Media URL saved. The gallery is refreshed from the server.</p>}
  </section>;
}
