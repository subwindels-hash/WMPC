'use client';

import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import { formatNaira } from '@/lib/constants';
import Link from 'next/link';

export default function LiveStreamPlayer() {
  const { active: stream } = useSelector((state: RootState) => state.live);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream?.stream_url) {
      videoRef.current.load();
    }
  }, [stream?.id, stream?.stream_url]);

  if (!stream) return null;

  const isLive = stream.status === 'LIVE';

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="relative bg-black aspect-video">
        {stream.stream_url ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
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
      </div>
      <div className="p-5">
        <h1 className="text-xl font-bold text-gray-900">{stream.title}</h1>
        <p className="text-sm text-gray-500">{stream.vendor?.vendor_profile?.business_name} · {stream.viewer_count} watching</p>
        {stream.description && <p className="mt-2 text-gray-700 text-sm">{stream.description}</p>}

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
