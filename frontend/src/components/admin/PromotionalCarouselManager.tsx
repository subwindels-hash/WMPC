'use client';

import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from 'react';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import { clearPublicDataCache } from '@/lib/publicDataCache';
import toast from 'react-hot-toast';
import { PromotionalCarouselCard } from '@/components/marketplace-home/PromotionalCarousel';
import {
  DEFAULT_PROMOTIONAL_CAROUSEL,
  LEGACY_PROMOTIONAL_CAROUSEL_SUBTITLE,
  normalizePromotionalCard,
  type PromotionalCard,
  type PromotionalCardType,
} from '@/components/marketplace-home/promotionalCarousel.types';

// Admin editor for the mixed-media homepage carousel. It deliberately writes
// through the EXISTING protected homepage config endpoint and uploads through
// the EXISTING builder media library / private storage stack.

interface AdminHomepage {
  id: number;
  name: string;
  template: string;
  is_active: boolean;
  is_default: boolean;
  config: Record<string, unknown> | null;
}

type AdminPromotionalCard = PromotionalCard & {
  isActive: boolean;
  startAt: string | null;
  endAt: string | null;
  sortOrder: number;
};

type UploadField = 'imageUrl' | 'posterUrl' | 'videoUrl' | 'captionsUrl';

const CARD_TYPES: Array<{ value: PromotionalCardType; label: string }> = [
  { value: 'image', label: 'Image card' },
  { value: 'video', label: 'Video card (play on click)' },
  { value: 'muted_autoplay', label: 'Muted autoplay video' },
];

const str = (value: unknown, fallback = ''): string => (
  typeof value === 'string' ? value : fallback
);
const bool = (value: unknown, fallback = false): boolean => (
  typeof value === 'boolean' ? value : fallback
);
const nullableDate = (value: unknown): string | null => (
  typeof value === 'string' && value.trim() ? value.trim() : null
);

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return `campaign-${crypto.randomUUID().slice(0, 8)}`;
  return `campaign-${Date.now().toString(36)}`;
}

function blankCard(index: number): AdminPromotionalCard {
  return {
    id: newId(),
    type: 'image',
    intro: 'NEW CAMPAIGN',
    headline: `Campaign ${index + 1}`,
    offer: '',
    ctaLabel: 'Shop now',
    destination: '/products',
    backgroundColor: '#e8f1ff',
    imageUrl: '/images/marketplace-fallback.png',
    posterUrl: '',
    imageAlt: 'Promotional campaign image',
    videoUrl: '',
    captionsUrl: '',
    captionsLabel: 'English',
    autoplay: false,
    loop: false,
    muted: false,
    showControls: false,
    isActive: false,
    startAt: null,
    endAt: null,
    sortOrder: index * 10,
  };
}

function adminCardFrom(input: unknown, index: number): AdminPromotionalCard {
  const raw = input && typeof input === 'object' && !Array.isArray(input)
    ? input as Record<string, unknown>
    : {};
  const fallback = DEFAULT_PROMOTIONAL_CAROUSEL.cards[index % DEFAULT_PROMOTIONAL_CAROUSEL.cards.length];
  const type = raw.type === 'video' || raw.type === 'muted_autoplay' ? raw.type : 'image';
  return {
    ...fallback,
    id: str(raw.id, `campaign-${index + 1}`) || `campaign-${index + 1}`,
    type,
    intro: str(raw.intro, fallback.intro),
    headline: str(raw.headline, fallback.headline),
    offer: str(raw.offer, ''),
    ctaLabel: str(raw.ctaLabel, 'Shop now') || 'Shop now',
    destination: str(raw.destination, '/products'),
    backgroundColor: str(raw.backgroundColor, fallback.backgroundColor),
    imageUrl: str(raw.imageUrl, ''),
    posterUrl: str(raw.posterUrl, ''),
    imageAlt: str(raw.imageAlt, fallback.imageAlt),
    videoUrl: str(raw.videoUrl, ''),
    captionsUrl: str(raw.captionsUrl, ''),
    captionsLabel: str(raw.captionsLabel, 'English'),
    autoplay: type === 'muted_autoplay' || (type === 'video' && bool(raw.autoplay)),
    loop: bool(raw.loop),
    muted: type === 'muted_autoplay' || bool(raw.muted),
    showControls: type !== 'image' || bool(raw.showControls),
    isActive: raw.isActive !== false,
    startAt: nullableDate(raw.startAt),
    endAt: nullableDate(raw.endAt),
    sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : index * 10,
  };
}

