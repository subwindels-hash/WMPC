'use client';

import Link from 'next/link';

/**
 * Nigeria quick-services strip.
 *
 * Sits directly below the hero (Live Now) on the marketplace homepage and
 * links straight into the matching entry of /services — airtime, data,
 * electricity, cable TV, water, gas, internet and school fees. Each service
 * tile is a deep link (`/services?type=…`) that opens the ready-to-buy form.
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
        <Link href="/services" className="shrink-0 text-[10px] font-bold text-violet-700">
          See all services
        </Link>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:overflow-visible lg:grid-cols-8">
        {SERVICES.map((service) => (
          <Link
            key={service.type}
            href={`/services?type=${service.type}`}
            className="group flex min-w-[66px] flex-col items-center justify-center gap-1 rounded-lg border border-slate-100 bg-slate-50 px-2 py-2 text-center transition hover:border-emerald-300 hover:bg-emerald-50 sm:min-w-0"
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
