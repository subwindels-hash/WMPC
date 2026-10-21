'use client';

import { Suspense, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { RootState } from '@/store';
import { setActiveStream } from '@/store/session3Slices';
import LiveStreamList from '@/components/live/LiveStreamList';
import LiveStreamPlayer from '@/components/live/LiveStreamPlayer';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';

function LiveQuerySync() {
  const searchParams = useSearchParams();
  const dispatch = useDispatch();
  const { streams, active } = useSelector((state: RootState) => state.live);
  const requestedId = Number(searchParams.get('stream') || 0);

  useEffect(() => {
    if (requestedId > 0) {
      if (active?.id === requestedId) return;
      const matching = streams.find((s) => s.id === requestedId);
      if (matching) {
        dispatch(setActiveStream(matching));
        return;
      }
      api
        .get(`/livestreams/${requestedId}`)
        .then((res) => {
          if (res.data?.data) dispatch(setActiveStream(res.data.data));
        })
        .catch(() => undefined);
      return;
    }

    if (!active && streams.length > 0) {
      const firstLive = streams.find((s) => s.status === 'LIVE');
      if (firstLive) dispatch(setActiveStream(firstLive));
    }
  }, [active, dispatch, requestedId, streams]);

  return null;
}

export default function LivePage() {
  const { active } = useSelector((state: RootState) => state.live);
  const user = useSelector((state: RootState) => state.auth.user);
  const studioHref =
    user && (user.roleName === 'VENDOR' || user.roleName === 'SUPER_ADMIN')
      ? '/vendor/live'
      : '/login?redirect=/vendor/live';

  return (
    <PublicFeaturePage
      path="/live"
      actions={
        <Link
          href={studioHref}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-rose-700"
        >
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
          Start a Live Video Session
        </Link>
      }
    >
      <Suspense fallback={null}>
        <LiveQuerySync />
      </Suspense>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold text-gray-900">Live shopping</h2>
          <Link
            href={studioHref}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            🎥 Open Vendor Live Studio →
          </Link>
        </div>
        {active && <LiveStreamPlayer />}
        <LiveStreamList />
      </div>
    </PublicFeaturePage>
  );
}
