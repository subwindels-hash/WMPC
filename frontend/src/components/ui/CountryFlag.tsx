import { countryName, flagEmoji } from '@/lib/countryDetection';

/**
 * Small decorative country flag for a detected ISO 3166-1 alpha-2 code.
 *
 * Nigeria keeps the crisp drawn SVG tri-band the footers have always used —
 * Windows browsers render emoji flags as the letter pair ("NG"), so the
 * platform's base country never degrades. Every other country renders its
 * Unicode flag emoji with the code as text fallback, and a `title` so the
 * country name is still discoverable where the emoji cannot draw.
 *
 * Callers size/tune it through `className` (e.g. ring colour on dark
 * footers) and pair it with visible text when the flag carries meaning.
 */
export default function CountryFlag({ code, className = 'h-3 w-4' }: { code: string; className?: string }) {
  const normalized = (code || '').trim().toUpperCase();
  if (normalized === 'NG') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 18 12"
        className={`${className} shrink-0`}
      >
        <rect width="6" height="12" x="0" y="0" fill="#008751" />
        <rect width="6" height="12" x="6" y="0" fill="#FFFFFF" />
        <rect width="6" height="12" x="12" y="0" fill="#008751" />
      </svg>
    );
  }
  const emoji = flagEmoji(normalized);
  return (
    <span
      aria-hidden="true"
      title={countryName(normalized)}
      className={`${className} inline-flex shrink-0 items-center justify-center overflow-hidden text-[11px] leading-none`}
    >
      {emoji || normalized || '🏳'}
    </span>
  );
}
