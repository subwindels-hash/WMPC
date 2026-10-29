'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import type { HomeLiveStream } from '@/components/marketplace-home/types';
import { setActiveStream } from '@/store/session3Slices';
import api from '@/lib/api';
import styles from '@/components/marketplace/marketplace.module.css';
import SmartImage from '@/components/ui/SmartImage';

/** Real livestream catalog and the existing /live player; no demo sessions. */
export default function B2BLiveSection({ streams, loading, error, onRetry }: { streams: HomeLiveStream[]; loading: boolean; error?: string | null; onRetry: () => void }) {
  const router = useRouter();
  const dispatch = useDispatch();
  const [opening, setOpening] = useState<number | null>(null);
  const [openError, setOpenError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => { request.current?.abort(); }, []);
  const live = streams.filter(stream => stream.status === 'LIVE' && Number.isSafeInteger(stream.id) && stream.id > 0);
  async function watch(id: number) {
    if (request.current) return;
    const controller = new AbortController(); request.current = controller;
    setOpening(id); setOpenError('');
    try {
      const response = await api.get(`/livestreams/${id}`, { signal: controller.signal });
      const stream = response.data?.data;
      if (stream?.id !== id || stream.status !== 'LIVE') throw new Error('Session unavailable');
      if (controller.signal.aborted) return;
      dispatch(setActiveStream(stream));
      router.push('/live');
    } catch {
      if (!controller.signal.aborted) setOpenError('This live session could not be opened. It may have ended or your connection may be unavailable. Refresh live sessions before trying again.');
    } finally {
      if (!controller.signal.aborted) { request.current = null; setOpening(null); }
    }
  }
  return <section aria-label="Live shopping" className={styles.panel}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="flex items-center gap-2 text-lg font-bold"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-red-700" />Live shopping</h2><p className="mt-1 text-xs text-neutral-600">Explore live sessions from marketplace suppliers.</p></div>
      <Link href="/live" className={styles.secondary}>Explore live shopping →</Link>
    </div>
    {loading ? <div role="status" aria-label="Loading live sessions" className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map(index => <div key={index} className="aspect-video animate-pulse rounded-lg bg-neutral-100" />)}</div>
      : error ? <div role="alert" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950"><p>{error}</p><button type="button" onClick={onRetry} className="mt-3 underline">Retry live sessions</button></div>
        : !live.length ? <div className="rounded-lg bg-neutral-50 px-4 py-8 text-center"><p className="text-sm font-semibold">No suppliers are live right now.</p><p className="mt-2 text-xs text-neutral-600">Visit live shopping to browse published sessions and schedules.</p></div>
          : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{live.slice(0, 8).map(stream => <button key={stream.id} type="button" onClick={() => watch(stream.id)} disabled={opening !== null} aria-label={`Watch live: ${stream.title}`} className="overflow-hidden rounded-lg border border-neutral-200 bg-white text-left disabled:cursor-wait disabled:opacity-60">
            <div className="relative flex aspect-video items-center justify-center overflow-hidden bg-neutral-100">
              <SmartImage src={stream.thumbnail_url ?? ''} alt="" sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw" className="h-full w-full object-cover" loading="lazy" fallback={<span aria-hidden="true" className="text-3xl text-neutral-500">▷</span>} />
              <span className="absolute left-2 top-2 rounded bg-red-800 px-2 py-1 text-[10px] font-bold text-white">LIVE</span>
              {Number.isInteger(stream.viewer_count) && stream.viewer_count >= 0 && <span className="absolute bottom-2 right-2 rounded bg-neutral-900 px-2 py-1 text-[10px] text-white">{stream.viewer_count.toLocaleString()} watching</span>}
            </div>
            <div className="p-3"><h3 className="line-clamp-2 text-sm font-semibold">{stream.title}</h3>{stream.vendor?.vendor_profile?.business_name && <p className="mt-1 truncate text-xs text-neutral-600">{stream.vendor.vendor_profile.business_name}</p>}<span className="mt-3 block text-xs font-semibold text-orange-800">{opening === stream.id ? 'Opening session…' : 'Watch live →'}</span></div>
          </button>)}</div>}
    {openError && <div role="alert" className="mt-4 text-sm text-red-800"><p>{openError}</p><button type="button" className="mt-2 underline" onClick={onRetry}>Refresh live sessions</button></div>}
  </section>;
}
