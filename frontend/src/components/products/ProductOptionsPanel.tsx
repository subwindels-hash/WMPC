'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import type { VariantOptionsDef } from '@/lib/variantOptions';
import VariantOptionsEditor, { draftToOptions, type VariantDraft } from '@/components/products/VariantOptionsEditor';

// ============================================================
// Edit-page panel for a physical product's colour / size / weight options.
// Saves through the product update route (owner-checked on the server).
// ============================================================

function toDraft(def: VariantOptionsDef | null | undefined): VariantDraft {
  if (!def) return { colors: '', sizes: '', weights: [] };
  return {
    colors: def.colors.join(', '),
    sizes: def.sizes.join(', '),
    weights: def.weights.map((w) => ({ label: w.label, kg: String(w.kg), extra: w.priceAdjustment ? String(w.priceAdjustment) : '' })),
  };
}

export default function ProductOptionsPanel({
  productId,
  initial,
}: {
  productId: number;
  initial: VariantOptionsDef | null | undefined;
}) {
  const [draft, setDraft] = useState<VariantDraft>(() => toDraft(initial));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const { options, error } = draftToOptions(draft);
    if (error) {
      toast.error(error);
      return;
    }
    setSaving(true);
    try {
      await api.put(`/products/${productId}`, { variantOptions: options });
      toast.success(options ? 'Options saved' : 'Options cleared');
    } catch {
      toast.error('Could not save the options');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-extrabold text-slate-900">Colour, size and weight</h2>
      <div className="mt-3">
        <VariantOptionsEditor value={draft} onChange={setDraft} disabled={saving} />
      </div>
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save options'}
        </button>
      </div>
    </section>
  );
}
