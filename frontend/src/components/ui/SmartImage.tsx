'use client';

// ============================================================
// SmartImage — optimizer-safe image with transparent local-URI fallback.
//
// Drop-in replacement for the raw <img> tags used inside fixed-size
// containers. Remote/absolute URLs go through next/image (AVIF/WebP
// negotiation, responsive srcset via `sizes`, 24h optimizer cache), while
// blob:/data: URIs — upload previews, QR codes, inline CMS content — cannot
// be processed by the optimizer and fall back to a plain img with identical
// props, so callers never branch on the URL scheme.
//
// Geometry: the default fill mode renders a positioned wrapper that stretches
// to the same sized parent the raw img's h-full/w-full already referenced,
// so call sites need no parent edits and layout is unchanged (zero CLS).
// Pass `bare` when the caller already provides the positioned box and wants
// the image rendered directly (e.g. absolute inset-0 story covers), or use
// explicit width/height for intrinsic sizing.
// ============================================================

import Image from 'next/image';
import type { CSSProperties, SyntheticEvent } from 'react';

type ImageEvent = SyntheticEvent<HTMLImageElement, Event>;

export interface SmartImageProps {
  src: string;
  alt: string;
  /** fill (default) stretches to a sized parent via an internal wrapper. */
  fill?: boolean;
  /** Render the image directly with fill instead of the internal wrapper. */
  bare?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  className?: string;
  /** Classes for the fill wrapper — use for fixed-height images whose
   *  parent has no intrinsic height (e.g. h-32 w-full cards). */
  wrapperClassName?: string;
  style?: CSSProperties;
  loading?: 'lazy' | 'eager';
  priority?: boolean;
  decoding?: 'async' | 'auto' | 'sync';
  onLoad?: (event: ImageEvent) => void;
  onError?: (event: ImageEvent) => void;
}

function isLocalUri(src: string): boolean {
  return src.startsWith('blob:') || src.startsWith('data:');
}

export default function SmartImage({
  src,
  alt,
  fill = true,
  bare = false,
  width,
  height,
  sizes,
  className,
  wrapperClassName,
  style,
  loading = 'lazy',
  priority = false,
  decoding = 'async',
  onLoad,
  onError,
}: SmartImageProps) {
  const resolvedSizes = sizes ?? '(max-width: 640px) 50vw, 128px';

  // The image optimizer cannot fetch object/data URIs; a plain img keeps
  // upload previews and inline graphics working unchanged.
  if (isLocalUri(src)) {
    // eslint-disable-next-line @next/next/no-img-element
    const localImg = (
      <img
        src={src}
        alt={alt}
        width={!fill ? width : undefined}
        height={!fill ? height : undefined}
        loading={loading}
        decoding={decoding}
        className={className}
        style={style}
        onLoad={onLoad}
        onError={onError}
      />
    );
    if (!fill || bare) return localImg;
    return (
      <span className={wrapperClassName ?? 'relative block h-full w-full overflow-hidden'}>
        {localImg}
      </span>
    );
  }

  // Intrinsic-size mode (explicit width/height, no fill).
  if (!fill) {
    return (
      <Image
        src={src}
        alt={alt}
        fill={false}
        width={width}
        height={height}
        className={className}
        style={style}
        loading={loading}
        priority={priority}
        decoding={decoding}
        onLoad={onLoad}
        onError={onError}
      />
    );
  }

  const image = (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={resolvedSizes}
      className={className}
      style={style}
      loading={loading}
      priority={priority}
      decoding={decoding}
      onLoad={onLoad}
      onError={onError}
    />
  );

  if (bare) return image;
  return (
    <span className={wrapperClassName ?? 'relative block h-full w-full overflow-hidden'}>
      {image}
    </span>
  );
}
