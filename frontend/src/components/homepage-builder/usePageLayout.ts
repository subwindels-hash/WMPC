'use client';

import { useContext, useEffect, useState } from 'react';
import { InitialContentContext } from '@/components/layout/InitialContent';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { websitePageFor } from '@/lib/websitePages';
import type { PublishedLayout } from './types';

export const PREVIEW_MESSAGE = 'wmpc:homepage-preview';

/** The layout the server already fetched for the first page shown. */
export interface InitialPageLayout { page: string; layout: PublishedLayout | null }

/**
 * What the website builder has for the current address: the published layout,
 * or the unsaved draft when the editor is showing this page in its preview.
 */
export function usePageLayout(pathname: string | null) {
  const initial = useContext(InitialContentContext).pageLayout;
  const page = websitePageFor(pathname);
  const [loaded, setLoaded] = useState<InitialPageLayout | null>(initial);
  const [draft, setDraft] = useState<PublishedLayout | null>(null);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    if (window.parent === window || !new URLSearchParams(window.location.search).has('wb-preview')) return;
    const receive = (event: MessageEvent) => {
      // Only the editor on this origin may drive the preview.
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === `${PREVIEW_MESSAGE}:copy`) {
        void import('./copyContent').then(({ copyContent }) => {
          const root = document.querySelector('[data-wmpc-content]');
          window.parent.postMessage({ type: `${PREVIEW_MESSAGE}:copied`, sections: root ? copyContent(root) : [] }, window.location.origin);
        });
      }
      if (event.data?.type === PREVIEW_MESSAGE) setDraft(event.data.layout);
    };
    setPreview(true);
    window.addEventListener('message', receive);
    window.parent.postMessage({ type: `${PREVIEW_MESSAGE}:ready` }, window.location.origin);
    return () => window.removeEventListener('message', receive);
  }, []);

  useEffect(() => {
    if (!page) return;
    let cancelled = false;
    cachedGet('/storefront/homepage', { params: { page } }, PUBLIC_CACHE_TTL_MS.homepage)
      .then((res) => { if (!cancelled) setLoaded({ page, layout: res.data?.data?.layout ?? null }); })
      // A page always renders, with or without its builder additions.
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [page]);

  if (preview) return { layout: draft, preview };
  return { layout: loaded && loaded.page === page ? loaded.layout : null, preview };
}
