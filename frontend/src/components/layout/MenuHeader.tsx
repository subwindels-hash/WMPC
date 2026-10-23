import type { ReactNode } from 'react';
import { BrandLockup } from '@/components/brand/BrandLogo';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';

/**
 * Shared header for every menu panel: mobile drawers, the bottom-nav sheet and
 * the top "Site menu" mega panel.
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
  onClose,
  closeLabel = 'Close menu',
  brand,
  tone = 'sheet',
}: {
  /** Optional label, rendered at the left so it never collides with the mark. */
  title?: string;
  onClose: () => void;
  closeLabel?: string;
  /** Which mark sits in the centre. Defaults to the WMPC lockup. */
  brand?: ReactNode;
  /**
   * `sheet` matches the mobile drawers' #131A22 bar; `panel` matches the top
   * mega menu's #37475A. A variant rather than loose class names, so two
   * competing background/padding utilities can never end up on one element
   * with the winner decided by stylesheet order.
   */
  tone?: 'sheet' | 'panel';
}) {
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-[#3a4553] text-white ${
        tone === 'panel' ? 'bg-[#37475A] px-5 py-3' : 'bg-[#131A22] px-4 py-2.5'
      }`}
    >
      {/* Left track: the label, truncating rather than pushing anything. */}
      {title ? (
        <span className="min-w-0 truncate text-[11px] font-bold uppercase tracking-[0.18em] text-[#DDDDDD]">
          {title}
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
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="flex h-9 w-9 shrink-0 items-center justify-center justify-self-end rounded-full bg-[#37475A] text-white transition-colors hover:bg-[#485769] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <MarketplaceIcon name="close" className="h-4 w-4" />
      </button>
    </div>
  );
}
