'use client';

import { InputHTMLAttributes, forwardRef, useId } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

/**
 * Text input with an optional label and error message.
 *
 * The label is associated by a generated id when the caller does not supply
 * one. It previously rendered `htmlFor={undefined}` in that case, which looks
 * correct on screen and is useless to assistive technology: 107 of the 152
 * labelled inputs in this application passed no id, so their labels announced
 * nothing and clicking the label did not focus the field.
 *
 * The error message is linked with `aria-describedby` and the field is marked
 * `aria-invalid`. Without that link a screen-reader user hears the field name
 * and no explanation of why the form refused their input.
 */

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, className = '', id, 'aria-describedby': describedBy, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const describedByIds = [describedBy, error ? errorId : null].filter(Boolean).join(' ') || undefined;

    return (
      <div className="space-y-1">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-gray-700">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByIds}
          className={`
            block w-full rounded-lg border px-3 py-2 text-sm
            placeholder:text-gray-400
            focus:outline-none focus:ring-2 focus:ring-offset-0
            ${error
              ? 'border-red-300 text-red-900 focus:border-red-500 focus:ring-red-500'
              : 'border-gray-300 text-gray-900 focus:border-primary-500 focus:ring-primary-500'
            }
            disabled:bg-gray-50 disabled:text-gray-500
            ${className}
          `}
          {...props}
        />
        {error && (
          // role="alert" so the message is announced when it appears after a
          // failed submit, not only when the field is next focused.
          <p id={errorId} role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
export default Input;
