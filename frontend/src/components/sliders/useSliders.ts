'use client';

import { useContext, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { InitialContentContext } from '@/components/layout/InitialContent';
import { cachedGet } from '@/lib/publicDataCache';
import type { PublicSlider } from './types';

export interface InitialSliders { address: string; sliders: PublicSlider[] }

/** The saved sliders assigned to the current address. */
export function useSliders(pathname: string | null) {
  const initial = useContext(InitialContentContext).sliders;
  const search = useSearchParams()?.toString() ?? '';
  const address = pathname ? `${pathname}${search ? `?${search}` : ''}` : '';
  const [loaded, setLoaded] = useState<InitialSliders | null>(initial);

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    cachedGet('/storefront/homepage', { params: { sliders: address } }, 30_000)
      .then((res) => { if (!cancelled) setLoaded({ address, sliders: res.data?.data?.sliders ?? [] }); })
      // A page always renders, with or without its sliders.
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [address]);

  return loaded && loaded.address === address ? loaded.sliders : [];
}
