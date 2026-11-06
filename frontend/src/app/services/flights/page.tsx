'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ServiceAccessGate from '@/components/layout/ServiceAccessGate';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// ============================================================
// WMPC Flight Booking — search the multi-airline inventory,
// select a fare and pay from the WMPC wallet. Deterministic
// inventory is WMPC-authoritative; the client price is never
// trusted (the backend recomputes every offer).
// ============================================================

interface Offer {
  offerRef: string;
  airlineCode: string;
  airlineName: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departAt: string;
  arriveAt: string;
  cabin: string;
  pricePerPassenger: number;
  currency: string;
  seatsAvailable: number;
}
interface Booking {
  id: number;
  flight_number: string;
  origin: string;
  destination: string;
  depart_at: string;
  arrive_at: string;
  cabin: string;
  price: number;
  status: string;
  pnr: string | null;
  ticket_number: string | null;
  passengers: Array<{ name: string; type: string }>;
  created_at: string;
}
interface Airline { id: number; code: string; name: string; country_code: string; }

const AIRPORTS = ['LOS', 'ABV', 'PHC', 'KAN', 'ENU', 'LHR', 'DXB', 'DOH', 'AMS', 'CDG', 'IST', 'CAI', 'NBO', 'JFK', 'FRA', 'JNB', 'KGL', 'ADD', 'CMN', 'LFW'];

function fmtNaira(n: number) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'NGN' }).format(n);
}

