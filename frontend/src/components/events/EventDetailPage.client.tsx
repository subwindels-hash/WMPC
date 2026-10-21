'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchEventDetail, fetchMyTickets } from '@/store/session3Slices';
import EventDetail from '@/components/events/EventDetail';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

export default function EventDetailPageClient() {
  const params = useParams();
  const eventId = Number(params.id);
  const dispatch = useDispatch();
  const { detail, myTickets } = useSelector((state: RootState) => state.events);
  const isAuthenticated = useIsAuthenticated();

  // Deep Batch 2 (Session 5) — hydrate the buyer's previously purchased
  // tickets (with QR codes) on load; they were invisible after any reload.
  useEffect(() => {
    dispatch(fetchEventDetail(eventId) as never);
    if (isAuthenticated) dispatch(fetchMyTickets() as never);
  }, [dispatch, eventId, isAuthenticated]);

  if (!detail) return <div className="mx-auto max-w-4xl px-4 py-16 text-center text-slate-500 sm:px-6 lg:px-8">Loading event…</div>;

  const eventTickets = (myTickets ?? []).filter((t) => t.event_id === Number(eventId));

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <EventDetail event={detail} initialTickets={eventTickets} />
    </main>
  );
}
