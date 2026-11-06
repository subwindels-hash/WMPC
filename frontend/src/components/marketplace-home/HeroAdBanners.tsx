import Image from 'next/image';
import Link from 'next/link';

export type HeroAd = {
  eyebrow: string;
  heading: string;
  cta: string;
  href: string;
  image: string;
  imageAlt?: string;
  gradient: string;
  ink?: 'dark' | 'light';
};

// Reusable sponsored cards: stacked beside a slider, or in a two-column row below it.
export const DEFAULT_HERO_ADS: [HeroAd, HeroAd] = [
  {
    eyebrow: 'Sponsored',
    heading: 'Your brand here',
    cta: 'Advertise',
    href: '/products',
    image: '/images/commerce-hero-deals.jpg',
    imageAlt: 'Featured tech, audio, smartwatch and footwear deals banner',
    gradient: 'from-[#C0C0C0]/95 via-[#A8B0BA]/65 to-transparent',
    ink: 'dark',
  },
  {
    eyebrow: 'Sponsored',
    heading: 'Reach more buyers',
    cta: 'Learn more',
    href: '/products',
    image: '/images/commerce-hero-fashion.jpg',
    imageAlt: 'Featured fashion, handbag, beauty and accessories banner',
    gradient: 'from-slate-950/90 via-slate-900/65 to-transparent',
  },
];

function AdCard({ ad, layout }: { ad: HeroAd; layout: 'stack' | 'row' }) {
  const silver = ad.ink === 'dark';
  return (
    <Link
      href={ad.href}
      className={`group relative flex h-full w-full flex-col justify-between overflow-hidden rounded-xl ${silver ? 'border border-[#9CA3AF] wmpc-metallic-silver text-[#1F2937]' : 'bg-slate-900 text-white'} shadow-md transition hover:-translate-y-0.5 hover:shadow-lg ${layout === 'stack' ? 'min-h-[150px] p-4 sm:min-h-[164px] md:min-h-0 md:flex-1' : 'min-h-[120px] p-3 sm:min-h-[132px]'}`}
    >
      <Image
        src={ad.image}
        alt={ad.imageAlt || ad.heading}
        fill
        sizes={layout === 'stack' ? '(max-width: 640px) 100vw, (max-width: 768px) 50vw, 360px' : '(max-width: 639px) 100vw, 50vw'}
        className="object-cover object-right transition duration-500 group-hover:scale-105 motion-reduce:transition-none"
      />
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-r ${ad.gradient}`}
      />
      <div className={`relative z-10 flex h-full max-w-[68%] flex-col justify-between ${layout === 'row' ? 'gap-1.5' : ''}`}>
        <div>
          <span className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest backdrop-blur-sm ${silver ? 'bg-white/75 text-[#1F2937] ring-1 ring-slate-400/60' : 'bg-white/15 text-white'}`}>
            {ad.eyebrow}
          </span>
          <span className={`mt-1 block font-black leading-tight drop-shadow ${layout === 'row' ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} ${silver ? 'text-[#1F2937]' : 'text-white'}`}>
            {ad.heading}
          </span>
        </div>
        <span className={`w-fit rounded-md bg-white px-2.5 py-1 text-[10px] font-extrabold text-slate-900 shadow-sm transition group-hover:bg-[#E5E7EB] ${layout === 'row' ? '' : 'mt-2 px-3'}`}>
          {ad.cta}
        </span>
      </div>
    </Link>
  );
}

/**
 * Two reusable image ad banners. `stack` preserves the original side-column
 * presentation and lets the slider's grid row own its height. `row` places the
 * cards side by side below the homepage's category + slider composition.
 */
export default function HeroAdBanners({ ads = DEFAULT_HERO_ADS, layout = 'stack' }: { ads?: readonly HeroAd[]; layout?: 'stack' | 'row' }) {
  const [top, bottom] = ads;
  return (
    <aside
      aria-label="Advertisements"
      className={`grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 ${layout === 'stack' ? 'md:flex md:h-full md:min-h-0 md:flex-col' : ''}`}
    >
      {top && <AdCard ad={top} layout={layout} />}
      {bottom && <AdCard ad={bottom} layout={layout} />}
    </aside>
  );
}
