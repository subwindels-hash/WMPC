'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import {
  cancelUnpaidBooking,
  createServiceRequest,
  downloadTicket,
  errorMessage,
  getBooking,
  listBookings,
  payBooking,
  type FlightBooking,
} from '@/lib/flights';

function money(amount: string | number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(amount));
  } catch {
    return `${currency} ${Number(amount).toFixed(2)}`;
  }
}

const STATUS_COLOURS: Record<string, string> = {
  CONFIRMED: 'bg-emerald-100 text-emerald-800',
  TICKET_PENDING: 'bg-amber-100 text-amber-900',
  AWAITING_PAYMENT: 'bg-gray-100 text-gray-700',
  PAYMENT_PENDING: 'bg-gray-100 text-gray-700',
  PAID: 'bg-sky-100 text-sky-800',
  SUPPLIER_PROCESSING: 'bg-sky-100 text-sky-800',
  SUPPLIER_FAILED: 'bg-red-100 text-red-800',
  REFUND_PENDING: 'bg-amber-100 text-amber-900',
  REFUNDED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-gray-100 text-gray-600',
  EXPIRED: 'bg-gray-100 text-gray-600',
  PAYMENT_FAILED: 'bg-red-100 text-red-800',
};

function Bookings() {
  const [bookings, setBookings] = useState<FlightBooking[]>([]);
  const [selected, setSelected] = useState<FlightBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reason, setReason] = useState('');
  const [requestType, setRequestType] = useState<'CANCEL' | 'REFUND' | 'RESCHEDULE'>('REFUND');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setBookings(await listBookings());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const open = async (bookingRef: string) => {
    setError('');
    setNotice('');
    try {
      setSelected(await getBooking(bookingRef));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const refreshSelected = async (bookingRef: string) => {
    const fresh = await getBooking(bookingRef);
    setSelected(fresh);
    setBookings((current) => current.map((booking) => (booking.booking_ref === fresh.booking_ref ? fresh : booking)));
  };

  const abandon = async (booking: FlightBooking) => {
    try {
      await cancelUnpaidBooking(booking.booking_ref);
      setNotice('Unpaid booking cancelled.');
      await refreshSelected(booking.booking_ref);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const payWithWallet = async (booking: FlightBooking) => {
    try {
      const result = await payBooking(booking.booking_ref, 'WALLET');
      setNotice(result.booking.status === 'CONFIRMED' ? 'Paid and ticketed.' : `Payment accepted — booking is ${result.booking.status.replace(/_/g, ' ').toLowerCase()}.`);
      await refreshSelected(booking.booking_ref);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const submitRequest = async () => {
    if (!selected) return;
    try {
      await createServiceRequest(selected.booking_ref, { type: requestType, reason });
      setNotice(`${requestType.toLowerCase()} request submitted. Our team reviews requests and the airline decides the refundable amount.`);
      setReason('');
      await refreshSelected(selected.booking_ref);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">My flight bookings</h1>
            <p className="text-sm text-gray-600">Tickets, itineraries, refunds and reschedule requests.</p>
          </div>
          <Link href="/flights" className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white">Book another flight</Link>
        </div>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
        {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

        <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
          <section className="space-y-2">
            {loading && <p className="text-sm text-gray-500">Loading bookings…</p>}
            {!loading && bookings.length === 0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-600">
                No flight bookings yet. <Link href="/flights" className="font-semibold text-teal-700">Search fares</Link>.
              </div>
            )}
            {bookings.map((booking) => (
              <button key={booking.booking_ref} onClick={() => void open(booking.booking_ref)}
                className={`w-full rounded-xl border p-3 text-left ${selected?.booking_ref === booking.booking_ref ? 'border-teal-500 bg-teal-50' : 'border-gray-200 bg-white'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-gray-900">{booking.booking_ref}</span>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${STATUS_COLOURS[booking.status] ?? 'bg-gray-100 text-gray-700'}`}>
                    {booking.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-600">
                  {booking.itinerary?.[0]?.origin} → {booking.itinerary?.[0]?.destination}
                  {booking.itinerary?.[0]?.departDate ? ` · ${booking.itinerary[0].departDate}` : ''}
                </p>
                <p className="mt-1 text-xs font-semibold text-gray-800">
                  {money(booking.charge_amount, booking.charge_currency)} · {booking.cabin.replace(/_/g, ' ')}
                </p>
              </button>
            ))}
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-5">
            {!selected && <p className="text-sm text-gray-500">Select a booking to see the itinerary and e-ticket.</p>}
            {selected && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-bold text-gray-900">{selected.booking_ref}</p>
                    <p className="text-xs text-gray-500">
                      {selected.pnr ? `PNR ${selected.pnr} · ` : ''}{selected.trip_type.replace(/_/g, ' ')} · {selected.category}
                    </p>
                  </div>
                  <span className={`rounded px-2 py-1 text-xs font-bold ${STATUS_COLOURS[selected.status] ?? 'bg-gray-100 text-gray-700'}`}>
                    {selected.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="space-y-2 text-sm">
                  {(selected.itinerary ?? []).map((slice, index) => (
                    <div key={`${slice.origin}-${index}`} className="rounded-xl bg-gray-50 p-3">
                      <p className="font-semibold text-gray-900">{slice.origin} → {slice.destination} · {slice.departDate}</p>
                      {slice.segments.map((segment) => (
                        <p key={`${segment.flightNumber}-${segment.departAt}`} className="mt-1 text-xs text-gray-600">
                          {segment.airlineName} {segment.flightNumber} · {segment.departAt.slice(11, 16)}–{segment.arriveAt.slice(11, 16)}
                          {segment.aircraft ? ` · ${segment.aircraft}` : ''}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>

                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-gray-100 p-2">
                    <p className="font-bold text-gray-900">Tickets</p>
                    {selected.tickets.length === 0 && <p className="text-gray-500">Not issued yet</p>}
                    {selected.tickets.map((ticket) => (
                      <p key={ticket.ticket_number} className="text-gray-600">{ticket.passenger_name}: <span className="font-mono">{ticket.ticket_number}</span></p>
                    ))}
                  </div>
                  <div className="rounded-lg border border-gray-100 p-2">
                    <p className="font-bold text-gray-900">Payment</p>
                    <p className="text-gray-600">{selected.payment_status} · {money(selected.charge_amount, selected.charge_currency)}</p>
                    <p className="text-gray-500">{selected.payment_method ?? '—'}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(selected.status === 'CONFIRMED' || selected.status === 'TICKET_PENDING' || selected.tickets.length > 0) && (
                    <button onClick={() => void downloadTicket(selected.booking_ref)}
                      className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white">
                      Download e-ticket (PDF)
                    </button>
                  )}
                  {(selected.status === 'AWAITING_PAYMENT' || selected.status === 'PAYMENT_FAILED') && (
                    <>
                      <button onClick={() => void payWithWallet(selected)}
                        className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white">
                        Pay now with wallet
                      </button>
                      <button onClick={() => void abandon(selected)}
                        className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-bold text-gray-700">
                        Cancel unpaid booking
                      </button>
                    </>
                  )}
                </div>

                {['CONFIRMED', 'TICKET_PENDING', 'SUPPLIER_PENDING'].includes(selected.status) && (
                  <div className="rounded-xl border border-gray-200 p-3">
                    <p className="text-xs font-bold text-gray-900">Cancellation, refund or reschedule</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <select value={requestType} onChange={(event) => setRequestType(event.target.value as typeof requestType)}
                        className="rounded-lg border border-gray-300 px-2 py-1.5 text-xs">
                        <option value="REFUND">Refund</option>
                        <option value="CANCEL">Cancel</option>
                        <option value="RESCHEDULE">Reschedule</option>
                      </select>
                      <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason (optional)"
                        className="min-w-[200px] flex-1 rounded-lg border border-gray-300 px-2 py-1.5 text-xs" />
                      <button onClick={() => void submitRequest()}
                        className="rounded-lg border border-teal-700 px-3 py-1.5 text-xs font-bold text-teal-800">
                        Submit request
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] text-gray-500">
                      Airline fare rules decide the refundable amount. A request is not a refund: money moves only after
                      an administrator approves it and the supplier confirms the cancellation.
                    </p>
                    {selected.refund_requests.length > 0 && (
                      <div className="mt-2 space-y-1 text-[11px] text-gray-600">
                        {selected.refund_requests.map((request) => (
                          <p key={request.id}>
                            #{request.id} {request.type} · {request.status}
                            {request.approved_amount ? ` · approved ${money(request.approved_amount, selected.charge_currency)}` : ''}
                            {request.admin_note ? ` · ${request.admin_note}` : ''}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default function FlightBookingsPage() {
  return (
    <ProtectedRoute>
      <Bookings />
    </ProtectedRoute>
  );
}
