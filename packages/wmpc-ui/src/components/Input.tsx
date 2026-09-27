import { useId } from 'react';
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
 *
 * The label is associated by a generated id when neither `id` nor `name` is
 * supplied. Falling back to `name` alone silently produced `htmlFor=undefined`,
 * which renders a label that looks right and announces nothing.
 *
 * Error and hint text are linked with `aria-describedby`: a message that is
 * only visible is a message that excludes screen-reader users, who are exactly
 * the people least able to guess what the form objected to.
 */
export function Input({ label, error, hint, className, style, id, 'aria-describedby': describedBy, ...rest }: InputProps) {
  const generatedId = useId();
  const inputId = id ?? rest.name ?? generatedId;
  const messageId = `${inputId}-message`;
  const hasMessage = Boolean(error || hint);
  const describedByIds = [describedBy, hasMessage ? messageId : null].filter(Boolean).join(' ') || undefined;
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
        aria-describedby={describedByIds}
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
        <span id={messageId} role="alert" style={{ color: 'var(--wmpc-danger)', fontSize: 12 }}>
          {error}
        </span>
      ) : hint ? (
        <span id={messageId} style={{ color: 'var(--wmpc-foreground)', opacity: 0.6, fontSize: 12 }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}
