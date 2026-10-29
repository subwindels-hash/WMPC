'use client';

import Link from 'next/link';
import { EventItem } from '@/types/session3.types';
import { formatDate } from '@/lib/constants';
import SmartImage from '@/components/ui/SmartImage';
import { IMAGE_FALLBACKS } from '@/lib/imageUrl';

export default function EventList({ events }: { events: EventItem[] }) {
  if (events.length === 0) {
    return <div className="text-center py-16 text-gray-500">No events found</div>;
  }
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
      {events.map((event) => {
        const soldOut = event.capacity != null && (event.tickets ?? []).reduce((s, t) => s + t.quantity_sold, 0) >= event.capacity;
        return (
          <Link key={event.id} href={`/events/${event.id}`} className="bg-white rounded-2xl border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow">
            <div className="relative h-40 overflow-hidden border-b border-[#9CA3AF] wmpc-metallic-silver">
              {/* Missing, invalid or failing covers show the event placeholder —
                  never the browser's broken-image icon with the title as alt text. */}
              <SmartImage
                src={event.cover_image_url ?? ''}
                fallbackSrc={IMAGE_FALLBACKS.eventCover}
                alt={event.title}
                sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 380px"
                className="h-full w-full object-cover"
              />
              {event.is_featured && <span className="absolute top-2 left-2 bg-amber-400 text-amber-900 text-xs font-semibold px-2 py-0.5 rounded-full">⭐ Featured</span>}
              {event.is_virtual && <span className="absolute top-2 right-2 bg-white/90 text-gray-800 text-xs font-medium px-2 py-0.5 rounded-full">💻 Virtual</span>}
            </div>
            <div className="p-4">
              <h3 className="font-semibold text-gray-900 line-clamp-1">{event.title}</h3>
              <div className="mt-1 text-sm text-gray-500">📅 {formatDate(event.start_time)}</div>
              <div className="text-sm text-gray-500">📍 {event.location_name || 'Online event'}</div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs text-gray-400">{event.vendor?.vendor_profile?.business_name || 'WMPC'}</span>
                {soldOut ? (
                  <span className="text-xs font-semibold text-rose-600">Sold out</span>
                ) : (
                  <span className="text-xs font-semibold text-primary-700">
                    from {(event.tickets ?? []).length ? `₦${Math.min(...event.tickets!.map((t) => Number(t.price))).toLocaleString()}` : '—'}
                  </span>
                )}
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
