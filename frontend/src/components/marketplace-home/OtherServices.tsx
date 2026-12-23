'use client';

import Link from 'next/link';
import OtherServiceIcon from './OtherServiceIcon';
import CountryFlag from '@/components/ui/CountryFlag';
import useDetectedCountry from '@/hooks/useDetectedCountry';
import MarketplaceIcon from './MarketplaceIcon';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

/**
 * Quick-services strip (airtime, data, bills, travel and more).
 *
 * Sits below the homepage slider and above Live Now. It is a
 * single swipeable rail — on every screen size — so the full service catalogue
 * (airtime, data, utilities, identity, business, messaging and social media
 * marketing) stays one short strip instead of a tall grid. Each tile deep
 * links into the matching /services entry (`?type=…`), which opens the quote
 * form ready to fill.
 */
const SERVICES = [
  { type: 'FLIGHT', label: 'Flights', icon: '✈️' },
  { type: 'AIRTIME', label: 'Airtime', icon: '📱' },
  { type: 'DATA', label: 'Data', icon: '📶' },
  { type: 'ELECTRICITY', label: 'Electricity', icon: '⚡' },
  { type: 'CABLE_TV', label: 'Cable TV', icon: '📺' },
  { type: 'WATER', label: 'Water', icon: '💧' },
  { type: 'GAS', label: 'Gas', icon: '🔥' },
  { type: 'INTERNET', label: 'Internet', icon: '🌐' },
  { type: 'EDUCATION', label: 'School fees', icon: '🎓' },
  { type: 'SMM', label: 'Social media', name: 'Social media marketing', icon: '📣' },
  { type: 'BULK_SMS', label: 'Bulk SMS', icon: '💬' },
  { type: 'NIN_BVN', label: 'NIN / BVN', icon: '🪪' },
  { type: 'CAC', label: 'CAC', icon: '🏢' },
  { type: 'TRADEMARK', label: 'Trademark', icon: '™️' },
  { type: 'VTU', label: 'VTU top-up', icon: '📲' },
  { type: 'VIRTUAL_NUMBER', label: 'Virtual number', icon: '☎️' },
  { type: 'VOIP', label: 'VoIP calls', icon: '🎧' },
  { type: 'SMS', label: 'SMS', icon: '✉️' },
  { type: 'WHATSAPP', label: 'WhatsApp', icon: '🟢' },
  { type: 'EMAIL', label: 'Email', icon: '📧' },
  { type: 'OTP', label: 'OTP', icon: '🔐' },
  { type: 'ESIM', label: 'eSIM', icon: '🌍' },
  { type: 'USAGE_MONITORING', label: 'Usage', icon: '📊' },
  { type: 'GOVERNMENT_SERVICES', label: 'Government services', href: '/services/government', icon: '🏛️' },
] as const;

export default function OtherServices() {
  const id = useId();
  // Detected visitor country → their flag; unknown locations use a global mark.
  const country = useDetectedCountry();
  const railRef = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ left: false, right: false });
  const updateScroll = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const next = { left: rail.scrollLeft > 1, right: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1 };
    setScroll(previous => previous.left === next.left && previous.right === next.right ? previous : next);
  }, []);
  useEffect(() => {
    updateScroll();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScroll) : null;
    if (railRef.current) observer?.observe(railRef.current);
    window.addEventListener('resize', updateScroll);
    return () => { observer?.disconnect(); window.removeEventListener('resize', updateScroll); };
  }, [updateScroll, country]);
  function move(direction: -1 | 1) {
    const rail = railRef.current;
    if (!rail) return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    rail.scrollBy({ left: direction * Math.max(160, rail.clientWidth * 0.75), behavior: reducedMotion ? 'auto' : 'smooth' });
  }
  // The rail is a navigation directory, not a claim that every service is
  // available in the visitor's country. Keep it visible for every market;
  // the destination service page owns provider and regional availability.
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2">
        <h2
          id={`${id}-heading`}
          className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-slate-900"
        >
          <CountryFlag code={country} className="h-3.5 w-5 rounded-[2px] ring-1 ring-slate-200" />
          <span className="min-w-0 break-words">Other services</span>
        </h2>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/services" className="text-[10px] font-bold text-primary-700">See all services</Link>
          <div className="flex gap-1">
            <button type="button" aria-label="Scroll Other services left" aria-controls={`${id}-rail`} disabled={!scroll.left} onClick={() => move(-1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
            <button type="button" aria-label="Scroll Other services right" aria-controls={`${id}-rail`} disabled={!scroll.right} onClick={() => move(1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
          </div>
        </div>
      </div>

      <p id={`${id}-hint`} className="sr-only">Swipe or use the arrow buttons to scroll left and right. Tab to move through the service links.</p>
      {/* One rail at every breakpoint: users swipe or scroll left ↔ right to
          reach the next icons instead of the strip wrapping into a tall grid. */}
      <div
        ref={railRef}
        id={`${id}-rail`}
        role="region"
        aria-label="Other service links"
        aria-describedby={`${id}-hint`}
        onScroll={updateScroll}
        data-testid="other-services-rail"
        className="flex flex-nowrap snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain rounded-lg pb-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-700"
      >
        {SERVICES.map((service) => (
          <Link
            key={service.type}
            href={'href' in service ? service.href : `/services?type=${service.type}`}
            aria-label={'name' in service ? service.name : undefined}
            title={'name' in service ? service.name : service.label}
            className="group flex w-[calc((100%_-_1.5rem)/4)] shrink-0 snap-start flex-col items-center sm:w-[calc((100%_-_2.5rem)/6)] lg:w-[calc((100%_-_3.5rem)/8)] xl:w-[calc((100%_-_4.5rem)/10)] justify-center gap-1 rounded-lg border border-slate-100 bg-slate-50 px-2 py-2 text-center transition hover:border-emerald-300 hover:bg-emerald-50"
          >
            <OtherServiceIcon type={service.type} />
            <span className="whitespace-nowrap text-[9px] font-semibold leading-3 text-slate-700 group-hover:text-emerald-800">
              {service.label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
