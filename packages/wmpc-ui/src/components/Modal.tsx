import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Overlay dialog. Fixed-position backdrop + centered panel built on the
 * semantic tokens; Escape closes; scroll is locked while open.
 */
export function Modal({ open, onClose, title, footer, children, className }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={cn('wmpc-modal', className)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        padding: 20,
        fontFamily: 'var(--wmpc-font-sans)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--wmpc-background)',
          color: 'var(--wmpc-foreground)',
          border: '1px solid var(--wmpc-border)',
          borderRadius: 14,
          padding: 20,
          width: '100%',
          maxWidth: 520,
          maxHeight: '85vh',
          overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.25)',
        }}
      >
        {title ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 14,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 17 }}>{title}</div>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: 18,
                color: 'var(--wmpc-foreground)',
                opacity: 0.6,
              }}
            >
              ✕
            </button>
          </div>
        ) : null}
        {children}
        {footer ? (
          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--wmpc-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
