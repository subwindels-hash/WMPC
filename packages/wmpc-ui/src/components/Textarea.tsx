import type { TextareaHTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  error?: string;
}

/**
 * Multi-line text input with label/error support.
 */
export function Textarea({ label, error, className, style, id, rows = 4, ...rest }: TextareaProps) {
  const textareaId = id ?? rest.name;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontFamily: 'var(--wmpc-font-sans)' }}>
      {label ? (
        <label htmlFor={textareaId} style={{ fontSize: 13, fontWeight: 600 }}>
          {label}
        </label>
      ) : null}
      <textarea
        id={textareaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        className={cn('wmpc-textarea', className)}
        style={{
          padding: '8px 12px',
          borderRadius: 8,
          fontSize: 14,
          resize: 'vertical',
          color: 'var(--wmpc-foreground)',
          backgroundColor: 'var(--wmpc-background)',
          border: `1px solid ${error ? 'var(--wmpc-danger)' : 'var(--wmpc-border)'}`,
          outline: 'none',
          ...style,
        }}
        {...rest}
      />
      {error ? <span style={{ color: 'var(--wmpc-danger)', fontSize: 12 }}>{error}</span> : null}
    </div>
  );
}
