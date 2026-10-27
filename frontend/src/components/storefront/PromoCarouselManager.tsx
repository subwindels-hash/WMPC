'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { PromoCardTile } from '@/components/marketplace-home/PromoShoppingCarousel';
import { toCards, visibleCards, type PromoCard } from '@/components/marketplace-home/promoCarousel';

// ============================================================
// WMPC — Promotional shopping carousel manager (admin console)
//
// Manages the web marketplace homepage carousel: create, edit, reorder,
// publish/unpublish, schedule, upload artwork and preview. It talks to the
// monetization promotional routes (GET/POST/PUT/DELETE /monetization/admin/
// promotions), which store cards as `banner_ads` rows under the
// HOMEPAGE_CAROUSEL placement — the same authority the banner console uses, so
// there is one promotional inventory and one audit trail.
//
// The cards rendered in the preview rail are the SAME components the homepage
// renders, so "preview" cannot drift from what publishes.
// ============================================================

interface Draft {
  id: number | null;
  title: string;
  eyebrow: string;
  body: string;
  offer: string;
  imageUrl: string;
  imageAlt: string;
  backgroundColor: string;
  targetUrl: string;
  startAt: string;
  endAt: string;
  isActive: boolean;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  title: '',
  eyebrow: '',
  body: '',
  offer: '',
  imageUrl: '',
  imageAlt: '',
  backgroundColor: '#fde8c8',
  targetUrl: '',
  startAt: '',
  endAt: '',
  isActive: true,
};

const local = (iso?: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16) : '');
const iso = (value: string) => (value ? new Date(value).toISOString() : '');

const STATUS_TONE: Record<string, string> = {
  LIVE: 'bg-emerald-100 text-emerald-800',
  SCHEDULED: 'bg-amber-100 text-amber-900',
  EXPIRED: 'bg-slate-200 text-slate-700',
  INACTIVE: 'bg-slate-200 text-slate-700',
  ARCHIVED: 'bg-rose-100 text-rose-800',
};

function draftFromCard(card: PromoCard): Draft {
  return {
    id: card.id,
    title: card.title,
    eyebrow: card.eyebrow ?? '',
    body: card.body ?? '',
    offer: card.offer ?? '',
    imageUrl: card.imageUrl,
    imageAlt: card.imageAlt ?? '',
    backgroundColor: card.backgroundColor ?? '#fde8c8',
    targetUrl: card.targetUrl,
    startAt: local(card.startAt),
    endAt: local(card.endAt),
    isActive: card.isActive !== false,
  };
}