function starterCards(): AdminPromotionalCard[] {
  return DEFAULT_PROMOTIONAL_CAROUSEL.cards.map((card, index) => ({
    ...card,
    isActive: true,
    startAt: null,
    endAt: null,
    sortOrder: index * 10,
  }));
}

function toDateTimeLocal(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function fromDateTimeLocal(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function selectMarketplaceHomepage(homepages: AdminHomepage[]): AdminHomepage | null {
  const marketplace = homepages.filter((homepage) => homepage.template === 'MARKETPLACE');
  return marketplace.find((homepage) => homepage.is_active)
    ?? marketplace.find((homepage) => homepage.is_default)
    ?? marketplace[0]
    ?? null;
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return <label htmlFor={htmlFor} className="mb-1 block text-xs font-semibold text-gray-700">{children}</label>;
}

const controlClass = 'block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30';

export default function PromotionalCarouselManager() {
  const [homepages, setHomepages] = useState<AdminHomepage[]>([]);
  const [cards, setCards] = useState<AdminPromotionalCard[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [sectionTitle, setSectionTitle] = useState(DEFAULT_PROMOTIONAL_CAROUSEL.sectionTitle);
  const [sectionSubtitle, setSectionSubtitle] = useState(DEFAULT_PROMOTIONAL_CAROUSEL.sectionSubtitle);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [uploadingField, setUploadingField] = useState<UploadField | ''>('');

  const homepage = useMemo(() => selectMarketplaceHomepage(homepages), [homepages]);
  const selectedIndex = cards.findIndex((card) => card.id === selectedId);
  const selected = selectedIndex >= 0 ? cards[selectedIndex] : null;

  async function load() {
    setLoading(true);
    setLoadError('');
    try {
      const response = await api.get('/storefront/homepages');
      const list = Array.isArray(response.data?.data) ? response.data.data as AdminHomepage[] : [];
      const target = selectMarketplaceHomepage(list);
      const config = target?.config ?? {};
      const carousel = config.promotionalCarousel && typeof config.promotionalCarousel === 'object'
        ? config.promotionalCarousel as Record<string, unknown>
        : {};
      const loadedCards = Array.isArray(carousel.cards)
        ? carousel.cards.map(adminCardFrom)
        : [];
      setHomepages(list);
      setCards(loadedCards);
      setSelectedId(loadedCards[0]?.id ?? '');
      setSectionTitle(str(carousel.sectionTitle, DEFAULT_PROMOTIONAL_CAROUSEL.sectionTitle));
      const savedSubtitle = str(carousel.sectionSubtitle, DEFAULT_PROMOTIONAL_CAROUSEL.sectionSubtitle);
      setSectionSubtitle(savedSubtitle === LEGACY_PROMOTIONAL_CAROUSEL_SUBTITLE
        ? DEFAULT_PROMOTIONAL_CAROUSEL.sectionSubtitle
        : savedSubtitle);
    } catch (error) {
      const message = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message
        || 'Promotional carousel settings could not be loaded.';
      setLoadError(message);
      setHomepages([]);
      setCards([]);
      setSelectedId('');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const updateSelected = (patch: Partial<AdminPromotionalCard>) => {
    if (!selected) return;
    setCards((current) => current.map((card) => card.id === selected.id ? { ...card, ...patch } : card));
  };

  const changeType = (type: PromotionalCardType) => {
    if (type === 'image') {
      updateSelected({ type, autoplay: false, muted: false, showControls: false, videoUrl: '', captionsUrl: '', posterUrl: '' });
    } else if (type === 'video') {
      updateSelected({ type, autoplay: false, showControls: true });
    } else {
      updateSelected({ type, autoplay: true, muted: true, showControls: true });
    }
  };

  const addCard = () => {
    const card = blankCard(cards.length);
    setCards((current) => [...current, card]);
    setSelectedId(card.id);
  };

  const loadStarterSet = () => {
    const starter = starterCards();
    setCards(starter);
    setSelectedId(starter[0]?.id ?? '');
    toast.success('Starter cards added. Save to publish.');
  };

  const removeSelected = () => {
    if (!selected) return;
    const next = cards.filter((card) => card.id !== selected.id);
    setCards(next);
    setSelectedId(next[Math.max(0, selectedIndex - 1)]?.id ?? '');
  };

  const moveSelected = (direction: -1 | 1) => {
    const targetIndex = selectedIndex + direction;
    if (!selected || targetIndex < 0 || targetIndex >= cards.length) return;
    const next = [...cards];
    [next[selectedIndex], next[targetIndex]] = [next[targetIndex], next[selectedIndex]];
    setCards(next);
  };

  async function upload(field: UploadField, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !selected) return;
    setUploadingField(field);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'promotional-carousel');
      formData.append('alt', selected.imageAlt || selected.headline);
      const response = await api.post('/builder/media', formData);
      const url = response.data?.data?.url;
      if (typeof url !== 'string' || !url.startsWith('/uploads/')) throw new Error('Upload did not return a media URL');
      updateSelected({ [field]: url } as Partial<AdminPromotionalCard>);
      toast.success('Media uploaded');
    } catch (error) {
      const message = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message
        || 'Upload failed. Use JPEG/PNG/WebP, MP4/WebM or WebVTT under 10 MB.';
      toast.error(message);
    } finally {
      setUploadingField('');
      event.target.value = '';
    }
  }

  async function save() {
    if (!homepage) {
      toast.error('No MARKETPLACE homepage is available to configure.');
      return;
    }
    setSaving(true);
    try {
      const payloadCards = cards.map((card, index) => ({
        ...card,
        sortOrder: index * 10,
        // Server validation normalizes dates and playback invariants again.
        startAt: card.startAt || null,
        endAt: card.endAt || null,
      }));
      const nextConfig: Record<string, unknown> = {
        ...(homepage.config ?? {}),
        promotionalCarousel: {
          ...((homepage.config?.promotionalCarousel as Record<string, unknown> | undefined) ?? {}),
          sectionTitle,
          sectionSubtitle,
          cards: payloadCards,
          updatedAt: new Date().toISOString(),
        },
      };
      await api.put(`/storefront/homepages/${homepage.id}/config`, { config: nextConfig });
      setHomepages((current) => current.map((item) => item.id === homepage.id ? { ...item, config: nextConfig } : item));
      // HomepageRenderer and MarketplaceHome share the short-lived public read
      // cache; drop it so the next homepage visit sees the published cards.
      clearPublicDataCache('/storefront/homepage');
      toast.success('Promotional carousel published');
    } catch (error) {
      const message = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message
        || 'Could not save promotional carousel.';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const previewCard = useMemo(() => {
    if (!selected) return null;
    return normalizePromotionalCard(selected) ?? {
      ...DEFAULT_PROMOTIONAL_CAROUSEL.cards[0],
      id: selected.id,
      type: 'image' as const,
      imageUrl: selected.imageUrl || DEFAULT_PROMOTIONAL_CAROUSEL.cards[0].imageUrl,
      headline: selected.headline || 'Your campaign headline',
      intro: selected.intro,
      offer: selected.offer,
      ctaLabel: selected.ctaLabel,
      destination: selected.destination,
      backgroundColor: /^#[0-9a-f]{6}$/i.test(selected.backgroundColor) ? selected.backgroundColor : '#e8f1ff',
      imageAlt: selected.imageAlt,
      autoplay: false,
      loop: false,
      muted: false,
      showControls: false,
    };
  }, [selected]);

  return (
    <div className="space-y-5" data-testid="promotional-carousel-manager">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Mixed-media promotional carousel</h2>
          <p className="mt-1 max-w-2xl text-sm text-gray-500">
            Manage image, video and silent-autoplay cards shown immediately below “Popular Categories” on the web marketplace homepage.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>Reload</Button>
          <Button variant="primary" size="sm" isLoading={saving} onClick={() => void save()} disabled={!homepage || cards.length === 0}>
            Save &amp; publish
          </Button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {loadError}{' '}
          <button type="button" className="font-semibold underline" onClick={() => void load()}>Retry</button>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(260px,330px)_minmax(0,1fr)]">
        <Card title="Campaign cards" subtitle={`${cards.length} cards · order is the homepage order`}>
          <div className="space-y-2">
            {cards.map((card, index) => (
              <div
                key={card.id}
                className={`rounded-lg border p-2 ${card.id === selectedId ? 'border-primary-400 bg-primary-50/60' : 'border-gray-200 bg-white'}`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(card.id)}
                  className="w-full text-left"
                  aria-pressed={card.id === selectedId}
                >
                  <span className="flex items-center gap-2">
                    <span className="h-5 w-1.5 rounded-full" style={{ backgroundColor: card.backgroundColor }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-gray-900">{card.headline || 'Untitled campaign'}</span>
                      <span className="mt-0.5 block truncate text-[10px] uppercase tracking-wide text-gray-500">
                        {CARD_TYPES.find((type) => type.value === card.type)?.label} · {card.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </span>
                  </span>
                </button>
                <div className="mt-2 flex items-center gap-1">
                  <button type="button" onClick={() => moveSelected(-1)} disabled={index === 0 || card.id !== selectedId} aria-label={`Move ${card.headline} up`} className="rounded border px-1.5 text-xs disabled:opacity-30">↑</button>
                  <button type="button" onClick={() => moveSelected(1)} disabled={index === cards.length - 1 || card.id !== selectedId} aria-label={`Move ${card.headline} down`} className="rounded border px-1.5 text-xs disabled:opacity-30">↓</button>
                  <button type="button" onClick={() => { setSelectedId(card.id); setCards((current) => current.map((item) => item.id === card.id ? { ...item, isActive: !item.isActive } : item)); }} aria-label={`${card.isActive ? 'Deactivate' : 'Activate'} ${card.headline}`} className="ml-auto rounded border px-1.5 text-[10px] font-semibold">
                    {card.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            ))}
            {cards.length === 0 && !loading && <p className="py-5 text-center text-sm text-gray-500">No carousel cards yet.</p>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={addCard}>Add card</Button>
            {cards.length === 0 && <Button size="sm" variant="ghost" onClick={loadStarterSet}>Load starter set</Button>}
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="Section copy">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Section title" value={sectionTitle} onChange={(event) => setSectionTitle(event.target.value)} maxLength={80} />
              <Input label="Section subtitle" value={sectionSubtitle} onChange={(event) => setSectionSubtitle(event.target.value)} maxLength={160} />
            </div>
          </Card>

          {selected && (
            <Card title={`Edit: ${selected.headline || 'Untitled campaign'}`} subtitle="Changes are previewed locally until Save & publish.">
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <FieldLabel htmlFor={`${selected.id}-type`}>Card format</FieldLabel>
                      <select id={`${selected.id}-type`} value={selected.type} onChange={(event) => changeType(event.target.value as PromotionalCardType)} className={controlClass}>
                        {CARD_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <FieldLabel htmlFor={`${selected.id}-status`}>Publication</FieldLabel>
                      <label htmlFor={`${selected.id}-status`} className="flex h-[42px] items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm">
                        <input id={`${selected.id}-status`} type="checkbox" checked={selected.isActive} onChange={(event) => updateSelected({ isActive: event.target.checked })} />
                        Active on homepage
                      </label>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Introductory text" value={selected.intro} onChange={(event) => updateSelected({ intro: event.target.value })} maxLength={90} />
                    <Input label="Headline" value={selected.headline} onChange={(event) => updateSelected({ headline: event.target.value })} maxLength={90} />
                    <Input label="Offer or price (optional)" value={selected.offer} onChange={(event) => updateSelected({ offer: event.target.value })} maxLength={60} placeholder="e.g. From ₦8,500" />
                    <Input label="Call to action" value={selected.ctaLabel} onChange={(event) => updateSelected({ ctaLabel: event.target.value })} maxLength={35} />
                    <Input label="Destination route or HTTPS URL" value={selected.destination} onChange={(event) => updateSelected({ destination: event.target.value })} maxLength={600} placeholder="/products?deals=1" />
                    <Input label="Image alternative text" value={selected.imageAlt} onChange={(event) => updateSelected({ imageAlt: event.target.value })} maxLength={180} />
                    <div>
                      <FieldLabel htmlFor={`${selected.id}-color`}>Background color</FieldLabel>
                      <div className="flex gap-2">
                        <input id={`${selected.id}-color`} type="color" value={/^#[0-9a-f]{6}$/i.test(selected.backgroundColor) ? selected.backgroundColor : '#e8f1ff'} onChange={(event) => updateSelected({ backgroundColor: event.target.value })} className="h-10 w-12 cursor-pointer rounded border border-gray-300 bg-white p-1" aria-label="Choose background color" />
                        <Input value={selected.backgroundColor} onChange={(event) => updateSelected({ backgroundColor: event.target.value })} maxLength={7} aria-label="Background hex color" />
                      </div>
                    </div>
                    <div>
                      <FieldLabel htmlFor={`${selected.id}-start`}>Campaign start (optional)</FieldLabel>
                      <input id={`${selected.id}-start`} type="datetime-local" value={toDateTimeLocal(selected.startAt)} onChange={(event) => updateSelected({ startAt: fromDateTimeLocal(event.target.value) })} className={controlClass} />
                    </div>
                    <div>
                      <FieldLabel htmlFor={`${selected.id}-end`}>Campaign end (optional)</FieldLabel>
                      <input id={`${selected.id}-end`} type="datetime-local" value={toDateTimeLocal(selected.endAt)} onChange={(event) => updateSelected({ endAt: fromDateTimeLocal(event.target.value) })} className={controlClass} />
                    </div>
                  </div>

                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">Media</h4>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {selected.type === 'image' ? (
                        <>
                          <Input label="Image URL" value={selected.imageUrl} onChange={(event) => updateSelected({ imageUrl: event.target.value })} placeholder="/uploads/... or /images/..." />
                          <div>
                            <FieldLabel htmlFor={`${selected.id}-image-upload`}>Upload image</FieldLabel>
                            <input id={`${selected.id}-image-upload`} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => void upload('imageUrl', event)} className="block w-full text-xs" />
                            {uploadingField === 'imageUrl' && <span className="text-xs text-primary-700">Uploading…</span>}
                          </div>
                        </>
                      ) : (
                        <>
                          <Input label="Poster image URL" value={selected.posterUrl} onChange={(event) => updateSelected({ posterUrl: event.target.value })} placeholder="/uploads/poster.jpg" />
                          <div>
                            <FieldLabel htmlFor={`${selected.id}-poster-upload`}>Upload poster</FieldLabel>
                            <input id={`${selected.id}-poster-upload`} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => void upload('posterUrl', event)} className="block w-full text-xs" />
                            {uploadingField === 'posterUrl' && <span className="text-xs text-primary-700">Uploading…</span>}
                          </div>
                          <Input label="Video URL (MP4/H.264 or WebM)" value={selected.videoUrl} onChange={(event) => updateSelected({ videoUrl: event.target.value })} placeholder="/uploads/promo.mp4" />
                          <div>
                            <FieldLabel htmlFor={`${selected.id}-video-upload`}>Upload video (max 10 MB)</FieldLabel>
                            <input id={`${selected.id}-video-upload`} type="file" accept=".mp4,.m4v,.webm,video/mp4,video/webm" onChange={(event) => void upload('videoUrl', event)} className="block w-full text-xs" />
                            {uploadingField === 'videoUrl' && <span className="text-xs text-primary-700">Uploading…</span>}
                          </div>
                          <Input label="Captions URL (optional WebVTT)" value={selected.captionsUrl} onChange={(event) => updateSelected({ captionsUrl: event.target.value })} placeholder="/uploads/captions.vtt" />
                          <div>
                            <FieldLabel htmlFor={`${selected.id}-captions-upload`}>Upload captions (.vtt)</FieldLabel>
                            <input id={`${selected.id}-captions-upload`} type="file" accept=".vtt,text/vtt" onChange={(event) => void upload('captionsUrl', event)} className="block w-full text-xs" />
                            {uploadingField === 'captionsUrl' && <span className="text-xs text-primary-700">Uploading…</span>}
                          </div>
                          <Input label="Caption language" value={selected.captionsLabel} onChange={(event) => updateSelected({ captionsLabel: event.target.value })} maxLength={50} />
                        </>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">Playback</h4>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.autoplay} disabled={selected.type !== 'video'} onChange={(event) => updateSelected({ autoplay: event.target.checked, muted: event.target.checked ? true : selected.muted })} /> Autoplay (video cards)</label>
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.loop} onChange={(event) => updateSelected({ loop: event.target.checked })} /> Loop</label>
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.muted} disabled={selected.type === 'muted_autoplay'} onChange={(event) => updateSelected({ muted: event.target.checked })} /> Start muted</label>
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.showControls} disabled={selected.type !== 'image'} onChange={(event) => updateSelected({ showControls: event.target.checked })} /> Show controls</label>
                    </div>
                    <p className="mt-2 text-xs text-gray-500">
                      Muted-autoplay cards always start silently and always expose accessible controls. Browser autoplay restrictions and reduced-motion preferences are respected.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" size="sm" onClick={removeSelected}>Remove card</Button>
                    <Button variant="primary" size="sm" isLoading={saving} onClick={() => void save()} disabled={!homepage}>Save &amp; publish</Button>
                  </div>
                </div>

                <aside aria-label={`Preview of ${selected.headline}`} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">Live preview</h4>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Unpublished</span>
                  </div>
                  {previewCard && <PromotionalCarouselCard card={previewCard} preview />}
                  <p className="text-xs leading-5 text-gray-500">
                    The preview uses the same card renderer as the homepage. Video playback controls are omitted here so the draft never starts downloading media.
                  </p>
                </aside>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