function FlightsPage() {
  const [origin, setOrigin] = useState('LOS');
  const [destination, setDestination] = useState('ABV');
  const [date, setDate] = useState(() => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10));
  const [cabin, setCabin] = useState('ECONOMY');
  const [adults, setAdults] = useState(1);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [airlines, setAirlines] = useState<Airline[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [searching, setSearching] = useState(false);
  const [booking, setBooking] = useState<Offer | null>(null);
  const [passengers, setPassengers] = useState([{ name: '', type: 'ADULT' }]);
  const [paying, setPaying] = useState(false);
  const [result, setResult] = useState<Booking | null>(null);

  async function loadBookings() {
    try {
      const res = await api.get('/ng/flights/bookings');
      setBookings(res.data?.data ?? []);
    } catch { setBookings([]); }
  }
  async function loadAirlines() {
    try {
      const res = await api.get('/ng/flights/airlines');
      setAirlines(res.data?.data ?? []);
    } catch { setAirlines([]); }
  }
  useEffect(() => { loadBookings(); loadAirlines(); }, []);

  async function search() {
    setSearching(true);
    try {
      const res = await api.get('/ng/flights/search', { params: { origin, destination, date, cabin, adults } });
      setOffers(res.data?.data ?? []);
      if (!res.data?.data?.length) toast('No flights found for this route and date');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Search failed');
    } finally {
      setSearching(false);
    }
  }

  async function startBooking(offer: Offer) {
    setBooking(offer);
    setPassengers(Array.from({ length: adults }, () => ({ name: '', type: 'ADULT' })));
  }

  async function confirmBooking() {
    if (!booking) return;
    if (passengers.some((p) => !p.name.trim())) { toast.error('Every passenger needs a name'); return; }
    setPaying(true);
    try {
      const created = await api.post('/ng/flights/bookings', { offerRef: booking.offerRef, passengers });
      const bookingId = created.data?.data?.id;
      const paid = await api.post(`/ng/flights/bookings/${bookingId}/pay`);
      const paidBooking = paid.data?.data?.booking;
      if (paidBooking?.status === 'CONFIRMED') {
        setResult(paidBooking);
        toast.success('Ticket issued — check the booking reference below');
      } else {
        const confirmed = await api.post(`/ng/flights/bookings/${bookingId}/confirm`);
        setResult(confirmed.data?.data?.booking ?? paidBooking);
        toast.success(confirmed.data?.data?.booking?.status === 'CONFIRMED' ? 'Ticket issued' : 'Booking is processing — confirm again in a moment');
      }
      setBooking(null);
      loadBookings();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || 'Booking failed');
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black text-slate-900">Flight booking</h2>
        <p className="text-sm text-gray-500">Search multi-airline inventory, choose a fare and pay securely from your account. {airlines.length} partner airlines.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
        <div>
          <p className="text-sm font-bold text-teal-900">Domestic &amp; international supplier fares</p>
          <p className="text-xs text-teal-800">
            The full WMPC flight platform searches live airline suppliers, re-validates the fare before checkout and
            issues e-tickets. This page remains available for the WMPC simulator inventory.
          </p>
        </div>
        <Link href="/flights" className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white">
          Open flight search
        </Link>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="from" className="block text-xs text-gray-500">From</label>
            <select id="from" value={origin} onChange={(e) => setOrigin(e.target.value)} className="rounded border border-gray-200 px-2 py-1.5 text-sm">
              {AIRPORTS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="to" className="block text-xs text-gray-500">To</label>
            <select id="to" value={destination} onChange={(e) => setDestination(e.target.value)} className="rounded border border-gray-200 px-2 py-1.5 text-sm">
              {AIRPORTS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="date" className="block text-xs text-gray-500">Date</label>
            <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label htmlFor="cabin" className="block text-xs text-gray-500">Cabin</label>
            <select id="cabin" value={cabin} onChange={(e) => setCabin(e.target.value)} className="rounded border border-gray-200 px-2 py-1.5 text-sm">
              {['ECONOMY', 'BUSINESS', 'FIRST'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="adults" className="block text-xs text-gray-500">Adults</label>
            <select id="adults" value={adults} onChange={(e) => setAdults(Number(e.target.value))} className="rounded border border-gray-200 px-2 py-1.5 text-sm">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <Button onClick={search} isLoading={searching}>Search flights</Button>
        </div>
      </Card>

      {offers.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">{offers.length} flight{offers.length === 1 ? '' : 's'}</h2>
          <div className="space-y-2">
            {offers.slice(0, 30).map((o) => (
              <div key={o.offerRef} className="flex items-center justify-between rounded border border-gray-100 px-3 py-2">
                <div>
                  <p className="text-sm font-semibold">{o.airlineName} <span className="font-mono text-xs text-gray-400">{o.flightNumber}</span></p>
                  <p className="text-xs text-gray-500">
                    {o.origin} → {o.destination} · departs {new Date(o.departAt).toLocaleString()} · arrives {new Date(o.arriveAt).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-gray-400">{o.cabin} · {o.seatsAvailable} seats left</p>
                </div>
                <div className="flex items-center gap-3">
                  <b>{fmtNaira(o.pricePerPassenger * adults)}</b>
                  <Button size="sm" onClick={() => startBooking(o)}>Select</Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-4">
        <h2 className="mb-2 font-semibold">My bookings</h2>
        {bookings.length === 0 ? (
          <p className="text-sm text-gray-400">No bookings yet.</p>
        ) : (
          <div className="space-y-2">
            {bookings.map((b) => (
              <div key={b.id} className="rounded border border-gray-100 px-3 py-2 text-sm">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{b.flight_number} · {b.origin} → {b.destination} · {new Date(b.depart_at).toLocaleDateString()}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${b.status === 'CONFIRMED' ? 'bg-green-100 text-green-800' : b.status === 'CANCELLED' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{b.status}</span>
                </div>
                {b.pnr && <p className="text-xs text-gray-500">PNR <b className="font-mono">{b.pnr}</b> · Ticket <b className="font-mono">{b.ticket_number}</b></p>}
                <p className="text-xs text-gray-400">{fmtNaira(Number(b.price))} · {b.passengers.map((p) => p.name).join(', ')}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Booking modal */}
      {booking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-gray-900">
            <h3 className="text-lg font-semibold">Book {booking.airlineName} {booking.flightNumber}</h3>
            <p className="text-sm text-gray-500">{booking.origin} → {booking.destination} · {new Date(booking.departAt).toLocaleString()}</p>
            <p className="mt-2 text-sm">Total <b>{fmtNaira(booking.pricePerPassenger * adults)}</b> · pay from WMPC Wallet</p>
            <div className="mt-4 space-y-2">
              {passengers.map((p, i) => (
                <div key={i} className="flex gap-2">
                  <Input placeholder={`Passenger ${i + 1} name`} value={p.name} onChange={(e) => setPassengers(passengers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <select value={p.type} onChange={(e) => setPassengers(passengers.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))} className="rounded border border-gray-200 px-2 text-sm">
                    {['ADULT', 'CHILD', 'INFANT'].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setBooking(null)} disabled={paying} className="rounded border border-gray-200 px-4 py-2 text-sm">Cancel</button>
              <button onClick={confirmBooking} disabled={paying} className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50">{paying ? 'Paying…' : 'Confirm & Pay'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Success state */}
      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 text-center shadow-xl dark:bg-gray-900">
            <p className="text-2xl">✅</p>
            <h3 className="mt-2 text-lg font-semibold">Ticket Issued</h3>
            <p className="mt-2 font-mono text-sm">{result.ticket_number}</p>
            <p className="text-sm text-gray-500">{result.flight_number} · {result.origin} → {result.destination}</p>
            <p className="mt-1 text-xs text-gray-400">PNR <b className="font-mono">{result.pnr}</b> · {new Date(result.depart_at).toLocaleString()}</p>
            <button onClick={() => setResult(null)} className="mt-4 rounded bg-black px-4 py-2 text-sm text-white">Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FlightsPageRoute() {
  return (
    <ServiceAccessGate path="/services/flights">
      <FlightsPage />
    </ServiceAccessGate>
  );
}
