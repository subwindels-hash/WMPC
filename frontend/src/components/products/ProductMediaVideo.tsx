'use client';

import type { ReactElement } from 'react';

// ============================================================
// The one place a vendor-uploaded product video is rendered. The
// gallery frame and the full-size viewer both use it, so its
// controls, its accessible name and its single accepted
// accessibility exception exist exactly once instead of being
// duplicated per surface (see "Accepted exceptions" in
// docs/ops/accessibility-runbook.md).
// ============================================================

export interface ProductMediaVideoProps {
  src: string;
  /** Product name — the video is announced as "<product> video". */
  alt: string;
  /** Fit the surrounding frame; defaults to the viewer's centred contain. */
  className?: string;
  testId?: string;
}

export default function ProductMediaVideo({
  src,
  alt,
  className = 'max-h-full max-w-full bg-black object-contain',
  testId,
}: ProductMediaVideoProps): ReactElement {
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- vendor-uploaded product videos arrive with no caption track. The gap is recorded in docs/ops/accessibility-runbook.md rather than hidden behind an empty track, which would falsely claim captions exist.
    <video
      key={src}
      src={src}
      controls
      playsInline
      preload="metadata"
      aria-label={`${alt} video`}
      className={className}
      data-testid={testId}
    />
  );
}
