'use client';

import SmartImage from '@/components/ui/SmartImage';
import { nameInitials } from '@/lib/imageUrl';

// ============================================================
// VendorAvatar — a vendor's logo, or a consistent initials avatar.
//
// The single default for vendors without an uploaded logo AND for logos that
// are invalid or fail to load: the same initials circle the homepage already
// uses for vendors without a logo, never a broken-image icon. The box
// (size, colours, border, text size) comes from `className`; the initials
// inherit its text styles.
// ============================================================

export interface VendorAvatarProps {
  name: string | null | undefined;
  logoUrl?: string | null;
  /** Rendered size in px — the optimizer `sizes` hint. */
  size?: number;
  /** Box classes: size, background, border, text colour/size. */
  className?: string;
  /** Alt text; defaults to "<name> logo". Pass "" when the name is shown beside it. */
  alt?: string;
}

export default function VendorAvatar({ name, logoUrl, size = 32, className = '', alt }: VendorAvatarProps) {
  const label = name?.trim() || 'WMPC Vendor';
  return (
    <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`} data-vendor-avatar="">
      <SmartImage
        src={logoUrl ?? ''}
        alt={alt ?? `${label} logo`}
        bare
        sizes={`${size}px`}
        className="object-cover"
        fallback={<span aria-hidden="true">{nameInitials(label)}</span>}
      />
    </span>
  );
}
