'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import type { Homepage, HomepageTemplate } from '@/types/store.types';
import MarketplaceHome from '@/components/marketplace-home/MarketplaceHome';
import EnterpriseHome from '@/components/enterprise-home/EnterpriseHome';
import CommerceHome from '@/components/commerce-home/CommerceHome';
import SourcingHome from '@/components/sourcing-home/SourcingHome';
import B2BHome from '@/components/b2b-home/B2BHome';
import ClassicHomepage from './ClassicHomepage';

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
 * marketplace template is used as the safe default so the homepage never
 * renders blank.
 */

const FALLBACK_TEMPLATE: HomepageTemplate = 'MARKETPLACE';

function ResolverSkeleton() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[#f7f7fb]" role="status" aria-label="Loading homepage">
      <div className="flex flex-col items-center gap-3">
        <div className="h-11 w-16 animate-pulse rounded-xl bg-violet-200" />
        <div className="h-2.5 w-40 animate-pulse rounded bg-slate-200" />
        <div className="h-2 w-28 animate-pulse rounded bg-slate-200" />
        <span className="sr-only">Loading homepage</span>
      </div>
    </div>
  );
}

export default function HomepageRenderer() {
  const [homepage, setHomepage] = useState<Homepage | null>(null);
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/storefront/homepage')
      .then((res) => {
        if (cancelled) return;
        const active = res.data?.data as Homepage | null;
        setHomepage(active?.template ? active : null);
      })
      .catch(() => {
        if (!cancelled) setHomepage(null);
      })
      .finally(() => {
        if (!cancelled) setResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!resolved) return <ResolverSkeleton />;

  const template: HomepageTemplate = homepage?.template ?? FALLBACK_TEMPLATE;
  if (template === 'MARKETPLACE') return <MarketplaceHome />;
  if (template === 'ENTERPRISE') return <EnterpriseHome />;
  if (template === 'COMMERCE') return <CommerceHome />;
  if (template === 'SOURCING') return <SourcingHome />;
  if (template === 'B2B') return <B2BHome />;
  return <ClassicHomepage homepage={homepage} />;
}
