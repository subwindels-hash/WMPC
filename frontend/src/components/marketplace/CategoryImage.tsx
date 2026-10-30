'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

/**
 * The one way the storefront renders category artwork.
 *
 * Every department and subcategory has its own photograph in
 * `public/images/categories/...`; child categories are served the nearest
 * ancestor's image by the API, so `src` is never empty. This component still
 * defends the three ways a tile can look broken: the file hasn't arrived yet
 * (skeleton, no layout shift), the file is missing or the CDN is down
 * (branded fallback, announced to screen readers as the category name), and a
 * late prop change (state resets on `src`).
 *
 * Images are fixed-aspect crops produced by `backend/scripts/build-category-images.mts`
 * (800×600 cards, 1440×540 banners), so `object-cover` never stretches or
 * letterboxes them, and the Next.js optimizer negotiates AVIF → WebP with a
 * 24h cache — no surface hand-rolls its own <img>.
 */
export const CATEGORY_IMAGE_FALLBACK = '/images/marketplace-fallback.png';

export interface CategoryImageProps {
  src?: string | null;
  alt: string;
  /** Tailwind sizing classes for the wrapper, e.g. 'aspect-[4/3] w-full rounded-xl'. */
  className?: string;
  /** Circle crops for rails and the mobile scroller. */
  shape?: 'tile' | 'circle' | 'banner';
  sizes?: string;
  priority?: boolean;
  /** Hide the pulse skeleton (e.g. inside an already-suspended server component). */
  eager?: boolean;
}

export default function CategoryImage({
  src,
  alt,
  className = '',
  shape = 'tile',
  sizes,
  priority = false,
  eager = false,
}: CategoryImageProps) {
  const initial = src && src.trim() ? src.trim() : CATEGORY_IMAGE_FALLBACK;
  const [currentSrc, setCurrentSrc] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCurrentSrc(src && src.trim() ? src.trim() : CATEGORY_IMAGE_FALLBACK);
    setLoaded(false);
    setFailed(false);
  }, [src]);

  const shapeClass = shape === 'circle' ? 'rounded-full' : shape === 'banner' ? 'rounded-xl' : 'rounded-[14px]';
  const defaultSizes =
    shape === 'banner'
      ? '(max-width: 768px) 100vw, (max-width: 1280px) 70vw, 1100px'
      : shape === 'circle'
        ? '64px'
        : '(max-width: 640px) 45vw, (max-width: 1280px) 25vw, 300px';

  function handleError() {
    if (!failed && currentSrc !== CATEGORY_IMAGE_FALLBACK) {
      setFailed(true);
      setCurrentSrc(CATEGORY_IMAGE_FALLBACK);
    }
    setLoaded(true);
  }

  return (
    <div className={`relative overflow-hidden bg-[#F3F4F6] ${shapeClass} ${className}`} data-testid="category-image">
      {!loaded && !eager && (
        <div aria-hidden="true" className={`absolute inset-0 animate-pulse bg-slate-100 motion-reduce:animate-none ${shapeClass}`} />
      )}
      <Image
        src={currentSrc}
        alt={alt}
        fill
        sizes={sizes ?? defaultSizes}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={handleError}
        className={`object-cover transition-opacity duration-300 motion-reduce:transition-none ${shapeClass} ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
