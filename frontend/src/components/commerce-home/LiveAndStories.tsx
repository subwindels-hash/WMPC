'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeLiveStream } from '@/components/marketplace-home/types';
import { LiveStreamCard } from '@/components/enterprise-home/DiscoverySections';
import { formatNaira } from '@/lib/constants';
import type { CommerceStory } from './types';
import SmartImage from '@/components/ui/SmartImage';

const TABS = ['Live Now', 'Starting Soon', 'Popular', 'Following'] as const;
type Tab = (typeof TABS)[number];

export function LiveTabsSection({ streams, loading }: { streams: HomeLiveStream[]; loading: boolean }) {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [tab, setTab] = useState<Tab>('Live Now');

  const lists = useMemo(() => {
    const live = streams.filter(stream => stream.status === 'LIVE');
    const soon = streams.filter(stream => stream.status === 'SCHEDULED');
    const popular = [...streams].sort((a, b) => Number(b.viewer_count) - Number(a.viewer_count));
    return { live, soon, popular };
  }, [streams]);

  const current = tab === 'Live Now' ? lists.live : tab === 'Starting Soon' ? lists.soon : tab === 'Popular' ? lists.popular : [];

  return (
    <section aria-label="Live shopping" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-rose-50"><span className="absolute h-full w-full animate-ping rounded-full bg-rose-300 opacity-40" /><span className="relative text-rose-600"><MarketplaceIcon name="play" className="h-4 w-4" /></span></span>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><span className="text-rose-600">🔴</span>Live Shopping</h2>
            <p className="text-[10px] text-slate-500">Watch sellers, ask questions and buy while you watch.</p>
          </div>
        </div>
        <Link href="/live" className="shrink-0 rounded-full border border-rose-200 px-3 py-1.5 text-[10px] font-bold text-rose-600 transition hover:bg-rose-50">See All Streams</Link>
      </div>
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Live shopping tabs">
        {TABS.map(item => (
          <button key={item} role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[10px] font-bold transition ${tab === item ? 'bg-primary-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-[#E5E7EB] hover:text-primary-800'}`}>
            {item}{item === 'Live Now' && lists.live.length > 0 && <span className="ml-1 rounded-full bg-rose-600 px-1.5 text-[8px] text-white">{lists.live.length}</span>}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="min-w-[260px]"><div className="aspect-video animate-pulse rounded-2xl bg-slate-100" /><div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-slate-100" /></div>)}</div>
      ) : current.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{current.slice(0, 8).map(stream => <LiveStreamCard key={stream.id} stream={stream} />)}</div>
      ) : (
        <div className="flex min-h-32 flex-col items-center justify-center rounded-xl bg-slate-50 px-4 text-center">
          <span className="text-2xl">{tab === 'Following' ? '⭐' : '📡'}</span>
          <p className="mt-2 text-xs font-bold text-slate-800">
            {tab === 'Following' ? (isAuthenticated ? 'Follow sellers to see their streams here.' : 'Sign in to see streams from sellers you follow.') : tab === 'Starting Soon' ? 'No scheduled streams right now.' : 'No one is live right now.'}
          </p>
          <Link href={tab === 'Following' ? (isAuthenticated ? '/store' : '/login') : '/live'} className="mt-1.5 text-[10px] font-bold text-primary-700">{tab === 'Following' ? (isAuthenticated ? 'Find sellers to follow' : 'Sign in') : 'See upcoming streams'}</Link>
        </div>
      )}
    </section>
  );
}

function StoryViewer({ stories, startIndex, onClose }: { stories: CommerceStory[]; startIndex: number; onClose: () => void }) {
  const [index, setIndex] = useState(startIndex);
  const [progress, setProgress] = useState(0);
  const pausedRef = useRef(false);
  const story = stories[index];

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [onClose]);

  useEffect(() => {
    setProgress(0);
    const started = Date.now();
    const timer = setInterval(() => {
      if (pausedRef.current) return;
      const elapsed = Date.now() - started;
      setProgress(Math.min(100, (elapsed / 6000) * 100));
      if (elapsed >= 6000) {
        clearInterval(timer);
        setIndex(value => (value + 1 >= stories.length ? 0 : value + 1));
      }
    }, 60);
    return () => clearInterval(timer);
  }, [index, stories.length]);

  function step(direction: 1 | -1) {
    setIndex(value => (value + direction + stories.length) % stories.length);
  }

  return (
    <div className="fixed inset-0 z-[96] flex items-center justify-center bg-slate-950/95" role="dialog" aria-modal="true" aria-label={`Story from ${story.vendorName}`}>
      <div className="relative h-[92vh] w-full max-w-md overflow-hidden rounded-2xl bg-slate-900 shadow-2xl">
        <SmartImage src={story.image} alt="" className="absolute inset-0 h-full w-full object-cover" bare />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70" />
        <div className="absolute inset-x-0 top-0 z-10 flex gap-1 p-2">
          {stories.map((item, i) => <span key={item.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"><span className={`block h-full bg-white transition-all ${i === index ? 'duration-75' : ''}`} style={{ width: i < index ? '100%' : i === index ? `${progress}%` : '0%' }} /></span>)}
        </div>
        <div className="absolute left-3 top-5 z-10 flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary-600 to-primary-500 text-xs font-black text-white ring-2 ring-white">{story.avatar ? <SmartImage src={story.avatar} alt="" className="h-full w-full object-cover" /> : story.initials}</span>
          <span>
            <strong className="block text-xs font-bold text-white">{story.vendorName}</strong>
            {story.live && <span className="flex items-center gap-1 text-[9px] font-bold text-rose-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />LIVE NOW</span>}
          </span>
        </div>
        <div className="absolute bottom-0 inset-x-0 z-10 p-4">
          <p className="text-sm font-semibold leading-5 text-white drop-shadow">{story.caption}</p>
          {story.product && (
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-white/95 p-3 backdrop-blur">
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-xs text-slate-900">{story.product.name}</strong>
                <span className="text-sm font-extrabold text-primary-700">{formatNaira(Number(story.product.price))}</span>
              </span>
              <Link href={story.product.id ? `/products/${story.product.id}` : '/products'} onClick={onClose} className="shrink-0 rounded-lg bg-primary-700 px-4 py-2 text-[10px] font-extrabold text-white">Shop Now</Link>
            </div>
          )}
          <button onClick={() => pausedRef.current = !pausedRef.current} aria-label="Pause story" className="mt-2 rounded-full bg-black/40 px-3 py-1.5 text-[9px] font-bold text-white backdrop-blur">Pause / Resume</button>
        </div>
        <button onClick={() => step(-1)} aria-label="Previous story" className="absolute left-0 top-0 z-10 h-full w-1/4" />
        <button onClick={() => step(1)} aria-label="Next story" className="absolute right-0 top-0 z-10 h-full w-1/4" />
        <button onClick={onClose} aria-label="Close story" className="absolute right-3 top-5 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70"><MarketplaceIcon name="close" className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function VendorStories({ stories, loading }: { stories: CommerceStory[]; loading: boolean }) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  return (
    <section aria-label="Vendor stories" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Vendor Stories</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">New products, deals and behind-the-scenes from sellers.</p>
        </div>
        <Link href="/store" className="text-[10px] font-bold text-primary-700">Discover Vendors</Link>
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="text-center"><div className="h-16 w-16 animate-pulse rounded-full bg-slate-100 ring-4 ring-slate-50" /><div className="mx-auto mt-2 h-2 w-14 animate-pulse rounded bg-slate-100" /></div>)}</div>
      ) : stories.length ? (
        <div className="flex snap-x gap-4 overflow-x-auto pb-1">
          {stories.map((story, index) => (
            <button key={story.id} onClick={() => setViewerIndex(index)} className="group shrink-0 snap-start text-center" aria-label={`Open story from ${story.vendorName}`}>
              <span className={`block rounded-full p-0.5 transition group-hover:scale-105 ${story.live ? 'bg-gradient-to-tr from-rose-500 via-primary-500 to-primary-600' : 'bg-gradient-to-tr from-primary-400 to-primary-500'}`}>
                <span className="block h-16 w-16 overflow-hidden rounded-full ring-[3px] ring-white">
                  <SmartImage src={story.image} alt="" className="h-full w-full object-cover" loading="lazy" />
                </span>
              </span>
              <span className="mt-1.5 block max-w-20 truncate text-[9px] font-semibold text-slate-700">{story.vendorName}</span>
              {story.live && <span className="text-[8px] font-black text-rose-600">● LIVE</span>}
            </button>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-10 text-center text-xs text-slate-500">Stories will appear when vendors share updates.</div>}
      {viewerIndex !== null && <StoryViewer stories={stories} startIndex={viewerIndex} onClose={() => setViewerIndex(null)} />}
    </section>
  );
}
