'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import api from '@/lib/api';
import { cachedGet } from '@/lib/publicDataCache';
import type { Homepage, HomepageTemplate } from '@/types/store.types';
import type { HomeCategory } from '@/components/marketplace-home/types';
// MARKETPLACE is the default template and the offline fallback, so it stays
// in the home route's main chunk. The other six templates load on demand —
// only the one actually selected ever downloads, cutting the home route's
// JS by roughly the sum of the unused templates (measured in the build
// before/after comparison). Each renders a skeleton of the same height
// while its chunk loads, so the swap does not shift layout.
import MarketplaceHome from '@/components/marketplace-home/MarketplaceHome';
import { campaignIsLive, fallbackTemplate } from '@/components/christmas-home/campaign';
import type { ChristmasHomepageConfig } from '@/components/christmas-home/types';

const EnterpriseHome = dynamic(() => import('@/components/enterprise-home/EnterpriseHome'), { loading: () => <ResolverSkeleton />, ssr: false });
const CommerceHome = dynamic(() => import('@/components/commerce-home/CommerceHome'), { loading: () => <ResolverSkeleton />, ssr: false });
const SourcingHome = dynamic(() => import('@/components/sourcing-home/SourcingHome'), { loading: () => <ResolverSkeleton />, ssr: false });
const B2BHome = dynamic(() => import('@/components/b2b-home/B2BHome'), { loading: () => <ResolverSkeleton />, ssr: false });
const ChristmasHome = dynamic(() => import('@/components/christmas-home/ChristmasHome'), { loading: () => <ResolverSkeleton />, ssr: false });
const BuilderHomepage = dynamic(() => import('@/components/homepage-builder/BuilderHomepage'), { loading: () => <ResolverSkeleton /> });
const ClassicHomepage = dynamic(() => import('./ClassicHomepage'), { loading: () => <ResolverSkeleton />, ssr: false });

/**
 * Multi-homepage system renderer.
 *
 * Resolves the admin-selected active homepage from `/storefront/homepage`
 * (the same public endpoint the Homepage Manager writes through) and renders
 * the matching template:
 *
 *   MARKETPLACE → the premium WMPC marketplace variant (hero / live /
 *                 subscriptions / products / vendors / announcements).
 *   ENTERPRISE  → the enterprise WMPC marketplace (mega menus, flash deals,
 *                 livestream commerce, stores/services/creators/digital/AI).
 *   CLASSIC / MINIMAL / BOLD / EDITORIAL / DEALS → the classic storefront
 *                 renderer with template-specific presentation.
 *
 * If the API is unreachable (offline preview / fresh install) the premium
 * WMPC marketplace template is used as the safe default so the homepage never
 * renders blank.
 */

const FALLBACK_TEMPLATE: HomepageTemplate = 'MARKETPLACE';

function ResolverSkeleton() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[#f7f7fb]" role="status" aria-label="Loading homepage">
      <div className="flex flex-col items-center gap-3">
        <div className="h-11 w-16 animate-pulse rounded-xl bg-primary-200" />
        <div className="h-2.5 w-40 animate-pulse rounded bg-slate-200" />
        <div className="h-2 w-28 animate-pulse rounded bg-slate-200" />
        <span className="sr-only">Loading homepage</span>
      </div>
    </div>
  );
}

export default function HomepageRenderer({ initialHomepage = null, initialCategories = [] }: { initialHomepage?: Homepage | null; initialCategories?: HomeCategory[] }) {
  // When the server already resolved the active homepage (see app/page.tsx),
  // the first paint is the real template: no skeleton and no round trip
  // standing between the browser and the storefront's own data requests.
  const serverResolved = Boolean(initialHomepage?.template);
  const [homepage, setHomepage] = useState<Homepage | null>(serverResolved ? initialHomepage : null);
  const [resolved, setResolved] = useState(serverResolved);

  useEffect(() => {
    let cancelled = false;
    // Admin preview: `/?preview=CHRISTMAS` renders a template without
    // activating it, so a seasonal homepage can be reviewed before launch.
    const preview = typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('preview')?.toUpperCase()
      : null;
    if (preview) {
      api
        .get('/storefront/homepages')
        .then((res) => {
          if (cancelled) return;
          const match = (res.data?.data as Homepage[] | undefined)?.find(item => item.template === preview);
          setHomepage(match ?? ({ id: -1, name: `${preview} preview`, template: preview as HomepageTemplate, config: null, is_active: false, is_default: false }));
        })
        .catch(() => {
          if (!cancelled) setHomepage({ id: -1, name: `${preview} preview`, template: preview as HomepageTemplate, config: null, is_active: false, is_default: false });
        })
        .finally(() => { if (!cancelled) setResolved(true); });
      return () => { cancelled = true; };
    }
    // De-duplicated with SiteChrome and the selected template's own hook —
    // all three share one in-flight request and a 30s client-side entry.
    // When the server resolved the template this is a BACKGROUND refresh, so a
    // long-lived tab still picks up an admin switching the active homepage
    // (and the shared cache makes it free if the template already asked for
    // it); when it did not, this is the blocking first paint, as before.
    cachedGet('/storefront/homepage', undefined, 30_000)
      .then((res) => {
        if (cancelled) return;
        const active = res.data?.data as Homepage | null;
        setHomepage(active?.template ? active : null);
      })
      .catch(() => {
        // A failed refresh must not tear down markup the server already
        // rendered correctly.
        if (!cancelled && !serverResolved) setHomepage(null);
      })
      .finally(() => {
        if (!cancelled) setResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, [initialHomepage, serverResolved]);

  if (!resolved) return <ResolverSkeleton />;

  let template: HomepageTemplate = homepage?.template ?? FALLBACK_TEMPLATE;

  // §49 — the seasonal Christmas homepage auto-deactivates once the
  // admin-scheduled campaign window closes and falls back to the configured
  // template (default MARKETPLACE), so the storefront never shows an expired
  // season.
  if (template === 'CHRISTMAS') {
    const christmasConfig = (homepage?.config ?? {}) as ChristmasHomepageConfig;
    if (campaignIsLive(christmasConfig.campaign)) return <ChristmasHome />;
    template = fallbackTemplate(christmasConfig) as HomepageTemplate;
  }

  // A layout published from the Homepage Builder replaces the built-in order.
  if (template === 'MARKETPLACE' && homepage?.layout) return <BuilderHomepage layout={homepage.layout} initialCategories={initialCategories} />;
  if (template === 'MARKETPLACE') return <MarketplaceHome initialCategories={initialCategories} />;
  if (template === 'ENTERPRISE') return <EnterpriseHome />;
  if (template === 'COMMERCE') return <CommerceHome />;
  if (template === 'SOURCING') return <SourcingHome />;
  if (template === 'B2B') return <B2BHome />;
  return <ClassicHomepage homepage={homepage} />;
}
