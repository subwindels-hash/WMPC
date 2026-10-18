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

const PROMO_CARDS = [
  {
    tag: 'LIVE',
    title: 'Go Live. Grow Faster.',
    body: 'Vendors, start your live show and reach more customers.',
    cta: 'Go Live Now',
    href: 'https://sbx-cc5misuwumo2tgv5.arena.site/live',
  },
  {
    tag: 'DIGITAL',
    title: 'Sell Digital Products',
    body: 'Courses, Ebooks, Audios & more. Earn while you sleep.',
    cta: 'Start Selling',
    href: 'https://sbx-cc5misuwumo2tgv5.arena.site/sell',
  },
  {
    tag: 'RECURRING',
    title: 'Earn with Subscriptions',
    body: 'Offer plans your customers will love and pay for.',
    cta: 'Learn More',
    href: 'https://sbx-cc5misuwumo2tgv5.arena.site/subscriptions',
  },
] as const;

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

      <div className="grid gap-3 md:grid-cols-3">
        {PROMO_CARDS.map((card) => (
          <div key={card.tag} className="flex flex-col rounded-xl bg-gradient-to-br from-primary-700 to-primary-950 p-5 text-white">
            <span className="text-[9px] font-bold uppercase tracking-widest text-primary-200">{card.tag}</span>
            <h3 className="mt-2 text-lg font-black leading-tight">{card.title}</h3>
            <p className="mt-2 text-xs leading-5 text-primary-100">{card.body}</p>
            <a
              href={card.href}
              className="mt-4 inline-flex w-fit rounded-lg bg-white px-4 py-2 text-[11px] font-bold text-primary-800"
            >
              {card.cta}
            </a>
          </div>
        ))}
      </div>
    </section>
  );
}
