'use client';

import { useEffect, useId, useState } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';

export const INPUT = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
export const SMALL = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#b8860b] disabled:opacity-40';

export const errorMessage = (error: any) => error?.response?.data?.error?.message || error?.response?.data?.message || 'Something went wrong';

export function Field({ label, value = '', onChange, multiline, type = 'text', maxLength }: {
  label: string; value?: string | number; onChange: (value: string) => void; multiline?: boolean; type?: string; maxLength?: number;
}) {
  return <label className="block text-xs font-semibold text-slate-700">{label}
    {multiline
      ? <textarea className={INPUT} rows={4} value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
      : <input className={INPUT} type={type} value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />}
  </label>;
}

export function Select({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (value: string) => void }) {
  return <label className="block text-xs font-semibold text-slate-700">{label}
    <select className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  </label>;
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}
  </label>;
}

export function ImageField({ label, value = '', onChange }: { label: string; value?: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await api.post('/admin/homepage-builder/media', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      onChange(res.data.data.url);
      toast.success('Image uploaded');
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <div className="text-xs font-semibold text-slate-700">
    <Field label={label} value={value} onChange={onChange} />
    <div className="mt-1 flex items-center gap-2">
      {value && <img src={value} alt="" className="h-10 w-16 rounded object-cover" />}
      <label htmlFor={inputId} className={`${SMALL} cursor-pointer`}>{busy ? 'Uploading…' : value ? 'Replace image' : 'Upload image'}</label>
      <input id={inputId} type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif" disabled={busy}
        onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
      {value && <button type="button" className={SMALL} onClick={() => onChange('')}>Remove</button>}
    </div>
  </div>;
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <div className="flex items-end gap-2">
    <label className="block text-xs font-semibold text-slate-700">{label}
      <input type="color" className="mt-1 block h-9 w-16 rounded border border-slate-300" value={value || '#ffffff'} onChange={(e) => onChange(e.target.value)} />
    </label>
    {value && <button type="button" className={SMALL} onClick={() => onChange('')}>Clear</button>}
  </div>;
}

/** Hand-picking products, vendors or categories from real records. */
export function Picker({ kind, ids, onChange }: { kind: 'products' | 'vendors' | 'categories'; ids: number[]; onChange: (ids: number[]) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Array<{ id: number; label: string }>>([]);
  const [names, setNames] = useState<Record<number, string>>({});
  const remember = (rows: Array<{ id: number; label: string }>) => setNames((old) => ({ ...old, ...Object.fromEntries(rows.map((r) => [r.id, r.label])) }));
  const chosen = ids.join(',');

  useEffect(() => {
    if (!chosen) return;
    api.get('/admin/homepage-builder/options', { params: { kind, ids: chosen } }).then((res) => remember(res.data.data)).catch(() => undefined);
  }, [kind, chosen]);
  useEffect(() => {
    const timer = setTimeout(() => {
      api.get('/admin/homepage-builder/options', { params: { kind, q } })
        .then((res) => { setResults(res.data.data); remember(res.data.data); })
        .catch(() => setResults([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [kind, q]);

  return <div className="space-y-2">
    <ul className="space-y-1">
      {ids.map((id) => <li key={id} className="flex items-center justify-between gap-2 rounded bg-slate-100 px-2 py-1 text-xs">
        <span className="truncate">{names[id] ?? `#${id}`}</span>
        <button type="button" className="font-bold text-rose-700" aria-label={`Remove ${names[id] ?? id}`} onClick={() => onChange(ids.filter((v) => v !== id))}>✕</button>
      </li>)}
    </ul>
    <Field label={`Search ${kind}`} value={q} onChange={setQ} />
    <ul className="max-h-36 overflow-y-auto rounded border border-slate-200">
      {results.filter((r) => !ids.includes(r.id)).map((r) => <li key={r.id}>
        <button type="button" className="w-full truncate px-2 py-1 text-left text-xs hover:bg-slate-50" disabled={ids.length >= 24} onClick={() => onChange([...ids, r.id])}>+ {r.label}</button>
      </li>)}
      {!results.length && <li className="px-2 py-1 text-xs text-slate-500">No matches</li>}
    </ul>
  </div>;
}
