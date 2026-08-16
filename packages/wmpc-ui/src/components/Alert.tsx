import type { ReactNode } from 'react';
import { cn } from '../cn';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger' | 'primary';

export interface AlertProps {
  variant?: AlertVariant;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}

const VARIANT: Record<AlertVariant, { bg: string; fg: string; icon: string }> = {
  info: { bg: 'var(--wmpc-info-100)', fg: 'var(--wmpc-info-800)', icon: 'ℹ' },
  success: { bg: 'var(--wmpc-success-100)', fg: 'var(--wmpc-success-800)', icon: '✓' },
  warning: { bg: 'var(--wmpc-warning-100)', fg: 'var(--wmpc-warning-800)', icon: '⚠' },
  danger: { bg: 'var(--wmpc-danger-100)', fg: 'var(--wmpc-danger-800)', icon: '✕' },
  primary: { bg: 'var(--wmpc-primary-100)', fg: 'var(--wmpc-primary-800)', icon: '●' },
};

/**
 * Status message box. Variants map to the semantic status tokens
 * (100-step background + 800-step text for readable contrast).
 */
export function Alert({ variant = 'info', title, children, className }: AlertProps) {
  const v = VARIANT[variant];
  return (
    <div
      role="alert"
      className={cn('wmpc-alert', className)}
      style={{
        display: 'flex',
        gap: 10,
        padding: '10px 14px',
        borderRadius: 10,
        backgroundColor: v.bg,
        color: v.fg,
        fontFamily: 'var(--wmpc-font-sans)',
        fontSize: 13,
      }}
    >
      <span aria-hidden style={{ fontWeight: 700 }}>{v.icon}</span>
      <div>
        {title ? <div style={{ fontWeight: 700, marginBottom: 2 }}>{title}</div> : null}
        <div style={{ opacity: 0.9 }}>{children}</div>
      </div>
    </div>
  );
}
