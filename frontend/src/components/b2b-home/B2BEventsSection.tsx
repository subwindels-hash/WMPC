'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import type { EventItem } from '@/types/session3.types';
import SmartImage from '@/components/ui/SmartImage';

const calendarIcon = <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-7 w-7 text-orange-800"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 11h18M7 15h3m4 0h3" /></svg>;

const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

/** Public discovery only: ticket selection/purchasing stays on the existing event page. */
export default function B2BEventsSection() {
  const headingId = useId();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(false);
    api.get('/events', { params: { upcoming: true, limit: 4 }, signal: controller.signal })
      .then(response => {
        if (controller.signal.aborted) return;
        const list = response.data?.data;
        if (!Array.isArray(list)) throw new Error('Invalid event catalog');
        setEvents(list.filter((event: EventItem) => event && Number.isSafeInteger(event.id) && event.id > 0 && event.status === 'PUBLISHED' && Date.parse(event.start_time) >= Date.now()).slice(0, 4));
      })
      .catch(() => { if (!controller.signal.aborted) { setEvents([]); setError(true); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  return <section aria-labelledby={headingId} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
      <h2 id={headingId} className="text-sm font-extrabold text-slate-900">Upcoming events &amp; tickets</h2>
      <Link href="/events" className="text-xs font-bold text-orange-800 hover:underline">Explore events &amp; tickets →</Link>
    </div>
    {loading ? <div role="status" aria-label="Loading upcoming events" className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map(index => <div key={index} className="h-20 animate-pulse rounded-lg bg-slate-100" />)}</div>
      : error ? <div role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950"><p>Upcoming events are temporarily unavailable. Please try again.</p><button type="button" onClick={() => setAttempt(value => value + 1)} className="mt-2 underline">Retry upcoming events</button></div>
        : !events.length ? <p className="rounded-lg bg-slate-50 px-3 py-3 text-xs text-slate-600">No upcoming events are published right now.</p>
          : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{events.map(event => <Link key={event.id} href={`/events/${event.id}`} className="flex min-w-0 gap-3 rounded-lg border border-slate-200 p-2 hover:border-orange-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#A8B0BA] bg-[#E5E7EB]">
              {/* No cover, or a cover that fails to load: the same calendar placeholder. */}
              <SmartImage src={event.cover_image_url ?? ''} alt="" sizes="80px" className="h-full w-full object-cover" loading="lazy" fallback={calendarIcon} />
            </div>
            <div className="min-w-0"><h3 className="line-clamp-2 text-xs font-bold text-slate-900">{event.title}</h3><time dateTime={event.start_time} className="mt-1 block text-[10px] text-slate-600">{dateLabel.format(new Date(event.start_time))} UTC</time><p className="mt-1 truncate text-[10px] text-slate-600">{event.is_virtual ? 'Online event' : [event.location_name, event.city].filter(Boolean).join(' · ') || 'See event for venue details'}</p><span className="mt-1 block text-[10px] font-bold text-orange-800">View event &amp; tickets →</span></div>
          </Link>)}</div>}
  </section>;
}
