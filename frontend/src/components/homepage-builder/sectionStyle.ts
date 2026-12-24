import type { Section } from './types';

const THEMES: Record<Section['style']['theme'], string> = {
  default: '', white: 'bg-white', silver: 'bg-[#eef0f3]', gold: 'bg-[#fbf3d6]', dark: 'bg-[#111827] text-white',
};
const PADDING = { none: '', sm: 'p-3', md: 'p-4 md:p-6', lg: 'p-6 md:p-12' };
const HIDE = { mobile: 'max-md:hidden', tablet: 'md:max-xl:hidden', desktop: 'xl:hidden' } as const;

/** Black or white, whichever reads better on a custom background. */
export function inkFor(hex: string): string {
  const channel = (from: number) => {
    const v = parseInt(hex.slice(from, from + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.179 ? '#0f172a' : '#ffffff';
}

export function sectionClasses(section: Section): string {
  const { style, hideOn } = section;
  const framed = style.theme !== 'default' || style.background || style.backgroundImage;
  return [
    'relative min-w-0 overflow-hidden empty:hidden',
    framed ? 'rounded-xl' : '',
    THEMES[style.theme],
    PADDING[style.padding],
    style.align === 'center' ? 'text-center' : '',
    style.border ? 'rounded-xl border border-[#b8860b]/50' : '',
    style.animate ? 'motion-safe:animate-[wmpc-rise_.6s_ease-out]' : '',
    ...(Object.keys(HIDE) as Array<keyof typeof HIDE>).map((device) => (hideOn[device] ? HIDE[device] : '')),
  ].filter(Boolean).join(' ');
}

export function sectionInline(section: Section): React.CSSProperties {
  const { background, backgroundImage } = section.style;
  return {
    ...(background ? { backgroundColor: background, color: inkFor(background) } : {}),
    // A scrim keeps text readable on any photograph.
    ...(backgroundImage ? { backgroundImage: `linear-gradient(rgba(0,0,0,.5),rgba(0,0,0,.5)),url("${backgroundImage}")`, backgroundSize: 'cover', backgroundPosition: 'center', color: '#ffffff' } : {}),
  };
}
