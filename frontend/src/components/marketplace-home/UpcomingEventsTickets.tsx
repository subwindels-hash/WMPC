'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { formatDate } from '@/lib/constants';

type UpcomingEvent = {
  id: number;
  title: string;
  start_time: string;
  location_name?: string | null;
  city?: string | null;
  is_virtual?: boolean;
  cover_image_url?: string | null;
};

export default function UpcomingEventsTickets() {
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/events', { params: { upcoming: true } })
      .then((res) => {
        if (active) setEvents(Array.isArray(res.data?.data) ? res.data.data.slice(0, 4) : []);
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section aria-labelledby="upcoming-events-heading" className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary-700">Events &amp; tickets</p>
          <h2 id="upcoming-events-heading" className="text-xl font-black text-slate-900">Upcoming events</h2>
        </div>
        <Link href="/events" className="text-xs font-bold text-primary-700 hover:underline">View all events</Link>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          No upcoming events right now. Check back soon.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {events.map((event) => (
            <article key={event.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {event.start_time ? formatDate(event.start_time) : 'Date TBA'}
                </p>
                <h3 className="mt-1 line-clamp-2 text-sm font-bold text-slate-900">{event.title}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {event.is_virtual ? 'Online' : [event.location_name, event.city].filter(Boolean).join(', ') || 'Location TBA'}
                </p>
              </div>
              <Link
                href={`/events/${event.id}`}
                className="mt-3 inline-flex w-fit rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-bold text-white"
              >
                Get tickets
              </Link>
            </article>
          ))}
        </div>
      )}

    </section>
  );
}
