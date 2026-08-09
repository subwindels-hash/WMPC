'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchEventDetail, fetchMyTickets } from '@/store/session3Slices';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import EventDetail from '@/components/events/EventDetail';

export default function EventDetailPage() {
  const params = useParams();
  const eventId = Number(params.id);
  const dispatch = useDispatch();
  const { detail, myTickets } = useSelector((state: RootState) => state.events);

  // Deep Batch 2 (Session 5) — hydrate the buyer's previously purchased
  // tickets (with QR codes) on load; they were invisible after any reload.
  useEffect(() => {
    dispatch(fetchEventDetail(eventId) as never);
    dispatch(fetchMyTickets() as never);
  }, [dispatch, eventId]);

  if (!detail) return <ProtectedRoute><DashboardLayout><div className="text-center py-16 text-gray-500">Loading event…</div></DashboardLayout></ProtectedRoute>;

  const eventTickets = (myTickets ?? []).filter((t) => t.event_id === Number(eventId));

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <EventDetail event={detail} initialTickets={eventTickets} />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
