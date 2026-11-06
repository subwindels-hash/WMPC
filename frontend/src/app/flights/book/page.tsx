'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSelector } from 'react-redux';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import type { RootState } from '@/store';
import {
  confirmPayment,
  createBooking,
  downloadTicket,
  errorMessage,
  getOffer,
  payBooking,
  type ClientOffer,
  type ContactDraft,
  type FlightBooking,
  type PassengerDraft,
} from '@/lib/flights';

function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function passengerTypes(): PassengerDraft['type'][] {
  try {
    const raw = sessionStorage.getItem('wmpc_flight_last_search');
    if (!raw) return ['ADULT'];
    const parsed = JSON.parse(raw) as { adults?: number; children?: number; infants?: number };
    const list: PassengerDraft['type'][] = [];
    for (let i = 0; i < (parsed.adults ?? 1); i += 1) list.push('ADULT');
    for (let i = 0; i < (parsed.children ?? 0); i += 1) list.push('CHILD');
    for (let i = 0; i < (parsed.infants ?? 0); i += 1) list.push('INFANT');
    return list.length ? list : ['ADULT'];
  } catch {
    return ['ADULT'];
  }
}

function emptyPassenger(type: PassengerDraft['type']): PassengerDraft {
  return { type, title: type === 'ADULT' ? 'Mr' : undefined, firstName: '', lastName: '', dateOfBirth: '' };
}

