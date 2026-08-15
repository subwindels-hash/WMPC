import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  /** Signed delta, e.g. "+12.4%" — rendered with a success/danger tint. */
  delta?: string;
  hint?: ReactNode;
  className?: string;
}

/**
 * KPI tile: label + big value + optional signed delta (positive → success
 * token, negative → danger token) + hint.
 */
export function StatCard({ label, value, delta, hint, className }: StatCardProps) {
  const positive = delta != null && delta.startsWith('+');
  const negative = delta != null && delta.startsWith('-');
  return (
    <div
      className={cn('wmpc-stat-card', className)}
      style={{
        backgroundColor: 'var(--wmpc-background)',
        color: 'var(--wmpc-foreground)',
        border: '1px solid var(--wmpc-border)',
        borderRadius: 12,
        padding: 16,
        fontFamily: 'var(--wmpc-font-sans)',
      }}
    >
      <div style={{ fontSize: 12, opacity: 0.65, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, margin: '4px 0' }}>{value}</div>
      {delta ? (
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: negative
              ? 'var(--wmpc-danger)'
              : positive
                ? 'var(--wmpc-success)'
                : 'var(--wmpc-foreground)',
          }}
        >
          {delta}
        </div>
      ) : null}
      {hint ? <div style={{ fontSize: 12, opacity: 0.55, marginTop: 2 }}>{hint}</div> : null}
    </div>
  );
}
