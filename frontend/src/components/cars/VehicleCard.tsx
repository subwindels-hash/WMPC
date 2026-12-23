import Link from 'next/link';
import { km, label, money, type Vehicle } from './lib';

export default function VehicleCard({ vehicle: v }: { vehicle: Vehicle }) {
  return (
    <Link href={`/cars/${v.slug}`} className="group block overflow-hidden rounded-xl border border-silver-300 bg-white transition hover:border-[#c9a227] hover:shadow-lg">
      <div className="relative aspect-[4/3] bg-silver-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {v.images[0] && <img src={v.images[0].url} alt={v.title} loading="lazy" className="h-full w-full object-cover" />}
        <span className="absolute left-2 top-2 flex gap-1 text-xs font-semibold">
          {v.featured && <span className="rounded bg-[#c9a227] px-2 py-0.5 text-slate-950">Featured</span>}
          {v.availability !== 'AVAILABLE' && <span className="rounded bg-slate-900 px-2 py-0.5 text-white">{label(v.availability)}</span>}
          {v.is_demo && <span className="rounded bg-white/90 px-2 py-0.5 text-slate-700">Demo</span>}
        </span>
      </div>
      <div className="p-3">
        <h3 className="line-clamp-1 font-semibold text-slate-900">{v.title}</h3>
        <p className="mt-1 text-lg font-bold text-slate-950">{money(v.price, v.currency)}</p>
        <p className="mt-1 text-xs text-slate-600">{km(v.mileage_km)} · {label(v.transmission)} · {label(v.fuel_type)} · {label(v.condition)}</p>
        <p className="mt-1 text-xs text-slate-500">{v.city}, {v.country}{v.seller.verified ? ` · ✔ Verified ${v.seller.sellerType === 'DEALERSHIP' ? 'dealership' : 'seller'}` : ''}</p>
      </div>
    </Link>
  );
}
