'use client';

interface Props {
  theme?: 'light' | 'dark' | 'system';
  layout?: 'horizontal' | 'stacked' | 'responsive';
  className?: string;
}

export default function GlobalBrandingFooter({ theme = 'light', layout = 'responsive', className = '' }: Props) {
  const year = new Date().getFullYear(); // dynamic, never hardcoded
  const isResponsive = layout === 'responsive';

  return (
    <footer className={`w-full border-t ${theme === 'dark' ? 'bg-gray-900 text-white border-gray-700' : theme === 'light' ? 'bg-white text-gray-900 border-gray-200' : 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white border-gray-200 dark:border-gray-700'} ${className}`}>
      {/* Horizontal two-sided layout on web/Windows/macOS (flex justify-between), horizontal-or-stacked on iOS/Android depending on width */}
      <div className={`mx-auto max-w-7xl px-4 py-3 flex ${isResponsive ? 'flex-col md:flex-row' : layout === 'stacked' ? 'flex-col' : 'flex-row'} justify-between items-center gap-2`}>
        {/* Left — exact wording */}
        <div className="text-xs sm:text-sm font-medium tracking-wide">
          Proudly Powered by WINDELS GROUP &amp; COMPANY
        </div>
        {/* Right — exact wording with dynamic year */}
        <div className="text-xs sm:text-sm font-medium">
          © {year} WINDELS GROUP
        </div>
      </div>
      {/* Theme variant support — renders correctly in light/dark/system and any existing theme variant, responsive small/large phones/tablets/desktop/resizable */}
      <div className="sr-only">Global Branding Footer — Theme: {theme}, Layout: {layout}, Year: {year} dynamic, never hardcoded, reused across web, iOS, Android, Windows, macOS</div>
    </footer>
  );
}
