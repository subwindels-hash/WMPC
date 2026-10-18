'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import ProductMediaInput, { type ProductMediaDraft } from '@/components/products/ProductMediaInput';

// ============================================================
// Edit-page panel for a product's photos and videos (the gallery buyers see).
// Saves through the product update route, which is owner-checked on the server.
// ============================================================

export default function ProductMediaPanel({
  productId,
  initial,
}: {
  productId: number;
  initial: { images?: string[]; videos?: string[] } | null | undefined;
}) {
  const [draft, setDraft] = useState<ProductMediaDraft>(() => ({
    images: initial?.images ?? [],
    videos: initial?.videos ?? [],
  }));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/products/${productId}`, { images: draft.images, videos: draft.videos });
      toast.success('Photos and videos saved');
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message || 'Could not save photos and videos');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-extrabold text-slate-900">Photos and videos</h2>
      <div className="mt-3">
        <ProductMediaInput value={draft} onChange={setDraft} disabled={saving} />
      </div>
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save photos and videos'}
        </button>
      </div>
    </section>
  );
}
