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

// Image ad banners fitted to the two stacked slots beside the hero slider (360×164 on xl, 320×164 on lg, 280×154 on md).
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

function AdCard({ ad }: { ad: HeroAd }) {
  const silver = ad.ink === 'dark';
  return (
    <Link
      href={ad.href}
      className={`group relative flex h-full min-h-[150px] w-full flex-col justify-between overflow-hidden rounded-xl ${silver ? 'border border-[#9CA3AF] wmpc-metallic-silver text-[#1F2937]' : 'bg-slate-900 text-white'} p-4 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg sm:min-h-[164px] md:min-h-0 md:flex-1`}
    >
      <Image
        src={ad.image}
        alt={ad.imageAlt || ad.heading}
        fill
        sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 360px"
        className="object-cover object-right transition duration-500 group-hover:scale-105"
      />
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-r ${ad.gradient}`}
      />
      <div className="relative z-10 flex h-full max-w-[68%] flex-col justify-between">
        <div>
          <span className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest backdrop-blur-sm ${silver ? 'bg-white/75 text-[#1F2937] ring-1 ring-slate-400/60' : 'bg-white/15 text-white'}`}>
            {ad.eyebrow}
          </span>
          <span className={`mt-1.5 block text-sm font-black leading-tight drop-shadow sm:text-base ${silver ? 'text-[#1F2937]' : 'text-white'}`}>
            {ad.heading}
          </span>
        </div>
        <span className="mt-2 w-fit rounded-md bg-white px-3 py-1 text-[10px] font-extrabold text-slate-900 shadow-sm transition group-hover:bg-[#E5E7EB]">
          {ad.cta}
        </span>
      </div>
    </Link>
  );
}

/**
 * Two stacked image ad banners beside the hero slider.
 *
 * Height is owned by the slider, never by this column: from md up the wrapper
 * stretches both grid cells to one row height (`md:items-stretch`), so the two
 * banners always fill exactly the slider height instead of leaving dead space
 * under a fixed-height box.
 */
export default function HeroAdBanners({ ads = DEFAULT_HERO_ADS }: { ads?: readonly HeroAd[] }) {
  const [top, bottom] = ads;
  return (
    <aside
      aria-label="Advertisements"
      className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 md:flex md:h-full md:min-h-0 md:flex-col"
    >
      {top && <AdCard ad={top} />}
      {bottom && <AdCard ad={bottom} />}
    </aside>
  );
}
