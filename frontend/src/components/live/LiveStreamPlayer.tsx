'use client';

import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { formatNaira } from '@/lib/constants';
import { setActiveStream } from '@/store/session3Slices';
import StreamChatPanel from '@/components/live/StreamChatPanel';
import ApplauseButton from '@/components/applause/ApplauseButton';
import api from '@/lib/api';
import Link from 'next/link';

export default function LiveStreamPlayer() {
  const dispatch = useDispatch();
  const { active: stream } = useSelector((state: RootState) => state.live);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream?.stream_url) {
      videoRef.current.load();
    }
  }, [stream?.id, stream?.stream_url]);

  // Deep Batch 2 (Session 5) — dynamic viewer count: count THIS join once
  // (per browser session), then refresh the stream (count/status) every 30s.
  useEffect(() => {
    if (!stream?.id) return;
    try {
      const flag = `wmpc:streamViewed:${stream.id}`;
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1');
        api.post(`/livestreams/${stream.id}/view`).catch(() => undefined);
      }
    } catch {
      api.post(`/livestreams/${stream.id}/view`).catch(() => undefined);
    }
  }, [stream?.id]);

  useEffect(() => {
    if (!stream?.id || stream.status !== 'LIVE') return;
    const poll = setInterval(() => {
      api
        .get(`/livestreams/${stream.id}`)
        .then((res) => {
          const fresh = res.data?.data;
          if (fresh) dispatch(setActiveStream(fresh));
        })
        .catch(() => undefined);
    }, 30_000);
    return () => clearInterval(poll);
  }, [dispatch, stream?.id, stream?.status]);

  if (!stream) return null;

  const isLive = stream.status === 'LIVE';

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="relative bg-black aspect-video">
        {stream.stream_url ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption -- live streams carry no caption file. This is a genuine WCAG 1.2.4 (Captions, Live) level-AA gap, not a false positive: closing it needs a real-time captioning service on the ingest side. Recorded as a known gap in docs/ops/accessibility-runbook.md rather than silently suppressed.
          <video ref={videoRef} src={stream.stream_url} controls autoPlay={isLive} className="w-full h-full object-contain" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white">
            {isLive ? 'Stream starting…' : 'Stream not started yet'}
          </div>
        )}
        {isLive && (
          <span className="absolute top-3 left-3 bg-rose-600 text-white text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 bg-white rounded-full animate-pulse" /> LIVE
          </span>
        )}
        {/* Marketplace Applause — only while the stream is actually live. The
            control sits inside the player's own stacking context, inset above
            the transport controls, so it cannot cover product details, prices,
            checkout or page navigation. */}
        <ApplauseButton targetType="LIVE_STREAM" targetId={stream.id} hidden={!isLive} />
      </div>
      <div className="p-5">
        <h1 className="text-xl font-bold text-gray-900">{stream.title}</h1>
        <p className="text-sm text-gray-500">{stream.vendor?.vendor_profile?.business_name} · {stream.viewer_count} watching</p>
        {stream.description && <p className="mt-2 text-gray-700 text-sm">{stream.description}</p>}

        {/* Live chat (Step 43) — public room linked to this stream */}
        {isLive && <StreamChatPanel streamId={stream.id} />}

        {/* Buy during live stream */}
        {(stream.products ?? []).length > 0 && (
          <div className="mt-4">
            <h3 className="font-semibold text-gray-900 mb-2">🛍️ Shop this stream</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(stream.products ?? []).map((entry) => {
                const product = entry.product;
                if (!product) return null;
                const image = product.images?.images?.[0];
                return (
                  <Link key={entry.id} href={`/products/${product.id}`} className="border rounded-xl p-3 hover:shadow-md transition-shadow bg-gray-50">
                    <div className="h-20 bg-gray-200 rounded-lg mb-2 overflow-hidden">
                      {image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt={product.name} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="text-xs font-medium line-clamp-2">{product.name}</div>
                    <div className="text-sm font-bold text-primary-700 mt-1">{formatNaira(Number(product.price))}</div>
                    <div className="text-[10px] text-primary-600">Buy now →</div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
