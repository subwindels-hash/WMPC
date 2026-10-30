'use client';

import { useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import CategoryImage from '@/components/marketplace/CategoryImage';
import type { ProductCategory } from '@/types/product.types';

/**
 * Cascading catalogue picker: department → subcategory → child category.
 *
 * Reads the same cached `GET /products/categories?depth=3` the storefront uses,
 * so a vendor filing a listing sees exactly the categories shoppers browse.
 * The preview shows the selected node's own artwork (child categories are
 * served the nearest ancestor's image by the API), so the vendor always sees
 * the picture their listing will be filed under.
 */
export default function CategoryPicker({
  value,
  onChange,
  disabled = false,
  allowEmpty = true,
  label = 'Catalogue category',
  id = 'category-picker',
}: {
  value: number | null | undefined;
  onChange: (categoryId: number | null) => void;
  disabled?: boolean;
  allowEmpty?: boolean;
  label?: string;
  id?: string;
}) {
  const [tree, setTree] = useState<ProductCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(false);
    api.get('/products/categories', { params: { depth: 3 } })
      .then(res => { if (!cancelled) setTree(Array.isArray(res.data?.data) ? res.data.data : []); })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  /** Trail of ancestors for the selected id, so the selects can re-open at the right place. */
  const trail = useMemo(() => {
    if (value == null) return [] as ProductCategory[];
    const walk = (nodes: ProductCategory[], path: ProductCategory[]): ProductCategory[] | null => {
      for (const node of nodes) {
        const next = [...path, node];
        if (node.id === value) return next;
        const found = node.children ? walk(node.children, next) : null;
        if (found) return found;
      }
      return null;
    };
    return walk(tree, []) ?? [];
  }, [tree, value]);

  const department = trail[0];
  const subcategory = trail[1];
  const selected = trail[trail.length - 1];
  const subOptions = department?.children ?? [];
  const childOptions = subcategory?.children ?? [];

  const selectClass = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900';

  return (
    <div className="space-y-2" data-testid="category-picker">
      <span className="block text-xs font-semibold text-gray-700 dark:text-gray-300">{label}</span>
      {loading ? (
        <p className="text-xs text-gray-500" role="status">Loading catalogue…</p>
      ) : error ? (
        <div role="alert" className="text-xs text-red-700">
          The catalogue could not be loaded. <button type="button" className="underline" onClick={() => setRevision(n => n + 1)}>Retry</button>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block">
            <span className="sr-only">Department</span>
            <select
              id={id}
              className={selectClass}
              disabled={disabled}
              value={department?.id ?? ''}
              onChange={event => {
                const next = tree.find(node => node.id === Number(event.target.value));
                onChange(next ? next.id : null);
              }}
            >
              {allowEmpty && <option value="">Choose a department…</option>}
              {tree.map(node => <option key={node.id} value={node.id}>{node.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="sr-only">Subcategory</span>
            <select
              className={selectClass}
              disabled={disabled || !department}
              value={subcategory?.id ?? ''}
              onChange={event => {
                const next = subOptions.find(node => node.id === Number(event.target.value));
                onChange(next ? next.id : (department?.id ?? null));
              }}
            >
              <option value="">All {department?.name ?? '…'}</option>
              {subOptions.map(node => <option key={node.id} value={node.id}>{node.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="sr-only">Child category</span>
            <select
              className={selectClass}
              disabled={disabled || !subcategory || childOptions.length === 0}
              value={selected && selected.id !== department?.id && selected.id !== subcategory?.id ? selected.id : ''}
              onChange={event => {
                const next = childOptions.find(node => node.id === Number(event.target.value));
                onChange(next ? next.id : (subcategory?.id ?? department?.id ?? null));
              }}
            >
              <option value="">All {subcategory?.name ?? '…'}</option>
              {childOptions.map(node => <option key={node.id} value={node.id}>{node.name}</option>)}
            </select>
          </label>
        </div>
      )}
      {selected && (
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 dark:border-gray-700 dark:bg-gray-800">
          <CategoryImage src={selected.image} alt={selected.image_alt || `${selected.name} on WMPC`} className="h-8 w-11 shrink-0" sizes="44px" />
          <span className="min-w-0 truncate text-[11px] text-gray-600 dark:text-gray-300">
            {trail.map(node => node.name).join(' › ')}
          </span>
        </div>
      )}
    </div>
  );
}
