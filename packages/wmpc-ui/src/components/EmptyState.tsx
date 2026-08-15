import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/**
 * Empty-state placeholder: optional icon, title, description and a single
 * call-to-action slot. Borderless by design — pair with a Card.
 */
export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn('wmpc-empty-state', className)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: 6,
        padding: '36px 20px',
        fontFamily: 'var(--wmpc-font-sans)',
        color: 'var(--wmpc-foreground)',
      }}
    >
      {icon ? <div style={{ fontSize: 34, opacity: 0.6, marginBottom: 4 }}>{icon}</div> : null}
      <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
      {description ? (
        <div style={{ fontSize: 13, opacity: 0.6, maxWidth: 360 }}>{description}</div>
      ) : null}
      {action ? <div style={{ marginTop: 10 }}>{action}</div> : null}
    </div>
  );
}
