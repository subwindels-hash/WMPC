import type { ReactNode, Ref } from 'react';
import { BrandLockup } from '@/components/brand/BrandLogo';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';

/**
 * Shared header for every menu panel: mobile drawers, the bottom-nav sheet, the
 * top "Site menu" mega panel, the cart drawer and the footer's language and
 * currency popover.
 *
 * The lockup sits in the centre track of a
 * `[minmax(0,1fr)_auto_minmax(0,1fr)]` grid. That is what makes the centring
 * exact: `justify-between` only centres the middle item when its neighbours
 * happen to be the same size, so a longer label or a wider close chip used to
 * drag the mark off-centre. Equal 1fr side tracks put it on the true centre
 * line at any drawer width, and the label truncates inside its own track
 * instead of colliding with the artwork.
 *
 * The close button is the only focusable control in the header (the lockup is
 * artwork, not a link), which keeps it the first tab stop inside the panel.
 */
export default function MenuHeader({
  title,
  subtitle,
  onClose,
  closeLabel = 'Close menu',
  brand,
  tone = 'sheet',
  closeRef,
}: {
  /** Optional label, rendered at the left so it never collides with the mark. */
  title?: string;
  /** Optional second line under the label (e.g. the cart's item count). */
  subtitle?: string;
  onClose: () => void;
  closeLabel?: string;
  /** Which mark sits in the centre. Defaults to the WMPC lockup. */
  brand?: ReactNode;
  /**
   * Which surface the header sits on:
   * - `sheet`  the mobile drawers' #131A22 bar;
   * - `panel`  the top mega menu's #37475A band;
   * - `light`  white panels (cart drawer, language & currency, bell menu).
   *
   * A variant rather than loose class names, so two competing
   * background/padding utilities can never end up on one element with the
   * winner decided by stylesheet order.
   */
  tone?: 'sheet' | 'panel' | 'light';
  /** Lets the host panel move focus to the close control when it opens. */
  closeRef?: Ref<HTMLButtonElement>;
}) {
  const surface = {
    sheet: 'border-b border-[#3a4553] bg-[#131A22] px-4 py-2.5 text-white',
    panel: 'border-b border-[#3a4553] bg-[#37475A] px-5 py-3 text-white',
    light: 'border-b border-slate-200 bg-white px-3 py-2 text-slate-900',
  }[tone];
  const labelTone =
    tone === 'light'
      ? 'text-slate-500'
      : 'text-[#DDDDDD]';
  const closeTone =
    tone === 'light'
      ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      : 'bg-[#37475A] text-white hover:bg-[#485769]';

  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 ${surface}`}
    >
      {/* Left track: the label, truncating rather than pushing anything. */}
      {title ? (
        <span className="min-w-0">
          <span
            className={`block truncate text-[11px] font-bold uppercase tracking-[0.18em] ${labelTone}`}
          >
            {title}
          </span>
          {subtitle ? (
            <span className={`block truncate text-[10px] ${tone === 'light' ? 'text-slate-400' : 'text-[#999999]'}`}>
              {subtitle}
            </span>
          ) : null}
        </span>
      ) : (
        <span aria-hidden="true" />
      )}

      {/* Centre track: `auto`-sized between two equal 1fr tracks, so the mark
          sits on the exact horizontal centre at any header width — the label
          and the close button cannot move it. */}
      <div className="flex items-center justify-center" data-testid="menu-header-brand">
        {brand ?? <BrandLockup className="h-6" />}
      </div>

      {/* Right track: close, aligned to the edge of its own track. */}
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className={`flex h-9 w-9 shrink-0 items-center justify-center justify-self-end rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${closeTone}`}
      >
        <MarketplaceIcon name="close" className="h-4 w-4" />
      </button>
    </div>
  );
}
