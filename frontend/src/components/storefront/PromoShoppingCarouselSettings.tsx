'use client';

import { useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import type { Homepage } from '@/types/store.types';
import toast from 'react-hot-toast';
import { PROMO_SHOPPING_DEFAULT_COPY, type PromoImageFit } from '@/components/marketplace-home/promoCarousel';

interface Props {
  homepage: Homepage;
  onSave: (config: Record<string, unknown>) => Promise<void>;
}

interface ShoppingCarouselSettings {
  title: string;
  subtitle: string;
  imageFit: PromoImageFit;
}

function readSettings(homepage: Homepage): ShoppingCarouselSettings {
  const config = (homepage.config ?? {}) as Record<string, unknown>;
  const stored = config.promoShoppingCarousel && typeof config.promoShoppingCarousel === 'object'
    ? config.promoShoppingCarousel as Record<string, unknown>
    : {};
  return {
    title: typeof stored.title === 'string' && stored.title.trim()
      ? stored.title
      : PROMO_SHOPPING_DEFAULT_COPY.title,
    subtitle: typeof stored.subtitle === 'string' && stored.subtitle.trim()
      ? stored.subtitle
      : PROMO_SHOPPING_DEFAULT_COPY.subtitle,
    imageFit: stored.imageFit === 'contain' ? 'contain' : 'cover',
  };
}

export default function PromoShoppingCarouselSettings({ homepage, onSave }: Props) {
  const [settings, setSettings] = useState<ShoppingCarouselSettings>(() => readSettings(homepage));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSettings(readSettings(homepage));
  }, [homepage]);

  async function save() {
    const nextSettings: ShoppingCarouselSettings = {
      title: settings.title.trim() || PROMO_SHOPPING_DEFAULT_COPY.title,
      subtitle: settings.subtitle.trim() || PROMO_SHOPPING_DEFAULT_COPY.subtitle,
      imageFit: settings.imageFit,
    };
    const config = (homepage.config ?? {}) as Record<string, unknown>;
    const previous = config.promoShoppingCarousel && typeof config.promoShoppingCarousel === 'object'
      ? config.promoShoppingCarousel as Record<string, unknown>
      : {};

    setSaving(true);
    try {
      await onSave({
        ...config,
        promoShoppingCarousel: { ...previous, ...nextSettings },
      });
      setSettings(nextSettings);
      toast.success('Today’s promotions settings saved');
    } catch {
      toast.error('Today’s promotions settings could not be saved');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby={`promo-shopping-settings-${homepage.id}`} className="space-y-3 rounded-lg border border-gray-200 bg-white/80 p-3">
      <div>
        <h3 id={`promo-shopping-settings-${homepage.id}`} className="text-xs font-bold text-gray-900">Today’s promotions</h3>
        <p className="text-[10px] text-gray-500">Edit the section heading, description and promotional image fit. Manage individual campaign cards below.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Section heading"
          value={settings.title}
          maxLength={80}
          onChange={(event) => setSettings((current) => ({ ...current, title: event.target.value }))}
        />
        <Input
          label="Section description"
          value={settings.subtitle}
          maxLength={160}
          onChange={(event) => setSettings((current) => ({ ...current, subtitle: event.target.value }))}
        />
        <label className="space-y-1 text-sm font-medium text-gray-700">
          <span className="block">Promotional image fit</span>
          <select
            aria-label="Promotional image fit"
            value={settings.imageFit}
            onChange={(event) => setSettings((current) => ({ ...current, imageFit: event.target.value as PromoImageFit }))}
            className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30"
          >
            <option value="cover">Fill card image area (crop edges)</option>
            <option value="contain">Show the complete image</option>
          </select>
          <span className="block text-[10px] font-normal text-gray-500">Unused space with “Show the complete image” uses the card’s background colour.</span>
        </label>
      </div>
      <Button size="sm" isLoading={saving} onClick={() => void save()}>Save promotions settings</Button>
    </section>
  );
}
