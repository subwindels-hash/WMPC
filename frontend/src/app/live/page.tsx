'use client';

import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import LiveStreamList from '@/components/live/LiveStreamList';
import LiveStreamPlayer from '@/components/live/LiveStreamPlayer';

export default function LivePage() {
  const { active } = useSelector((state: RootState) => state.live);

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Live shopping</h1>
          {active && <LiveStreamPlayer />}
          <LiveStreamList />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
