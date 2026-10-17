'use client';

import Link from 'next/link';

/**
 * Nigeria quick-services strip.
 *
 * Sits directly below the hero (Live Now) on the marketplace homepage. It is a
 * single swipeable rail — on every screen size — so the full service catalogue
 * (airtime, data, utilities, identity, business, messaging and social media
 * marketing) stays one short strip instead of a tall grid. Each tile deep
 * links into the matching /services entry (`?type=…`), which opens the quote
 * form ready to fill.
 */
const SERVICES = [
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
  { type: 'FLIGHT', label: 'Flights', icon: '✈️' },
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
  { type: 'BANK_WITHDRAWAL', label: 'Bank withdrawal', icon: '🏦' },
  { type: 'USAGE_MONITORING', label: 'Usage', icon: '📊' },
] as const;

function NigeriaFlag() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-3.5 w-5 shrink-0 overflow-hidden rounded-[2px] ring-1 ring-slate-200"
    >
      <span className="h-full w-1/3 bg-emerald-600" />
      <span className="h-full w-1/3 bg-white" />
      <span className="h-full w-1/3 bg-emerald-600" />
    </span>
  );
}

export default function NigeriaServices() {
  return (
    <section
      aria-labelledby="nigeria-services-heading"
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <h2
          id="nigeria-services-heading"
          className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-slate-900"
        >
          <NigeriaFlag />
          <span className="truncate">Nigeria services</span>
        </h2>
        <Link href="/services" className="shrink-0 text-[10px] font-bold text-primary-700">
          See all services
        </Link>
      </div>

      {/* One rail at every breakpoint: users swipe or scroll left ↔ right to
          reach the next icons instead of the strip wrapping into a tall grid. */}
      <div
        data-testid="nigeria-services-rail"
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-lg pb-1"
      >
        {SERVICES.map((service) => (
          <Link
            key={service.type}
            href={`/services?type=${service.type}`}
            aria-label={'name' in service ? service.name : undefined}
            title={'name' in service ? service.name : service.label}
            className="group flex min-w-[76px] snap-start flex-col items-center justify-center gap-1 rounded-lg border border-slate-100 bg-slate-50 px-2 py-2 text-center transition hover:border-emerald-300 hover:bg-emerald-50"
          >
            <span aria-hidden="true" className="text-lg leading-5">
              {service.icon}
            </span>
            <span className="text-[9px] font-semibold leading-3 text-slate-700 group-hover:text-emerald-800">
              {service.label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
