import { useId } from 'react';
import type { SelectHTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: ReactNode;
  error?: string;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
}

/**
 * Select dropdown with label/error support, styled with the semantic tokens.
 */
export function Select({ label, error, options, placeholder, className, style, id, 'aria-describedby': describedBy, ...rest }: SelectProps) {
  const generatedId = useId();
  // See Input: falling back to `name` alone leaves htmlFor undefined.
  const selectId = id ?? rest.name ?? generatedId;
  const errorId = `${selectId}-error`;
  const describedByIds = [describedBy, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontFamily: 'var(--wmpc-font-sans)' }}>
      {label ? (
        <label htmlFor={selectId} style={{ fontSize: 13, fontWeight: 600 }}>
          {label}
        </label>
      ) : null}
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedByIds}
        className={cn('wmpc-select', className)}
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
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error ? (
        <span id={errorId} role="alert" style={{ color: 'var(--wmpc-danger)', fontSize: 12 }}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
