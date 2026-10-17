'use client';

import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import LiveStreamList from '@/components/live/LiveStreamList';
import LiveStreamPlayer from '@/components/live/LiveStreamPlayer';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';

export default function LivePage() {
  const { active } = useSelector((state: RootState) => state.live);

  return (
    <PublicFeaturePage path="/live">
      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-gray-900">Live shopping</h2>
        {active && <LiveStreamPlayer />}
        <LiveStreamList />
      </div>
    </PublicFeaturePage>
  );
}
