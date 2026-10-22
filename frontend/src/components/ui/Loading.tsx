interface LoadingProps {
  size?: 'sm' | 'md' | 'lg';
  text?: string;
  /** Use the viewport-sized startup/navigation presentation. */
  fullScreen?: boolean;
  /** Show the brand line, or custom supporting copy, below the loader. */
  tagline?: boolean | string;
  className?: string;
}

const sizeClasses = {
  sm: 'wmpc-loader__ring--sm',
  md: 'wmpc-loader__ring--md',
  lg: 'wmpc-loader__ring--lg',
} as const;

/**
 * Shared WMPC loading indicator. The ring rotates independently of the letters,
 * so WMPC remains crisp and readable. CSS owns the animation and
 * the reduced-motion fallback; no JavaScript timer runs while content loads.
 */
export default function Loading({
  size = 'md',
  text,
  fullScreen = false,
  tagline = false,
  className = '',
}: LoadingProps) {
  const label = text ?? 'Loading WMPC';
  const loader = (
    <div
      className={`wmpc-loader ${className}`.trim()}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div
        className={`wmpc-loader__ring ${fullScreen ? 'wmpc-loader__ring--hero' : sizeClasses[size]}`}
        aria-hidden="true"
      >
        <span className="wmpc-loader__spinner" aria-hidden="true" />
        <span className="wmpc-loader__centre">
          <span className="wmpc-loader__letters">WMPC</span>
        </span>
      </div>
      {text ? <p className="wmpc-loader__text">{text}</p> : null}
      {tagline ? (
        <p className="wmpc-loader__tagline">
          {typeof tagline === 'string' ? tagline : 'WINDELS Marketplace Community'}
        </p>
      ) : null}
    </div>
  );

  return fullScreen ? <div className="wmpc-loader__fullscreen">{loader}</div> : loader;
}
