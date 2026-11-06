'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/layout/DashboardLayout';
import {
  errorMessage,
  getAirports,
  getAirlines,
  searchFlights,
  type AirlineProfile,
  type Airport,
  type CabinClass,
  type ClientOffer,
  type FlightCategory,
  type SearchResponse,
  type TripType,
} from '@/lib/flights';
import { getTripGicPublicServices } from '@/lib/tripgic';

const CABINS: Array<{ value: CabinClass; label: string }> = [
  { value: 'ECONOMY', label: 'Economy' },
  { value: 'PREMIUM_ECONOMY', label: 'Premium Economy' },
  { value: 'BUSINESS', label: 'Business' },
  { value: 'FIRST', label: 'First' },
];

function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function clock(value: string): string {
  return value.slice(11, 16);
}

function hours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function today(offset = 0): string {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}

interface SliceDraft {
  origin: string;
  destination: string;
  date: string;
}

export default function FlightSearchPage() {
  const router = useRouter();
  const [category, setCategory] = useState<FlightCategory>('DOMESTIC');
  const [tripType, setTripType] = useState<TripType>('ONE_WAY');
  const [slices, setSlices] = useState<SliceDraft[]>([
    { origin: 'LOS', destination: 'ABV', date: today(30) },
    { origin: 'ABV', destination: 'LOS', date: today(37) },
  ]);
  const [cabin, setCabin] = useState<CabinClass>('ECONOMY');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [directOnly, setDirectOnly] = useState(false);
  const [flexibleDays, setFlexibleDays] = useState(0);
  const [airlineCode, setAirlineCode] = useState('');
  const [airports, setAirports] = useState<Airport[]>([]);
  const [airlines, setAirlines] = useState<AirlineProfile[]>([]);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sort, setSort] = useState<'price' | 'departure' | 'duration'>('price');
  const [airlineFilter, setAirlineFilter] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [tripgicNotice, setTripGicNotice] = useState('');

  useEffect(() => {
    getAirports().then(setAirports).catch(() => setAirports([]));
    getTripGicPublicServices().then((status) => {
      const flight = status.services.find((service) => service.key === 'FLIGHTS');
      if (flight && !flight.available) setTripGicNotice(`TripGic primary supplier: ${flight.reason} Other configured suppliers may still return fares.`);
    }).catch(() => setTripGicNotice('TripGic availability could not be checked. No TripGic booking is offered until the supplier contract is certified.'));
  }, []);

  useEffect(() => {
    getAirlines(category).then(setAirlines).catch(() => setAirlines([]));
    setAirlineCode('');
    setAirlineFilter('');
    setResult(null);
  }, [category]);

  const activeSlices = useMemo(() => {
    if (tripType === 'ONE_WAY') return slices.slice(0, 1);
    if (tripType === 'RETURN') return slices.slice(0, 2);
    return slices;
  }, [tripType, slices]);

  const updateSlice = (index: number, patch: Partial<SliceDraft>) => {
    setSlices((current) => current.map((slice, i) => (i === index ? { ...slice, ...patch } : slice)));
  };

  const syncReturnSlice = (index: number, patch: Partial<SliceDraft>) => {
    setSlices((current) => {
      const next = current.map((slice, i) => (i === index ? { ...slice, ...patch } : slice));
      if (index === 0 && tripType === 'RETURN') {
        next[1] = { ...next[1], origin: patch.destination ?? next[0].destination, destination: patch.origin ?? next[0].origin };
        if (next[1].date < next[0].date) next[1].date = next[0].date;
      }
      return next;
    });
  };

  const submit = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await searchFlights({
        tripType,
        slices: activeSlices,
        cabin,
        adults,
        children,
        infants,
        currency: 'NGN',
        airlineCode: airlineCode || undefined,
        directOnly: directOnly || undefined,
        flexibleDays: flexibleDays || undefined,
      });
      setResult(response);
      try {
        sessionStorage.setItem('wmpc_flight_last_search', JSON.stringify({ adults, children, infants, cabin, category }));
      } catch { /* storage optional */ }
      if (response.offers.length === 0) setError('No fares matched this search. Try another date or route.');
    } catch (err) {
      setResult(null);
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tripType, activeSlices, cabin, adults, children, infants, airlineCode, directOnly, flexibleDays, category]);

  const offers = useMemo(() => {
    if (!result) return [];
    const filtered = airlineFilter
      ? result.offers.filter((offer) => offer.airlineCode === airlineFilter)
      : result.offers;
    const sorted = [...filtered];
    if (sort === 'price') sorted.sort((a, b) => a.chargeAmount - b.chargeAmount);
    if (sort === 'departure') sorted.sort((a, b) => (a.slices[0]?.segments[0]?.departAt ?? '').localeCompare(b.slices[0]?.segments[0]?.departAt ?? ''));
    if (sort === 'duration') sorted.sort((a, b) => (a.slices[0]?.durationMinutes ?? 0) - (b.slices[0]?.durationMinutes ?? 0));
    return sorted;
  }, [result, airlineFilter, sort]);

  const selectOffer = (offer: ClientOffer) => {
    try {
      sessionStorage.setItem(`wmpc_flight_offer_${offer.offerRef}`, JSON.stringify(offer));
    } catch {
      /* sessionStorage can be unavailable; checkout re-fetches by reference. */
    }
    router.push(`/flights/book?offer=${encodeURIComponent(offer.offerRef)}`);
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="rounded-2xl bg-gradient-to-r from-teal-800 to-teal-600 p-6 text-white sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-100">WMPC Flights</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Book domestic and international flights</h1>
          <p className="mt-2 max-w-3xl text-sm text-teal-50">
            Live supplier fares, real seat availability and instant e-ticketing. Prices are re-validated with the
            airline before payment, and a booking is only shown as confirmed once the supplier confirms it.
          </p>
        </header>

        {tripgicNotice && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{tripgicNotice}</div>}

        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            {(['DOMESTIC', 'INTERNATIONAL'] as FlightCategory[]).map((value) => (
              <button
                key={value}
                onClick={() => setCategory(value)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                  category === value ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {value === 'DOMESTIC' ? 'Domestic (selected country)' : 'International'}
              </button>
            ))}
            <div className="ml-auto flex flex-wrap gap-2">
              {(['ONE_WAY', 'RETURN', 'MULTI_CITY'] as TripType[]).map((value) => (
                <button
                  key={value}
                  onClick={() => {
                    setTripType(value);
                    if (value === 'MULTI_CITY' && slices.length < 3) {
                      setSlices((current) => [...current, { origin: 'LOS', destination: 'PHC', date: today(44) }]);
                    }
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    tripType === value ? 'border-teal-700 text-teal-800' : 'border-gray-200 text-gray-600'
                  }`}
                >
                  {value === 'ONE_WAY' ? 'One way' : value === 'RETURN' ? 'Return' : 'Multi-city'}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {activeSlices.map((slice, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs font-semibold text-gray-600">
                  {index === 0 ? 'From' : `From (leg ${index + 1})`}
                  <input
                    list="flight-airport-codes"
                    value={slice.origin}
                    onChange={(event) => {
                      const value = event.target.value.toUpperCase();
                      index === 0 ? syncReturnSlice(index, { origin: value }) : updateSlice(index, { origin: value });
                    }}
                    maxLength={3}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase text-gray-900"
                  />
                </label>
                <label className="text-xs font-semibold text-gray-600">
                  To
                  <input
                    list="flight-airport-codes"
                    value={slice.destination}
                    onChange={(event) => {
                      const value = event.target.value.toUpperCase();
                      index === 0 ? syncReturnSlice(index, { destination: value }) : updateSlice(index, { destination: value });
                    }}
                    maxLength={3}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase text-gray-900"
                  />
                </label>
                <label className="text-xs font-semibold text-gray-600">
                  {index === 0 ? 'Departure' : 'Date'}
                  <input
                    type="date"
                    min={today()}
                    value={slice.date}
                    onChange={(event) => {
                      index === 0 ? syncReturnSlice(index, { date: event.target.value }) : updateSlice(index, { date: event.target.value });
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                  />
                </label>
                <div className="flex items-end gap-2">
                  {tripType === 'MULTI_CITY' && activeSlices.length > 2 && (
                    <button
                      onClick={() => setSlices((current) => current.filter((_, i) => i !== index))}
                      className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-500"
                    >
                      Remove
                    </button>
                  )}
                  {index === activeSlices.length - 1 && tripType === 'MULTI_CITY' && (
                    <button
                      onClick={() => setSlices((current) => [...current, { origin: 'LOS', destination: 'ENU', date: today(44) }])}
                      className="rounded-lg border border-teal-200 px-3 py-2 text-xs font-semibold text-teal-700"
                    >
                      + Add leg
                    </button>
                  )}
                </div>
              </div>
            ))}
            <datalist id="flight-airport-codes">
              {airports.map((airport) => (
                <option key={airport.code} value={airport.code}>
                  {airport.city} — {airport.name}
                </option>
              ))}
            </datalist>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="text-xs font-semibold text-gray-600">
                Cabin
                <select value={cabin} onChange={(event) => setCabin(event.target.value as CabinClass)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                  {CABINS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-gray-600">
                Adults
                <input type="number" min={1} max={9} value={adults} onChange={(event) => setAdults(Number(event.target.value))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-semibold text-gray-600">
                Children (2–11)
                <input type="number" min={0} max={8} value={children} onChange={(event) => setChildren(Number(event.target.value))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-semibold text-gray-600">
                Infants (&lt;2)
                <input type="number" min={0} max={adults} value={infants} onChange={(event) => setInfants(Number(event.target.value))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-semibold text-gray-600">
                Airline
                <select value={airlineCode} onChange={(event) => setAirlineCode(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                  <option value="">All airlines</option>
                  {airlines.map((airline) => (
                    <option key={airline.iata_code} value={airline.iata_code}>{airline.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={directOnly} onChange={(event) => setDirectOnly(event.target.checked)} />
                Direct flights only
              </label>
              <label className="flex items-center gap-2">
                Flexible dates ±
                <select value={flexibleDays} onChange={(event) => setFlexibleDays(Number(event.target.value))}
                  className="rounded border border-gray-300 px-2 py-1">
                  <option value={0}>Exact date</option>
                  <option value={1}>1 day</option>
                  <option value={2}>2 days</option>
                  <option value={3}>3 days</option>
                </select>
              </label>
              <button
                onClick={submit}
                disabled={loading}
                className="ml-auto rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {loading ? 'Searching suppliers…' : 'Search flights'}
              </button>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</div>
        )}

        {result?.flexibleDates && result.flexibleDates.length > 0 && (
          <section className="rounded-2xl border border-gray-200 bg-white p-4">
            <h2 className="text-sm font-bold text-gray-800">Cheapest fare nearby</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {result.flexibleDates.map((day) => (
                <button
                  key={day.date}
                  onClick={() => {
                    updateSlice(0, { date: day.date });
                    setSlices((current) => current.map((slice, i) => (i === 0 ? { ...slice, date: day.date } : slice)));
                  }}
                  className="rounded-lg border border-gray-200 px-3 py-2 text-left text-xs hover:border-teal-400"
                >
                  <span className="block font-semibold text-gray-800">{day.date}</span>
                  <span className="text-gray-500">
                    {day.cheapest ? money(day.cheapest.totalAmount, day.cheapest.currency) : 'No fare'}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {result && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <p className="font-semibold text-gray-900">
                {offers.length} fare{offers.length === 1 ? '' : 's'} · {result.category === 'DOMESTIC' ? 'Domestic' : 'International'}
              </p>
              <select value={airlineFilter} onChange={(event) => setAirlineFilter(event.target.value)}
                className="rounded-lg border border-gray-300 px-2 py-1 text-xs">
                <option value="">All airlines shown</option>
                {[...new Set(result.offers.map((offer) => offer.airlineCode))].map((code) => (
                  <option key={code} value={code}>{result.offers.find((o) => o.airlineCode === code)?.airlineName ?? code}</option>
                ))}
              </select>
              <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}
                className="rounded-lg border border-gray-300 px-2 py-1 text-xs">
                <option value="price">Cheapest first</option>
                <option value="departure">Earliest departure</option>
                <option value="duration">Shortest duration</option>
              </select>
              <span className="ml-auto text-xs text-gray-500">{result.disclaimer}</span>
            </div>

            {offers.map((offer) => (
              <article key={offer.offerRef} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {offer.airlineLogoUrl ? (
                      // Airline logos are remote, carrier-provided assets.
                      <img src={offer.airlineLogoUrl} alt="" className="h-9 w-9 rounded object-contain" />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded bg-teal-50 text-xs font-bold text-teal-800">
                        {offer.airlineCode}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-gray-900">{offer.airlineName}</p>
                      <p className="text-xs text-gray-500">
                        {offer.cabin.replace(/_/g, ' ')} · {offer.fareBrand ?? 'Standard fare'} · sold by {offer.supplier.name}
                        {offer.supplier.tier !== 'LIVE' && (
                          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                            {offer.supplier.tier === 'SANDBOX' ? 'Test inventory' : 'Sandbox mode'}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-6 text-sm">
                    {offer.slices.map((slice, index) => {
                      const first = slice.segments[0];
                      const last = slice.segments[slice.segments.length - 1];
                      return (
                        <div key={`${slice.origin}-${index}`} className="flex items-center gap-3">
                          <div>
                            <p className="font-bold text-gray-900">{first ? clock(first.departAt) : '--:--'} {slice.origin}</p>
                            <p className="text-xs text-gray-500">{slice.stops === 0 ? 'Direct' : `${slice.stops} stop(s)`}</p>
                          </div>
                          <div className="text-center text-xs text-gray-400">
                            <div className="h-px w-12 bg-gray-300" />
                            <span>{hours(slice.durationMinutes)}</span>
                          </div>
                          <div>
                            <p className="font-bold text-gray-900">{last ? clock(last.arriveAt) : '--:--'} {slice.destination}</p>
                            <p className="text-xs text-gray-500">{slice.departDate}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-gray-900">{money(offer.chargeAmount, offer.chargeCurrency)}</p>
                    <p className="text-[11px] text-gray-500">
                      total for all passengers{offer.chargeCurrency !== offer.supplierCurrency
                        ? ` · supplier fare ${money(offer.supplierTotal, offer.supplierCurrency)}`
                        : ''}
                    </p>
                    <button
                      onClick={() => selectOffer(offer)}
                      className="mt-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
                    >
                      Select fare
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => setExpanded(expanded === offer.offerRef ? null : offer.offerRef)}
                  className="mt-3 text-xs font-semibold text-teal-700"
                >
                  {expanded === offer.offerRef ? 'Hide details' : 'Flight details, baggage & fare conditions'}
                </button>
                {expanded === offer.offerRef && (
                  <div className="mt-3 grid gap-4 rounded-xl bg-gray-50 p-3 text-xs text-gray-700 sm:grid-cols-2">
                    <div>
                      <p className="font-bold text-gray-900">Segments</p>
                      {offer.slices.flatMap((slice) => slice.segments).map((segment) => (
                        <p key={`${segment.flightNumber}-${segment.departAt}`} className="mt-1">
                          {segment.flightNumber} · {segment.origin} {clock(segment.departAt)} → {segment.destination} {clock(segment.arriveAt)}
                          {segment.aircraft ? ` · ${segment.aircraft}` : ''}
                        </p>
                      ))}
                    </div>
                    <div>
                      <p className="font-bold text-gray-900">Baggage</p>
                      {Object.entries(offer.baggage).length === 0 && <p>Per airline fare rules</p>}
                      {Object.entries(offer.baggage).map(([key, value]) => (
                        <p key={key} className="mt-1 capitalize">{key}: {value}</p>
                      ))}
                      <p className="mt-2 font-bold text-gray-900">Fare conditions</p>
                      {offer.fareRules.conditions.length === 0 && <p>See airline conditions</p>}
                      {offer.fareRules.conditions.map((condition) => (
                        <p key={condition} className="mt-1">• {condition}</p>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ))}
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}
