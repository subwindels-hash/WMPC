import type { CSSProperties } from 'react';
import { cn } from '../cn';

export type SkeletonVariant = 'line' | 'circle' | 'block';

export interface SkeletonProps {
  variant?: SkeletonVariant;
  width?: number | string;
  height?: number | string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Loading placeholder. Line renders a full-width text-height bar; circle a
 * disc; block a filled rectangle. Background uses --wmpc-border.
 */
export function Skeleton({ variant = 'line', width, height, className, style }: SkeletonProps) {
  const base: CSSProperties = {
    backgroundColor: 'var(--wmpc-border)',
    borderRadius: variant === 'circle' ? '50%' : 6,
    width: width ?? (variant === 'line' ? '100%' : undefined),
    height: height ?? (variant === 'circle' ? 40 : variant === 'line' ? 14 : 80),
    display: 'block',
    ...style,
  };
  return <span className={cn('wmpc-skeleton', className)} style={base} />;
}
