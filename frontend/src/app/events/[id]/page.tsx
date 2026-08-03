'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchEventDetail } from '@/store/session3Slices';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import EventDetail from '@/components/events/EventDetail';

export default function EventDetailPage() {
  const params = useParams();
  const eventId = Number(params.id);
  const dispatch = useDispatch();
  const { detail } = useSelector((state: RootState) => state.events);

  useEffect(() => {
    dispatch(fetchEventDetail(eventId) as never);
  }, [dispatch, eventId]);

  if (!detail) return <ProtectedRoute><DashboardLayout><div className="text-center py-16 text-gray-500">Loading event…</div></DashboardLayout></ProtectedRoute>;

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <EventDetail event={detail} initialTickets={[]} />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
