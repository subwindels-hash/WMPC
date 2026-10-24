import 'flag-icons/css/flag-icons.min.css';
import { countryName } from '@/lib/countryDetection';

/**
 * Small decorative country flag for a detected ISO 3166-1 alpha-2 code.
 *
 * Nigeria keeps the crisp drawn SVG tri-band the footers have always used.
 * Every other country renders a REAL flag image from the locally bundled
 * `flag-icons` SVG set — Unicode emoji flags were tried first, but Windows
 * browsers cannot draw them (they show the two-letter code instead), which
 * made the flag invisible for most visitors. These assets are same-origin
 * static files, so no external CDN or network dependency is involved.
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
  if (/^[A-Z]{2}$/.test(normalized)) {
    return (
      <span
        aria-hidden="true"
        title={countryName(normalized)}
        className={`fi fi-${normalized.toLowerCase()} ${className} inline-block shrink-0 rounded-[1px]`}
      />
    );
  }
  // Not a country code at all — show the (upper-cased) text so the slot never
  // renders empty.
  return (
    <span
      aria-hidden="true"
      title={normalized}
      className={`${className} inline-flex shrink-0 items-center justify-center overflow-hidden text-[11px] leading-none`}
    >
      {normalized || '🏳'}
    </span>
  );
}
