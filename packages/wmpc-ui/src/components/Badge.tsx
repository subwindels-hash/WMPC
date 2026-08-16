import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export type BadgeVariant = 'neutral' | 'primary' | 'accent' | 'success' | 'danger' | 'warning' | 'info';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  children: ReactNode;
}

const VARIANT_STYLE: Record<BadgeVariant, React.CSSProperties> = {
  neutral: { backgroundColor: 'var(--wmpc-border)', color: 'var(--wmpc-foreground)' },
  primary: { backgroundColor: 'var(--wmpc-primary-100)', color: 'var(--wmpc-primary-800)' },
  accent: { backgroundColor: 'var(--wmpc-accent-100)', color: 'var(--wmpc-accent-800)' },
  success: { backgroundColor: 'var(--wmpc-success-100)', color: 'var(--wmpc-success-800)' },
  danger: { backgroundColor: 'var(--wmpc-danger-100)', color: 'var(--wmpc-danger-800)' },
  warning: { backgroundColor: 'var(--wmpc-warning-100)', color: 'var(--wmpc-warning-800)' },
  info: { backgroundColor: 'var(--wmpc-info-100)', color: 'var(--wmpc-info-800)' },
};

/**
 * Small status label. Variants use the semantic palettes (100-step tinted
 * background + 800-step text) so they stay readable in light and dark mode.
 */
export function Badge({ variant = 'neutral', className, style, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn('wmpc-badge', className)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 10px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        fontFamily: 'var(--wmpc-font-sans)',
        lineHeight: 1.6,
        ...VARIANT_STYLE[variant],
        ...style,
      }}
      {...rest}
    >
      {children}
    </span>
  );
}
