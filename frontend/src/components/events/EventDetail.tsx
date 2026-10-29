'use client';

import { useState } from 'react';
import { EventItem, TicketPurchase } from '@/types/session3.types';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';
import SmartImage from '@/components/ui/SmartImage';
import { IMAGE_FALLBACKS } from '@/lib/imageUrl';

export default function EventDetail({ event, initialTickets }: { event: EventItem; initialTickets: TicketPurchase[] }) {
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [buying, setBuying] = useState(false);
  const [tickets, setTickets] = useState<TicketPurchase[]>(initialTickets);

  async function purchase(ticketId: number) {
    const quantity = quantities[ticketId] ?? 1;
    setBuying(true);
    try {
      const res = await api.post(`/events/${event.id}/purchase`, { ticketId, quantity });
      toast.success('Tickets purchased 🎟️');
      setTickets([...res.data.data.purchases, ...tickets]);
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Purchase failed');
    } finally {
      setBuying(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        <div className="relative h-56 overflow-hidden border-b border-[#9CA3AF] wmpc-metallic-silver">
          {/* The page's main image: loaded eagerly at the column width, and a
              missing/invalid/failing cover falls back to the event placeholder. */}
          <SmartImage
            src={event.cover_image_url ?? ''}
            fallbackSrc={IMAGE_FALLBACKS.eventCover}
            alt={event.title}
            priority
            sizes="(max-width: 895px) 100vw, 832px"
            // A ~3.7:1 banner crops most of a photo; event subjects (stage,
            // speaker, runway) sit in the upper third, so bias the crop upward.
            className="h-full w-full object-cover object-[50%_30%]"
          />
        </div>
        <div className="p-6">
          <h1 className="text-2xl font-bold text-gray-900">{event.title}</h1>
          <div className="mt-2 space-y-1 text-sm text-gray-600">
            <div>📅 {formatDate(event.start_time)} → {formatDate(event.end_time)}</div>
            <div>📍 {event.location_name || 'Online event'}{event.city ? ` · ${event.city}` : ''}</div>
            {event.venue_address && <div>🏢 {event.venue_address}</div>}
          </div>
          {event.description && <p className="mt-4 text-gray-700">{event.description}</p>}
        </div>
      </div>

      {/* Tickets */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Tickets</h2>
        <div className="space-y-3">
          {(event.tickets ?? []).map((ticket) => {
            const remaining = ticket.quantity_total - ticket.quantity_sold;
            const qty = quantities[ticket.id] ?? 1;
            return (
              <div key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 border rounded-xl p-4">
                <div>
                  <div className="font-medium text-gray-900">{ticket.name}</div>
                  <div className="text-sm text-gray-500">{ticket.description}</div>
                  <div className="text-sm text-gray-500">{remaining} remaining</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="font-semibold">{formatNaira(Number(ticket.price))}</div>
                  <select
                    value={qty}
                    onChange={(e) => setQuantities({ ...quantities, [ticket.id]: Number(e.target.value) })}
                    className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                    disabled={remaining === 0}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].slice(0, Math.max(1, Math.min(10, remaining))).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  <Button size="sm" disabled={buying || remaining === 0} onClick={() => purchase(ticket.id)}>
                    {remaining === 0 ? 'Sold out' : 'Buy'}
                  </Button>
                </div>
              </div>
            );
          })}
          {(event.tickets ?? []).length === 0 && <p className="text-sm text-gray-500">Tickets are not on sale yet.</p>}
        </div>
      </div>

      {/* My tickets + QR codes */}
      {tickets.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">My tickets</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {tickets.map((ticket) => (
              <div key={ticket.id} className="border rounded-xl p-3 text-center">
                <div className="font-medium text-sm">{ticket.event?.title || event.title}</div>
                <div className="text-xs text-gray-500">{ticket.ticket?.name || 'Ticket'} · {ticket.ticket_code}</div>
                {ticket.qr_code && (
                  // Fixed-size scanner QR — raw img keeps exact dimensions.
                  // eslint-disable-next-line @next/next/no-img-element -- fixed-size scanner QR
                  <img src={ticket.qr_code} alt="Ticket QR code" className="mx-auto mt-2 w-28 h-28" />
                )}
                <span className={`mt-2 inline-block px-2 py-0.5 rounded-full text-xs ${
                  ticket.status === 'CHECKED_IN' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                }`}>
                  {ticket.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
