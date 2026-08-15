import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  error?: string;
  hint?: ReactNode;
}

/**
 * Text input with optional label, error and hint. Error state uses the
 * --wmpc-danger semantic token for the border and message.
 */
export function Input({ label, error, hint, className, style, id, ...rest }: InputProps) {
  const inputId = id ?? rest.name;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontFamily: 'var(--wmpc-font-sans)' }}>
      {label ? (
        <label htmlFor={inputId} style={{ fontSize: 13, fontWeight: 600 }}>
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        className={cn('wmpc-input', className)}
        style={{
          padding: '8px 12px',
          borderRadius: 8,
          fontSize: 14,
          color: 'var(--wmpc-foreground)',
          backgroundColor: 'var(--wmpc-background)',
          border: `1px solid ${error ? 'var(--wmpc-danger)' : 'var(--wmpc-border)'}`,
          outline: 'none',
          ...style,
        }}
        {...rest}
      />
      {error ? (
        <span style={{ color: 'var(--wmpc-danger)', fontSize: 12 }}>{error}</span>
      ) : hint ? (
        <span style={{ color: 'var(--wmpc-foreground)', opacity: 0.6, fontSize: 12 }}>{hint}</span>
      ) : null}
    </div>
  );
}
