import styles from '@/components/marketplace/marketplace.module.css';
import type { SiteTheme } from './types';

const FONTS = {
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
};
const SIZES = { small: '93.75%', large: '112.5%' };
const CORNERS = { square: '0', rounded: '0.75rem', pill: '9999px' };

const darker = (hex: string) => `#${[1, 3, 5].map((from) => Math.round(parseInt(hex.slice(from, from + 2), 16) * 0.85).toString(16).padStart(2, '0')).join('')}`;

/**
 * CSS for the site style. Every value is picked from a fixed list or checked as
 * a hex colour, so a layout cannot write its own CSS.
 */
export function siteCss(theme?: SiteTheme): string {
  if (!theme) return '';
  const site = '[data-wmpc-site]';
  const buttons = `${site} :is(.${styles.button}, .wmpc-button, .bg-primary-500, .bg-primary-600, .bg-primary-700)`;
  const rules: string[] = [];
  if (theme.font && FONTS[theme.font]) rules.push(`${site}, ${site} :is(button, input, select, textarea) { font-family: ${FONTS[theme.font]}; }`);
  // Sizes across the site are in rem, so the root size scales all of them.
  if (theme.textSize && SIZES[theme.textSize]) rules.push(`:root { font-size: ${SIZES[theme.textSize]}; }`);
  if (/^#[0-9a-fA-F]{6}$/.test(theme.brandColor)) {
    const color = theme.brandColor;
    rules.push(
      `${site} { --market-action: ${color} !important; --market-action-hover: ${darker(color)} !important; }`,
      `${buttons} { background-color: ${color} !important; background-image: none !important; color: #fff !important; }`,
      `${buttons}:hover { background-color: ${darker(color)} !important; }`,
      `${site} :is(.text-primary-600, .text-primary-700) { color: ${color} !important; }`,
    );
  }
  if (theme.corners && CORNERS[theme.corners] !== undefined) rules.push(`${buttons}, ${site} .${styles.secondary} { border-radius: ${CORNERS[theme.corners]} !important; }`);
  return rules.join('\n');
}

export default function SiteStyle({ theme }: { theme?: SiteTheme }) {
  const css = siteCss(theme);
  return css ? <style data-testid="site-style">{css}</style> : null;
}
