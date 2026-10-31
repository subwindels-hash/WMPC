'use client';
import { useEffect, useMemo, useState } from 'react';
import { vendorProductsApi, type CategoryNode } from '@/lib/vendorProducts';

/** Searchable cascading Department → Subcategory → Child category selector over the live catalogue tree. */
export default function CategoryCascade({ value, onChange }: { value: number | null; onChange: (id: number | null, path: string) => void }) {
  const [tree, setTree] = useState<CategoryNode[]>([]);
  const [error, setError] = useState('');
  const [path, setPath] = useState<number[]>([]);
  const [queries, setQueries] = useState<string[]>(['', '', '']);

  useEffect(() => {
    let cancelled = false;
    vendorProductsApi.categories().then((rows) => { if (!cancelled) setTree(rows); })
      .catch(() => { if (!cancelled) setError('Categories could not be loaded. Check your connection and retry.'); });
    return () => { cancelled = true; };
  }, []);

  const flat = useMemo(() => {
    const map = new Map<number, CategoryNode>();
    const walk = (nodes: CategoryNode[]) => nodes.forEach((n) => { map.set(n.id, n); walk(n.children); });
    walk(tree);
    return map;
  }, [tree]);

  // Expand the selected value into its ancestor path once the tree arrives.
  useEffect(() => {
    if (!value || !flat.size) return;
    const ancestors: number[] = [];
    let cur: CategoryNode | undefined = flat.get(value);
    while (cur) { ancestors.unshift(cur.id); cur = cur.parentId ? flat.get(cur.parentId) : undefined; }
    setPath((prev) => (prev.join() === ancestors.join() ? prev : ancestors));
  }, [value, flat]);

  function levelOptions(level: number): CategoryNode[] {
    if (level === 0) return tree;
    const parent = flat.get(path[level - 1]);
    return parent?.children ?? [];
  }
  function pick(level: number, id: number | null) {
    const next = [...path.slice(0, level), ...(id ? [id] : [])];
    setPath(next);
    const leaf = next.length ? next[next.length - 1] : null;
    onChange(leaf, next.map((n) => flat.get(n)?.name ?? '').filter(Boolean).join(' › '));
  }

  const labels = ['Department', 'Subcategory', 'Child category'];
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-3">
      {[0, 1, 2].map((level) => {
        const options = levelOptions(level);
        const q = queries[level].toLowerCase();
        const visible = q ? options.filter((o) => o.name.toLowerCase().includes(q)) : options;
        const disabled = level > 0 && !path[level - 1];
        return (
          <label key={level} className="min-w-0 text-xs font-semibold">
            {labels[level]}{level === 0 ? ' *' : ''}
            <input
              className="mt-1 w-full min-w-0 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
              placeholder={`Search ${labels[level].toLowerCase()}…`}
              value={queries[level]} disabled={disabled}
              onChange={(e) => setQueries((old) => old.map((v, i) => (i === level ? e.target.value : v)))}
            />
            <select
              className="mt-1 w-full min-w-0 rounded-md border border-slate-200 px-2 py-2 text-sm"
              value={path[level] ?? ''} disabled={disabled || !options.length}
              onChange={(e) => pick(level, e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">{disabled ? '— select parent first —' : options.length ? `— choose ${labels[level].toLowerCase()} —` : '— none —'}</option>
              {visible.map((o) => <option key={o.id} value={o.id}>{o.icon ? `${o.icon} ` : ''}{o.name}</option>)}
            </select>
          </label>
        );
      })}
      {error && <p role="alert" className="text-xs text-red-700 sm:col-span-3">{error}</p>}
      {path.length > 0 && (
        <p className="text-[11px] text-slate-500 sm:col-span-3">
          Selected: <strong className="text-slate-700">{path.map((n) => flat.get(n)?.name).filter(Boolean).join(' › ')}</strong>
        </p>
      )}
    </div>
  );
}
