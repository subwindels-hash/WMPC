'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchStreams, setActiveStream } from '@/store/session3Slices';
import { LiveStream } from '@/types/session3.types';
import { formatDate } from '@/lib/constants';

export default function LiveStreamList() {
  const dispatch = useDispatch();
  const { streams, active } = useSelector((state: RootState) => state.live);

  useEffect(() => {
    dispatch(fetchStreams() as never);
    const interval = setInterval(() => dispatch(fetchStreams() as never), 30000);
    return () => clearInterval(interval);
  }, [dispatch]);

  const live = streams.filter((s) => s.status === 'LIVE');
  const scheduled = streams.filter((s) => s.status === 'SCHEDULED');
  const ended = streams.filter((s) => s.status === 'ENDED');

  function StreamCard({ stream }: { stream: LiveStream }) {
    return (
      <button
        onClick={() => dispatch(setActiveStream(stream))}
        className={`text-left w-full bg-white rounded-2xl border p-4 hover:shadow-md transition-shadow ${active?.id === stream.id ? 'border-primary-500 ring-2 ring-primary-200' : 'border-gray-200'}`}
      >
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${stream.status === 'LIVE' ? 'bg-rose-500 animate-pulse' : stream.status === 'SCHEDULED' ? 'bg-amber-400' : 'bg-gray-300'}`} />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-gray-900 truncate">{stream.title}</div>
            <div className="text-xs text-gray-500">{stream.vendor?.vendor_profile?.business_name || 'Vendor'}</div>
          </div>
          {stream.is_featured && <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">⭐ Featured</span>}
        </div>
        <div className="mt-2 text-xs text-gray-500">
          {stream.status === 'LIVE' && <>🔴 LIVE · {stream.viewer_count} watching</>}
          {stream.status === 'SCHEDULED' && stream.scheduled_at && <>📅 {formatDate(stream.scheduled_at)}</>}
          {stream.status === 'ENDED' && <>✅ Ended{stream.recording_url ? ' · replay available' : ''}</>}
        </div>
        {(stream.products ?? []).length > 0 && (
          <div className="mt-2 text-xs text-gray-600">🛍️ {stream.products!.length} product(s) on sale</div>
        )}
      </button>
    );
  }

  return (
    <div className="space-y-8">
      {live.length > 0 && (
        <section>
          <h2 className="text-lg font-bold text-gray-900 mb-3">🔴 Live now</h2>
          <div className="grid md:grid-cols-2 gap-3">{live.map((s) => <StreamCard key={s.id} stream={s} />)}</div>
        </section>
      )}
      {scheduled.length > 0 && (
        <section>
          <h2 className="text-lg font-bold text-gray-900 mb-3">📅 Upcoming streams</h2>
          <div className="grid md:grid-cols-2 gap-3">{scheduled.map((s) => <StreamCard key={s.id} stream={s} />)}</div>
        </section>
      )}
      {ended.length > 0 && (
        <section>
          <h2 className="text-lg font-bold text-gray-900 mb-3">Replays</h2>
          <div className="grid md:grid-cols-2 gap-3">{ended.map((s) => <StreamCard key={s.id} stream={s} />)}</div>
        </section>
      )}
      {streams.length === 0 && <div className="text-center py-16 text-gray-500">No live streams right now</div>}
    </div>
  );
}
