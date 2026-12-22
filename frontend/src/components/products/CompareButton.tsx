'use client';

import { useEffect, useState } from 'react';
import { getCompareIds, subscribeCompare, toggleCompareProduct } from '@/lib/compareStore';
import toast from 'react-hot-toast';

export default function CompareButton({
  productId,
  compact = false,
}: {
  productId: number;
  compact?: boolean;
}) {
  const [selected, setSelected] = useState(false);

  useEffect(() => {
    const sync = () => setSelected(getCompareIds().includes(productId));
    sync();
    return subscribeCompare(sync);
  }, [productId]);

  function handleToggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const res = toggleCompareProduct(productId);
    if (res.maxedOut) {
      toast.error('You can compare up to 4 products at a time');
      return;
    }
    setSelected(res.added);
    toast.success(
      res.added
        ? `Added to comparison (${res.ids.length}/4)`
        : 'Removed from comparison',
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={selected}
      // Compact (catalog card footer) is icon-only: the labelled button plus
      // the two reaction buttons do not fit dense catalog cards unclipped.
      aria-label={compact ? (selected ? 'Comparing' : 'Compare') : undefined}
      title={compact ? (selected ? 'Comparing' : 'Compare') : undefined}
      className={`inline-flex items-center justify-center gap-1 rounded-lg border font-semibold transition ${
        compact ? 'px-1.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
      } ${
        selected
          ? 'border-orange-600 bg-orange-50 text-orange-900'
          : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
      }`}
    >
      <span aria-hidden="true">{selected ? '✓' : '⇄'}</span>
      {compact
        ? <span className="sr-only">{selected ? 'Comparing' : 'Compare'}</span>
        : <span>{selected ? 'Comparing' : 'Compare'}</span>}
    </button>
  );
}
