import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Card heading (ReactNode; distinct from the HTML title attribute). */
  heading?: ReactNode;
  description?: ReactNode;
  /** Rendered at the bottom of the card (actions, links, pagination…). */
  footer?: ReactNode;
  /** Subtle hover elevation (for clickable/list cards). */
  hoverable?: boolean;
  children: ReactNode;
}

/**
 * Surface container with heading/description/footer slots. Background and
 * borders come from the semantic --wmpc-background / --wmpc-border tokens.
 */
export function Card({ heading, description, footer, hoverable = false, className, style, children, ...rest }: CardProps) {
  return (
    <div
      className={cn('wmpc-card', className)}
      style={{
        backgroundColor: 'var(--wmpc-background)',
        color: 'var(--wmpc-foreground)',
        border: '1px solid var(--wmpc-border)',
        borderRadius: 12,
        padding: 20,
        fontFamily: 'var(--wmpc-font-sans)',
        transition: 'box-shadow 150ms ease, border-color 150ms ease',
        ...(hoverable
          ? { boxShadow: '0 2px 10px rgba(15, 23, 42, 0.06)', cursor: 'pointer' }
          : {}),
        ...style,
      }}
      {...rest}
    >
      {heading ? <div style={{ fontWeight: 700, fontSize: 16, marginBottom: description ? 2 : 12 }}>{heading}</div> : null}
      {description ? (
        <div style={{ color: 'var(--wmpc-foreground)', opacity: 0.65, fontSize: 13, marginBottom: 12 }}>{description}</div>
      ) : null}
      {children}
      {footer ? (
        <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--wmpc-border)' }}>{footer}</div>
      ) : null}
    </div>
  );
}