export default function PromoCarouselManager() {
  const [cards, setCards] = useState<PromoCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [showArchived, setShowArchived] = useState(false);
  const [preview, setPreview] = useState<{ generatedAt: string; cards: PromoCard[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await api.get('/monetization/admin/promotions', {
        params: showArchived ? { includeArchived: 'true' } : undefined,
      });
      setCards(toCards(response.data?.data));
    } catch (error: any) {
      // Never render an outage as "no promotions yet" — that reads as data loss.
      setLoadError(error?.response?.data?.error?.message || 'Promotions could not be loaded.');
      setCards([]);
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => { void load(); }, [load]);

  const livePreview: PromoCard[] = useMemo(() => {
    // Local preview of the card being edited, so copy/colour/artwork can be
    // checked before it is saved (and therefore before it can publish).
    if (!draft.title || !draft.imageUrl || !draft.targetUrl) return [];
    return [{
      id: draft.id ?? -1,
      title: draft.title,
      eyebrow: draft.eyebrow || null,
      body: draft.body || null,
      offer: draft.offer || null,
      imageUrl: draft.imageUrl,
      imageAlt: draft.imageAlt || draft.title,
      backgroundColor: draft.backgroundColor,
      targetUrl: draft.targetUrl,
      isActive: draft.isActive,
    }];
  }, [draft]);

  async function save() {
    if (!draft.title.trim() || !draft.imageUrl.trim() || !draft.targetUrl.trim()) {
      toast.error('Headline, artwork and destination are required');
      return;
    }
    setSaving(true);
    const payload = {
      title: draft.title.trim(),
      eyebrow: draft.eyebrow.trim() || null,
      body: draft.body.trim() || null,
      offer: draft.offer.trim() || null,
      imageUrl: draft.imageUrl.trim(),
      imageAlt: draft.imageAlt.trim() || null,
      backgroundColor: draft.backgroundColor,
      targetUrl: draft.targetUrl.trim(),
      startAt: iso(draft.startAt) || null,
      endAt: iso(draft.endAt) || null,
      isActive: draft.isActive,
    };
    try {
      if (draft.id) await api.put(`/monetization/admin/promotions/${draft.id}`, payload);
      else await api.post('/monetization/admin/promotions', payload);
      toast.success(draft.id ? 'Promotional card updated' : 'Promotional card created');
      setDraft(EMPTY_DRAFT);
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'The promotional card could not be saved');
    } finally {
      setSaving(false);
    }
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await api.post('/monetization/admin/promotions/media', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = response.data?.data?.url;
      if (!url) throw new Error('No URL returned');
      setDraft((current) => ({ ...current, imageUrl: url }));
      toast.success('Artwork uploaded');
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'The artwork could not be uploaded');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const next = [...cards];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setCards(next);
    try {
      const response = await api.put('/monetization/admin/promotions/order', { order: next.map((card) => card.id) });
      setCards(toCards(response.data?.data));
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'The new order could not be saved');
      await load();
    }
  }

  async function toggleActive(card: PromoCard) {
    try {
      await api.put(`/monetization/admin/promotions/${card.id}`, { isActive: card.isActive === false });
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'The card could not be updated');
    }
  }

  async function remove(card: PromoCard) {
    if (!window.confirm(`Remove “${card.title}” from the homepage carousel? It stops serving immediately.`)) return;
    try {
      await api.delete(`/monetization/admin/promotions/${card.id}`);
      toast.success('Promotional card removed');
      if (draft.id === card.id) setDraft(EMPTY_DRAFT);
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'The card could not be removed');
    }
  }

  async function refreshServerPreview() {
    try {
      const response = await api.get('/monetization/admin/promotions/preview');
      setPreview({
        generatedAt: response.data?.data?.generatedAt ?? new Date().toISOString(),
        cards: toCards(response.data?.data?.cards),
      });
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'The preview could not be generated');
    }
  }

  const field = 'w-full rounded border border-gray-200 px-2 py-1 text-[11px]';

  return (
    <div className="mt-3 space-y-3 rounded-lg border border-gray-200 bg-white/80 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <strong className="block text-[11px] text-gray-800">Today’s promotions (web homepage)</strong>
          <p className="text-[10px] text-gray-500">
            Edit, schedule and order campaign cards shown below “More products to explore”. Change the section heading,
            description and image fit in the homepage settings above; the native app is unaffected.
          </p>
        </div>
        <div className="flex items-center gap-1">
          <label className="flex items-center gap-1 text-[9px] text-gray-600">
            <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
            Show removed
          </label>
          <Button size="sm" variant="secondary" onClick={() => void refreshServerPreview()}>Preview live</Button>
        </div>
      </div>

      {loadError && (
        <p role="alert" className="text-[10px] text-red-700">
          {loadError}{' '}
          <button type="button" className="font-semibold underline" onClick={() => void load()}>Retry</button>
        </p>
      )}

      {loading ? (
        <div className="h-16 animate-pulse rounded bg-gray-100" aria-busy="true" />
      ) : cards.length === 0 ? (
        <p className="text-[10px] text-gray-500">No promotional cards yet. Create one below.</p>
      ) : (
        <ol className="space-y-1">
          {cards.map((card, index) => (
            <li key={card.id} className="flex items-center gap-2 rounded border border-gray-100 p-1.5 text-[10px]">
              <button
                type="button"
                onClick={() => {
                  setDraft(draftFromCard(card));
                  // Reduced-motion users get an instant jump rather than a
                  // long smooth scroll back to the editor.
                  window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                aria-label={`Edit ${card.title}`}
              >
                <span className="h-8 w-12 shrink-0 overflow-hidden rounded" style={{ backgroundColor: card.backgroundColor ?? '#fde8c8' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 48px admin thumbnail of an already-optimized upload */}
                  <img src={card.imageUrl} alt="" className="h-full w-full object-cover" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-gray-800">{card.title}</span>
                  <span className="block truncate text-gray-500">
                    {card.eyebrow ? `${card.eyebrow} · ` : ''}{card.targetUrl}
                  </span>
                </span>
              </button>
              <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-bold ${STATUS_TONE[card.status ?? 'INACTIVE']}`}>
                {card.status ?? (card.isActive === false ? 'INACTIVE' : 'LIVE')}
              </span>
              <button type="button" onClick={() => void move(index, -1)} disabled={index === 0} className="rounded border px-1 disabled:opacity-30" aria-label={`Move ${card.title} earlier`}>↑</button>
              <button type="button" onClick={() => void move(index, 1)} disabled={index === cards.length - 1} className="rounded border px-1 disabled:opacity-30" aria-label={`Move ${card.title} later`}>↓</button>
              <button type="button" onClick={() => void toggleActive(card)} className="rounded border px-1" aria-label={`${card.isActive === false ? 'Publish' : 'Unpublish'} ${card.title}`}>
                {card.isActive === false ? 'Publish' : 'Unpublish'}
              </button>
              <button type="button" onClick={() => void remove(card)} className="rounded border px-1 text-red-700" aria-label={`Remove ${card.title}`}>Remove</button>
            </li>
          ))}
        </ol>
      )}

      <div className="grid gap-2 rounded border border-gray-100 p-2 sm:grid-cols-2">
        <p className="text-[10px] font-semibold text-gray-700 sm:col-span-2">
          {draft.id ? `Editing card #${draft.id}` : 'New promotional card'}
          {draft.id && <button type="button" className="ml-2 font-normal underline" onClick={() => setDraft(EMPTY_DRAFT)}>Cancel edit</button>}
        </p>
        <label className="text-[9px] text-gray-500">Headline
          <input className={field} value={draft.title} maxLength={120} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        </label>
        <label className="text-[9px] text-gray-500">Introductory line
          <input className={field} value={draft.eyebrow} maxLength={60} onChange={(event) => setDraft({ ...draft, eyebrow: event.target.value })} />
        </label>
        <label className="text-[9px] text-gray-500">Description
          <input className={field} value={draft.body} maxLength={180} onChange={(event) => setDraft({ ...draft, body: event.target.value })} />
        </label>
        <label className="text-[9px] text-gray-500">Offer / price (optional)
          <input className={field} value={draft.offer} maxLength={40} onChange={(event) => setDraft({ ...draft, offer: event.target.value })} />
        </label>
        <label className="text-[9px] text-gray-500">Destination (app route or https URL)
          <input className={field} value={draft.targetUrl} onChange={(event) => setDraft({ ...draft, targetUrl: event.target.value })} />
        </label>
        <label className="text-[9px] text-gray-500">Background colour
          <span className="flex items-center gap-1">
            <input type="color" aria-label="Background colour" value={draft.backgroundColor} onChange={(event) => setDraft({ ...draft, backgroundColor: event.target.value })} className="h-7 w-10 rounded border border-gray-200" />
            <input className={field} value={draft.backgroundColor} maxLength={7} onChange={(event) => setDraft({ ...draft, backgroundColor: event.target.value })} />
          </span>
        </label>
        <label className="text-[9px] text-gray-500">Artwork URL
          <input className={field} value={draft.imageUrl} onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })} />
        </label>
        <label className="text-[9px] text-gray-500">Artwork description (alt text)
          <input className={field} value={draft.imageAlt} maxLength={200} onChange={(event) => setDraft({ ...draft, imageAlt: event.target.value })} />
        </label>
        <label className="text-[9px] text-gray-500">
          Upload artwork (JPEG, PNG, WebP or AVIF · max 5 MB)
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            disabled={uploading}
            onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }}
            className="mt-1 block w-full text-[9px]"
          />
        </label>
        <label className="text-[9px] text-gray-500">Starts (optional)
          <input type="datetime-local" className={field} value={draft.startAt} onChange={(event) => setDraft({ ...draft, startAt: event.target.value })} />
        </label>
        <label className="text-[9px] text-gray-500">Ends (optional — leave blank to run indefinitely)
          <input type="datetime-local" className={field} value={draft.endAt} onChange={(event) => setDraft({ ...draft, endAt: event.target.value })} />
        </label>
        <label className="flex items-center gap-1 text-[10px] text-gray-700 sm:col-span-2">
          <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
          Active (published to the homepage when the schedule window is open)
        </label>

        <div className="sm:col-span-2">
          <p className="text-[9px] font-semibold text-gray-600">Preview</p>
          {(livePreview.length ? livePreview : visibleCards(preview?.cards ?? [])).length ? (
            <div className="promo-carousel-rail mt-1 flex snap-x gap-3 overflow-x-auto pb-2">
              {(livePreview.length ? livePreview : visibleCards(preview?.cards ?? [])).map((card) => (
                <PromoCardTile key={card.id} card={card} widthClassName="w-44" />
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-gray-500">Fill in a headline, artwork and destination to preview this card.</p>
          )}
          {preview && (
            <p className="mt-1 text-[9px] text-gray-500">
              Live homepage preview generated {new Date(preview.generatedAt).toLocaleString()} — {preview.cards.length} card(s) would publish right now.
            </p>
          )}
        </div>

        <div className="flex gap-2 sm:col-span-2">
          <Button size="sm" isLoading={saving} onClick={() => void save()}>{draft.id ? 'Save changes' : 'Create card'}</Button>
          {draft.id && <Button size="sm" variant="secondary" onClick={() => setDraft(EMPTY_DRAFT)}>Cancel</Button>}
        </div>
      </div>
    </div>
  );
}
