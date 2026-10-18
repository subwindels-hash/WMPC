import Link from 'next/link';

export type HeroAd = {
  eyebrow: string;
  heading: string;
  cta: string;
  href: string;
  gradient: string;
};

// Placeholder creatives until real ad campaigns are supplied.
export const DEFAULT_HERO_ADS: [HeroAd, HeroAd] = [
  {
    eyebrow: 'Sponsored',
    heading: 'Your brand here',
    cta: 'Advertise',
    href: '/products',
    gradient: 'from-primary-700 to-primary-950',
  },
  {
    eyebrow: 'Sponsored',
    heading: 'Reach more buyers',
    cta: 'Learn more',
    href: '/products',
    gradient: 'from-amber-500 to-orange-700',
  },
];

function AdCard({ ad }: { ad: HeroAd }) {
  return (
    <Link
      href={ad.href}
      className={`relative flex min-h-[96px] flex-1 flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br ${ad.gradient} p-4 text-white shadow-md transition hover:-translate-y-0.5`}
    >
      <span className="text-[9px] font-bold uppercase tracking-widest text-white/80">{ad.eyebrow}</span>
      <span className="mt-2 text-base font-black leading-tight">{ad.heading}</span>
      <span className="mt-3 w-fit rounded-md bg-white px-3 py-1.5 text-[10px] font-extrabold text-slate-900">{ad.cta}</span>
    </Link>
  );
}

/** Two ad banners side by side under the hero slider on sm+ screens, stacked on phones. */
export default function HeroAdBanners({ ads = DEFAULT_HERO_ADS }: { ads?: readonly HeroAd[] }) {
  const [top, bottom] = ads;
  return (
    <aside aria-label="Advertisements" className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:h-[clamp(96px,18vh,150px)]">
      {top && <AdCard ad={top} />}
      {bottom && <AdCard ad={bottom} />}
    </aside>
  );
}
