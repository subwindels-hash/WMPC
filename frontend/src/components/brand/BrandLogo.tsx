import Image from 'next/image';
import Link from 'next/link';

/**
 * Official WINDELS Marketplace Community logo.
 *
 * The approved lockup is a horizontal banner (shopping trolley + WINDELS
 * wordmark + "MarketPlace Community"), so every surface renders the same
 * artwork instead of a hand-built "WW" placeholder. The source file keeps its
 * transparent rounded corners and brand-orange field, which means it reads
 * correctly on the white theme headers and on the dark global menu/footers.
 */
export const BRAND_LOGO = {
  src: '/brand/windels-logo.png',
  width: 1200,
  height: 281,
  alt: 'WINDELS Marketplace Community',
} as const;

/**
 * The logo artwork on its own — use inside a Link or a custom brand block.
 * Size it with height utilities (e.g. `h-9 sm:h-10`); the 1200:281 aspect
 * ratio is preserved by `w-auto`.
 */
export function BrandLockup({
  className = 'h-9',
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={BRAND_LOGO.src}
      alt={BRAND_LOGO.alt}
      width={BRAND_LOGO.width}
      height={BRAND_LOGO.height}
      priority={priority}
      className={`w-auto shrink-0 ${className}`}
    />
  );
}

export default function BrandLogo({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href="/"
      aria-label="Windels Marketplace Community home"
      className={`flex shrink-0 items-center gap-2 ${className}`}
    >
      <BrandLockup
        className={compact ? 'h-7 sm:h-7' : 'h-9 sm:h-10'}
        priority={!compact}
      />
    </Link>
  );
}
