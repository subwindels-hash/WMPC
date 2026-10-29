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
//
// Failure handling (opt-in): pass `fallbackSrc` and/or `fallback` and a
// missing, invalid or failing image never shows the browser's broken-image
// icon. The source is normalised first, then tried in a fixed, finite order:
//
//   1. the optimised image (next/image → /_next/image);
//   2. remote URLs only — the same URL loaded directly by the browser. The
//      optimizer fetches remote images server-side, so blocked egress, hotlink
//      protection or an upstream error fails there even when the browser
//      could load the image itself;
//   3. `fallbackSrc` — a local placeholder image, skipped if it is the URL
//      that already failed;
//   4. `fallback` — a non-network node (initials, icon) that cannot error.
//
// Each step runs at most once and an error event from a stale step is
// ignored, so a failing fallback can never re-trigger itself or loop. The
// sequence restarts only when `src`/`fallbackSrc` change. Without either
// prop SmartImage behaves exactly as before.
// ============================================================

import Image from 'next/image';
import { useCallback, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react';
import { canOptimizeImageSrc, isLocalImageUri, isRemoteImageSrc, normalizeImageSrc } from '@/lib/imageUrl';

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
  /** Local placeholder image used when `src` is missing, invalid or fails. */
  fallbackSrc?: string;
  /** Terminal non-network placeholder (initials, icon); never errors. */
  fallback?: ReactNode;
}

export interface ImageAttempt {
  src: string;
  unoptimized: boolean;
}

/** The finite, ordered list of sources the resilient path will try. */
export function buildImageAttempts(src: unknown, fallbackSrc?: unknown): ImageAttempt[] {
  const attempts: ImageAttempt[] = [];
  const primary = normalizeImageSrc(src);
  if (primary) {
    if (isLocalImageUri(primary)) {
      attempts.push({ src: primary, unoptimized: true });
    } else if (canOptimizeImageSrc(primary)) {
      attempts.push({ src: primary, unoptimized: false });
      if (isRemoteImageSrc(primary)) attempts.push({ src: primary, unoptimized: true });
    } else {
      // Outside images.remotePatterns (e.g. plain http on a public host) or
      // an SVG: next/image would throw or refuse to optimise — load directly.
      attempts.push({ src: primary, unoptimized: true });
    }
  }
  const backup = normalizeImageSrc(fallbackSrc);
  if (backup && backup !== primary) attempts.push({ src: backup, unoptimized: true });
  return attempts;
}

export default function SmartImage(props: SmartImageProps) {
  if (props.fallbackSrc !== undefined || props.fallback !== undefined) {
    const attempts = buildImageAttempts(props.src, props.fallbackSrc);
    // Remount (and so restart the sequence) only when the inputs change.
    const key = attempts.map((attempt) => `${attempt.unoptimized ? 'u' : 'o'}:${attempt.src}`).join('|') || 'none';
    return <ResilientImage key={key} attempts={attempts} {...props} />;
  }
  return <LegacySmartImage {...props} />;
}

function ResilientImage({
  attempts,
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
  fallback,
}: SmartImageProps & { attempts: ImageAttempt[] }) {
  const [step, setStep] = useState(0);
  const attempt = attempts[step];

  const handleError = useCallback((event: ImageEvent) => {
    // Advance only from the step that actually failed: next/image replays a
    // pre-hydration error once, and a late event from an earlier step must
    // not skip a step or restart the sequence.
    setStep((current) => (current === step ? current + 1 : current));
    onError?.(event);
  }, [onError, step]);

  const wrap = (content: ReactNode) => (
    bare ? content : <span className={wrapperClassName ?? 'relative block h-full w-full overflow-hidden'}>{content}</span>
  );

  if (!attempt) {
    // Terminal: no network request, nothing left that can fail.
    const placeholder = (
      <span
        className={fill ? 'absolute inset-0 flex items-center justify-center' : className}
        style={fill ? undefined : { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width, height, ...style }}
        {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
        data-image-fallback="placeholder"
      >
        {fallback ?? null}
      </span>
    );
    return fill ? wrap(placeholder) : placeholder;
  }

  const image = (
    <Image
      key={step}
      src={attempt.src}
      alt={alt}
      fill={fill}
      width={fill ? undefined : width}
      height={fill ? undefined : height}
      sizes={fill ? (sizes ?? '(max-width: 640px) 50vw, 128px') : sizes}
      unoptimized={attempt.unoptimized}
      className={className}
      style={style}
      loading={priority ? undefined : loading}
      priority={priority}
      decoding={decoding}
      onLoad={onLoad}
      onError={handleError}
      data-image-attempt={attempt.unoptimized ? 'direct' : 'optimized'}
    />
  );
  return fill ? wrap(image) : image;
}

function LegacySmartImage({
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
  if (isLocalImageUri(src)) {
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
