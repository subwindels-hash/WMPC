'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchEvents, fetchMyTickets } from '@/store/session3Slices';
import EventList from '@/components/events/EventList';
import { formatDate } from '@/lib/constants';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

export default function EventsPage() {
  const dispatch = useDispatch();
  const { events, myTickets } = useSelector((state: RootState) => state.events);
  const isAuthenticated = useIsAuthenticated();

  useEffect(() => {
    dispatch(fetchEvents({ upcoming: true }) as never);
    // Tickets are private account data — never requested for guests.
    if (isAuthenticated) dispatch(fetchMyTickets() as never);
  }, [dispatch, isAuthenticated]);

  return (
    <PublicFeaturePage path="/events">
        <div className="space-y-8">
          <h2 className="text-2xl font-bold text-gray-900">Upcoming events</h2>
          <EventList events={events} />

          {isAuthenticated && myTickets.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-3">🎟️ My tickets</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {myTickets.map((ticket) => (
                  <div key={ticket.id} className="bg-white rounded-xl border border-gray-200 p-4">
                    <div className="font-medium text-sm">{ticket.event?.title || `Event #${ticket.event_id}`}</div>
                    <div className="text-xs text-gray-500">{ticket.ticket?.name} · {ticket.ticket_code}</div>
                    <div className="text-xs text-gray-400 mt-1">{ticket.event?.start_time ? formatDate(ticket.event.start_time) : ''}</div>
                    {ticket.qr_code && (
                      // Ticket QR must keep exact rendered dimensions for
                      // scanner reliability — raw img, not the optimizer.
                      // eslint-disable-next-line @next/next/no-img-element -- fixed-size scanner QR
                      <img src={ticket.qr_code} alt="Ticket QR" className="mt-2 w-24 h-24" />
                    )}
                    <span className={`mt-2 inline-block px-2 py-0.5 rounded-full text-xs ${
                      ticket.status === 'CHECKED_IN' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                    }`}>{ticket.status}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
    </PublicFeaturePage>
  );
}
