import { useCallback, useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../cn';

/** Elements that can hold keyboard focus inside the dialog. */
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
 *
 * Accessibility, all of which was missing and none of which `aria-modal`
 * provides on its own:
 *
 *  - The dialog is NAMED via aria-labelledby, so it is announced as
 *    "<title> dialog" rather than an anonymous "dialog".
 *  - Focus MOVES into the dialog when it opens — onto the panel, so the
 *    dialog's name and content are announced rather than the Close button
 *    that happens to come first in DOM order. Without this the keyboard user
 *    stays on the trigger behind the overlay and has to tab through the whole
 *    page to reach content that visually replaced it.
 *  - Focus is TRAPPED: Tab and Shift+Tab cycle within the dialog.
 *    `aria-modal` only tells assistive technology to ignore the background;
 *    it does not stop the browser tabbing into it, so without a trap a
 *    keyboard user silently ends up interacting with the page behind.
 *  - Focus is RESTORED to whatever opened the dialog on close, so the user
 *    resumes where they were instead of at the top of the document.
 */
export function Modal({ open, onClose, title, footer, children, className }: ModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const titleId = useId();

  // Visibility is filtered by attributes rather than by layout. `offsetParent`
  // is the usual trick, but it is always null without a layout engine, which
  // would empty this list in any jsdom-based test and quietly disable the
  // focus trap exactly where it is being verified.
  const focusable = useCallback(
    () =>
      Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
        (el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true' && !el.closest('[hidden]'),
      ),
    [],
  );

  useEffect(() => {
    if (!open) return;

    previouslyFocused.current = document.activeElement as HTMLElement | null;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;

      const items = focusable();
      if (items.length === 0) {
        // Nothing focusable inside: keep focus on the panel rather than
        // letting Tab escape to the page behind the overlay.
        e.preventDefault();
        panelRef.current?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey && (active === first || active === panelRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      } else if (active && panelRef.current && !panelRef.current.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus the panel itself rather than its first control. In DOM order the
    // first control is the Close button, so focusing it would announce
    // "Close" as the user's entry point into the dialog and put a destructive
    // action under the next Enter press. Focusing the panel announces the
    // dialog's name and content, and Tab then walks the controls in order.
    panelRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      // Restore focus to the trigger, if it is still in the document.
      const target = previouslyFocused.current;
      if (target && document.contains(target)) target.focus();
    };
  }, [open, onClose, focusable]);

  if (!open) return null;

  return (
    <div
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
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        // Named by its title when it has one; otherwise the generic label
        // still beats an unnamed dialog.
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : 'Dialog'}
        tabIndex={-1}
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
            <h2 id={titleId} style={{ fontWeight: 700, fontSize: 17, margin: 0 }}>
              {title}
            </h2>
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
