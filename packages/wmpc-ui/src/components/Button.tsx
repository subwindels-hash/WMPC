import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';
import { Spinner } from './Spinner';

/** Button variants map onto the WMPC design tokens (--wmpc-*). */
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_STYLE: Record<ButtonVariant, React.CSSProperties> = {
  primary: { backgroundColor: 'var(--wmpc-primary-600)', color: '#ffffff' },
  secondary: { backgroundColor: 'var(--wmpc-primary-100)', color: 'var(--wmpc-primary-800)' },
  outline: { backgroundColor: 'transparent', color: 'var(--wmpc-foreground)', border: '1px solid var(--wmpc-border)' },
  ghost: { backgroundColor: 'transparent', color: 'var(--wmpc-foreground)' },
  danger: { backgroundColor: 'var(--wmpc-danger)', color: '#ffffff' },
};

const SIZE_STYLE: Record<ButtonSize, React.CSSProperties> = {
  sm: { padding: '4px 10px', fontSize: 12, borderRadius: 6 },
  md: { padding: '8px 16px', fontSize: 14, borderRadius: 8 },
  lg: { padding: '12px 22px', fontSize: 16, borderRadius: 10 },
};

/**
 * Primary action button. Variants: primary/secondary/outline/ghost/danger.
 * Supports a `loading` state (inline spinner, disabled while active).
 */
export function Button({ variant = 'primary', size = 'md', loading = false, disabled, className, style, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cn('wmpc-button', className)}
      style={{
        fontFamily: 'var(--wmpc-font-sans)',
        fontWeight: 600,
        cursor: disabled || loading ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        transition: 'opacity 120ms ease',
        ...VARIANT_STYLE[variant],
        ...SIZE_STYLE[size],
        ...style,
      }}
      {...rest}
    >
      {loading ? <Spinner size="sm" /> : null}
      {children}
    </button>
  );
}
