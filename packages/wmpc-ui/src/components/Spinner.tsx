import { cn } from '../cn';

export type SpinnerSize = 'sm' | 'md' | 'lg';

export interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
}

const SIZE: Record<SpinnerSize, number> = { sm: 14, md: 22, lg: 34 };

/**
 * Inline loading spinner (CSS border animation). Accent ring uses the
 * --wmpc-primary-600 token; the track uses --wmpc-border.
 */
export function Spinner({ size = 'md', className }: SpinnerProps) {
  const px = SIZE[size];
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn('wmpc-spinner', className)}
      style={{
        display: 'inline-block',
        width: px,
        height: px,
        borderRadius: '50%',
        border: `2px solid var(--wmpc-border)`,
        borderTopColor: 'var(--wmpc-primary-600)',
        animation: 'wmpc-spin 700ms linear infinite',
      }}
    />
  );
}