function Checkout() {
  const router = useRouter();
  const params = useSearchParams();
  const offerRef = params.get('offer') ?? '';
  const user = useSelector((state: RootState) => state.auth.user);
  const [offer, setOffer] = useState<ClientOffer | null>(null);
  const [priceChange, setPriceChange] = useState<{ changed: boolean; previous: number; current: number } | null>(null);
  const [passengers, setPassengers] = useState<PassengerDraft[]>(() => passengerTypes().map(emptyPassenger));
  const [contact, setContact] = useState<ContactDraft>({
    name: user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() : '',
    email: user?.email ?? '',
    phone: '',
    countryCode: 'NG',
  });
  const [booking, setBooking] = useState<FlightBooking | null>(null);
  const [method, setMethod] = useState<'WALLET' | 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL'>('WALLET');
  const [step, setStep] = useState<'details' | 'payment' | 'done'>('details');
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!offerRef) return;
    let cached: ClientOffer | null = null;
    try {
      const raw = sessionStorage.getItem(`wmpc_flight_offer_${offerRef}`);
      cached = raw ? (JSON.parse(raw) as ClientOffer) : null;
    } catch {
      cached = null;
    }
    if (cached) setOffer(cached);
    setStatusText('Re-validating the fare with the airline…');
    getOffer(offerRef)
      .then((result) => {
        setOffer(result.offer);
        setPriceChange({
          changed: result.changed,
          previous: result.previousChargeAmount,
          current: result.currentChargeAmount,
        });
      })
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setStatusText(''));
  }, [offerRef]);

  // Returning from a hosted gateway: verify server-side before showing anything.
  useEffect(() => {
    const reference = params.get('reference');
    const bookingRef = params.get('booking');
    if (!reference || !bookingRef) return;
    setStatusText('Verifying your payment with the gateway…');
    confirmPayment(bookingRef, reference)
      .then((result) => {
        setBooking(result.booking);
        setStep(['CONFIRMED', 'TICKET_PENDING'].includes(result.booking.status) ? 'done' : 'payment');
        if (!result.verified) setError('The gateway has not confirmed this payment yet. If you were debited, it will be reconciled automatically.');
      })
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setStatusText(''));
  }, [params]);

  const totalPassengers = passengers.length;

  const updatePassenger = (index: number, patch: Partial<PassengerDraft>) => {
    setPassengers((current) => current.map((passenger, i) => (i === index ? { ...passenger, ...patch } : passenger)));
  };

  const international = useMemo(() => {
    if (!offer) return false;
    const nigerian = new Set(['LOS', 'ABV', 'PHC', 'ENU', 'KAN', 'QUO', 'IBA', 'BNI', 'CBQ', 'KAD', 'MIU', 'JOS', 'YOL', 'SKO', 'ILR', 'AKR', 'ASB', 'ABB', 'MXJ', 'QRW', 'BCU', 'ZAR']);
    return offer.slices.some((slice) => !nigerian.has(slice.origin) || !nigerian.has(slice.destination));
  }, [offer]);

  const validate = useCallback((): string | null => {
    if (!offer) return 'Fare not loaded';
    if (!contact.name.trim() || !contact.email.trim() || !contact.phone.trim()) {
      return 'Contact name, email and phone are required (tickets are emailed to the address you enter).';
    }
    for (const [index, passenger] of passengers.entries()) {
      if (!passenger.firstName.trim() || !passenger.lastName.trim()) return `Passenger ${index + 1} needs a first and last name.`;
      if (!passenger.dateOfBirth) return `Passenger ${index + 1} needs a date of birth.`;
      // International travel requires passport details. The API enforces it;
      // this pre-flight check keeps the customer from an avoidable round trip.
      if (international && !passenger.passportNumber) {
        return `Passenger ${index + 1} needs passport details for this international flight.`;
      }
    }
    return null;
  }, [offer, passengers, contact, international]);

  const reserve = async (acceptPriceChange = false) => {
    const problem = validate();
    if (problem) { setError(problem); return; }
    setLoading(true);
    setError('');
    setStatusText('Creating your booking hold…');
    try {
      const result = await createBooking({ offerRef, passengers, contact, acceptPriceChange });
      setBooking(result.booking);
      setStep('payment');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      if (message.toLowerCase().includes('price')) {
        await getOffer(offerRef).then((fresh) => setOffer(fresh.offer)).catch(() => undefined);
      }
    } finally {
      setLoading(false);
      setStatusText('');
    }
  };

  const pay = async () => {
    if (!booking) return;
    setLoading(true);
    setError('');
    setStatusText(method === 'WALLET' ? 'Debiting your wallet and confirming with the airline…' : 'Opening the payment gateway…');
    try {
      const result = await payBooking(booking.booking_ref, method, `${window.location.origin}/flights/book?offer=${encodeURIComponent(offerRef)}&booking=${encodeURIComponent(booking.booking_ref)}`);
      if (result.payment?.authorizationUrl) {
        window.location.href = result.payment.authorizationUrl;
        return;
      }
      setBooking(result.booking);
      if (result.booking.status === 'CONFIRMED' || result.booking.status === 'TICKET_PENDING') {
        setStep('done');
      } else {
        // Supplier confirmation may still be in flight; verify with the gateway
        // and refresh the booking state rather than guessing.
        const verified = await confirmPayment(booking.booking_ref);
        setBooking(verified.booking);
        setStep(verified.booking.status === 'CONFIRMED' || verified.booking.status === 'TICKET_PENDING' ? 'done' : 'payment');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setStatusText('');
    }
  };

  const itinerary = useMemo(() => offer?.slices ?? [], [offer]);

  if (!offerRef) {
    return (
      <DashboardLayout>
        <div className="mx-auto max-w-3xl rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          Choose a fare first. <button onClick={() => router.push('/flights')} className="font-semibold underline">Back to search</button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl space-y-5">
        <header>
          <button onClick={() => router.push('/flights')} className="text-xs font-semibold text-teal-700">← Back to results</button>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">Complete your booking</h1>
          <p className="text-sm text-gray-600">Step {step === 'details' ? '1 of 2' : step === 'payment' ? '2 of 2' : 'complete'} · prices are locked when you pay</p>
        </header>

        {priceChange?.changed && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            The airline fare changed from {money(priceChange.previous, offer?.chargeCurrency ?? 'NGN')} to{' '}
            <strong>{money(priceChange.current, offer?.chargeCurrency ?? 'NGN')}</strong>. Confirm the new price to continue.
          </div>
        )}
        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
        {statusText && <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-600">{statusText}</div>}

        {offer && (
          <section className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-gray-900">{offer.airlineName} · {offer.airlineCode}</p>
                <p className="text-xs text-gray-500">{offer.cabin.replace(/_/g, ' ')} · {offer.fareBrand ?? 'Standard fare'} · {offer.supplier.name}</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-extrabold text-gray-900">{money(offer.chargeAmount, offer.chargeCurrency)}</p>
                <p className="text-xs text-gray-500">{totalPassengers} passenger(s), all taxes included</p>
              </div>
            </div>
            <div className="mt-4 space-y-2 border-t border-gray-100 pt-3 text-sm">
              {itinerary.map((slice, index) => (
                <div key={`${slice.origin}-${index}`} className="flex flex-wrap items-center gap-2 text-gray-700">
                  <span className="font-semibold">{slice.origin} → {slice.destination}</span>
                  <span className="text-xs text-gray-500">{slice.departDate}</span>
                  {slice.segments.map((segment) => (
                    <span key={`${segment.flightNumber}-${segment.departAt}`} className="text-xs text-gray-500">
                      {segment.flightNumber} {segment.departAt.slice(11, 16)}–{segment.arriveAt.slice(11, 16)}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}

        {step === 'details' && offer && (
          <>
            <section className="rounded-2xl border border-gray-200 bg-white p-5">
              <h2 className="text-sm font-bold text-gray-900">Passenger details</h2>
              <p className="text-xs text-gray-500">Names must match the travel document exactly. Corrections after ticketing are charged by the airline.</p>
              <div className="mt-3 space-y-4">
                {passengers.map((passenger, index) => (
                  <div key={index} className="rounded-xl border border-gray-100 p-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-teal-700">
                      {passenger.type} {index + 1}
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      <label className="text-xs font-semibold text-gray-600">
                        First name
                        <input value={passenger.firstName} onChange={(event) => updatePassenger(index, { firstName: event.target.value })}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-semibold text-gray-600">
                        Last name
                        <input value={passenger.lastName} onChange={(event) => updatePassenger(index, { lastName: event.target.value })}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-semibold text-gray-600">
                        Date of birth
                        <input type="date" value={passenger.dateOfBirth} onChange={(event) => updatePassenger(index, { dateOfBirth: event.target.value })}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-semibold text-gray-600">
                        Passport number {international ? '(required)' : '(optional)'}
                        <input value={passenger.passportNumber ?? ''} onChange={(event) => updatePassenger(index, { passportNumber: event.target.value.toUpperCase() })}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-semibold text-gray-600">
                        Passport expiry
                        <input type="date" value={passenger.passportExpiry ?? ''} onChange={(event) => updatePassenger(index, { passportExpiry: event.target.value })}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-semibold text-gray-600">
                        Nationality (ISO-2)
                        <input value={passenger.nationality ?? 'NG'} maxLength={2} onChange={(event) => updatePassenger(index, { nationality: event.target.value.toUpperCase() })}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase" />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-white p-5">
              <h2 className="text-sm font-bold text-gray-900">Contact details</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label className="text-xs font-semibold text-gray-600">
                  Full name
                  <input value={contact.name} onChange={(event) => setContact({ ...contact, name: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </label>
                <label className="text-xs font-semibold text-gray-600">
                  Email (ticket delivery)
                  <input type="email" value={contact.email} onChange={(event) => setContact({ ...contact, email: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </label>
                <label className="text-xs font-semibold text-gray-600">
                  Phone
                  <input value={contact.phone} onChange={(event) => setContact({ ...contact, phone: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="+234…" />
                </label>
                <label className="text-xs font-semibold text-gray-600">
                  City
                  <input value={contact.city ?? ''} onChange={(event) => setContact({ ...contact, city: event.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <button onClick={() => reserve(false)} disabled={loading}
                className="mt-4 w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
                {loading ? 'Holding your seats…' : `Continue to payment · ${offer ? money(offer.chargeAmount, offer.chargeCurrency) : ''}`}
              </button>
              <p className="mt-2 text-center text-[11px] text-gray-500">
                Seats are held for 30 minutes. No ticket is issued until payment is verified by the gateway or wallet.
              </p>
            </section>
          </>
        )}

        {step === 'payment' && booking && (
          <section className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="text-sm font-bold text-gray-900">Payment</h2>
            <p className="mt-1 text-xs text-gray-600">
              Booking <span className="font-mono font-semibold">{booking.booking_ref}</span> · hold expires{' '}
              {new Date(booking.expires_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} UTC
            </p>
            <div className="mt-3 space-y-2">
              {([
                ['WALLET', 'WMPC wallet', 'Instant · no gateway fee'],
                ['PAYSTACK', 'Paystack', 'Cards, bank transfer, USSD (NGN)'],
                ['FLUTTERWAVE', 'Flutterwave', 'Cards, bank transfer (NGN)'],
                ['STRIPE', 'Stripe', 'International cards'],
                ['PAYPAL', 'PayPal', 'International wallets'],
              ] as const).map(([value, label, hint]) => (
                <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${method === value ? 'border-teal-600 bg-teal-50' : 'border-gray-200'}`}>
                  <input type="radio" name="method" aria-label={label} checked={method === value} onChange={() => setMethod(value)} />
                  <span className="flex-1">
                    <span className="block text-sm font-semibold text-gray-900">{label}</span>
                    <span className="block text-xs text-gray-500">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
            <button onClick={pay} disabled={loading}
              className="mt-4 w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
              {loading ? 'Processing…' : `Pay ${money(Number(booking.charge_amount), booking.charge_currency)}`}
            </button>
            <p className="mt-2 text-center text-[11px] text-gray-500">
              We verify every payment with the provider before the airline is asked to issue a ticket. A failed
              supplier confirmation triggers an automatic refund request.
            </p>
          </section>
        )}

        {step === 'done' && booking && (
          <section className="rounded-2xl border border-teal-200 bg-teal-50 p-6">
            <h2 className="text-lg font-bold text-teal-900">
              {booking.status === 'CONFIRMED' ? 'Booking confirmed' : booking.status === 'TICKET_PENDING' ? 'Reservation confirmed — ticketing pending' : `Booking ${booking.status.replace(/_/g, ' ').toLowerCase()}`}
            </h2>
            <p className="mt-1 text-sm text-teal-900">
              Reference <span className="font-mono font-bold">{booking.booking_ref}</span>
              {booking.pnr ? <> · PNR <span className="font-mono font-bold">{booking.pnr}</span></> : null}
            </p>
            {booking.tickets.length > 0 && (
              <div className="mt-3 rounded-xl bg-white p-3 text-sm">
                <p className="font-semibold text-gray-900">E-tickets</p>
                {booking.tickets.map((ticket) => (
                  <p key={ticket.ticket_number} className="mt-1 text-xs text-gray-700">
                    {ticket.passenger_name} · <span className="font-mono">{ticket.ticket_number}</span> · {ticket.airline_code} {ticket.flight_number ?? ''}
                  </p>
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => downloadTicket(booking.booking_ref)}
                className="rounded-lg bg-teal-800 px-4 py-2 text-xs font-bold text-white">
                Download e-ticket (PDF)
              </button>
              <button onClick={() => router.push('/flights/bookings')}
                className="rounded-lg border border-teal-300 bg-white px-4 py-2 text-xs font-bold text-teal-800">
                My bookings
              </button>
            </div>
            <p className="mt-3 text-[11px] text-teal-800">
              A confirmation email with your itinerary and e-ticket has been queued. Bring a valid ID to check-in.
            </p>
          </section>
        )}

        {step === 'details' && priceChange?.changed && offer && (
          <button onClick={() => reserve(true)} disabled={loading}
            className="w-full rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
            Accept the new fare of {money(offer.chargeAmount, offer.chargeCurrency)} and continue
          </button>
        )}
      </div>
    </DashboardLayout>
  );
}

export default function FlightCheckoutPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<DashboardLayout><div className="p-6 text-sm text-gray-600">Loading checkout…</div></DashboardLayout>}>
        <Checkout />
      </Suspense>
    </ProtectedRoute>
  );
}
