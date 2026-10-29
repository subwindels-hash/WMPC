import type { BuilderNode, BuilderTheme, Breakpoint } from './types';

// ============================================================
// Node → CSS. The builder stores structured style objects per breakpoint;
// this turns them into a real stylesheet scoped to a single document root, so
// published pages ship plain CSS (no runtime style engine, no builder
// framework in the customer bundle — spec §39).
// ============================================================

const DEFAULT_BREAKPOINTS = { tablet: 1024, mobile: 640 };

function kebab(prop: string): string {
  return prop.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
}

const UNITLESS = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flexGrow', 'flexShrink', 'order', 'aspectRatio']);

function cssValue(prop: string, value: string | number): string {
  if (typeof value === 'number' && !UNITLESS.has(prop)) return `${value}px`;
  return String(value);
}

function declarations(styles: Record<string, string | number> | undefined): string {
  if (!styles) return '';
  return Object.entries(styles)
    .map(([prop, value]) => `${kebab(prop)}:${cssValue(prop, value)}`)
    .join(';');
}

export function nodeSelector(nodeId: string): string {
  return `[data-wb="${nodeId}"]`;
}

const ANIMATION_KEYFRAMES = `
@keyframes wb-fade{from{opacity:0}to{opacity:1}}
@keyframes wb-slide-up{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
@keyframes wb-slide-down{from{opacity:0;transform:translateY(-24px)}to{opacity:1;transform:none}}
@keyframes wb-slide-left{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes wb-slide-right{from{opacity:0;transform:translateX(-24px)}to{opacity:1;transform:none}}
@keyframes wb-zoom{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}
@keyframes wb-bounce{0%{transform:translateY(0)}50%{transform:translateY(-8px)}100%{transform:translateY(0)}}
@keyframes wb-rotate{from{transform:rotate(-6deg);opacity:0}to{transform:none;opacity:1}}`;

const HOVER_CSS: Record<string, string> = {
  lift: 'transform:translateY(-4px)',
  scale: 'transform:scale(1.03)',
  glow: 'box-shadow:0 8px 30px rgba(0,0,0,.18)',
};

function parseGridColumnCount(value: string | number | undefined): number {
  if (typeof value !== 'string') return 1;
  const trimmed = value.trim();
  const repeatMatch = /^repeat\(\s*(\d+)\s*,/i.exec(trimmed);
  if (repeatMatch) return Number(repeatMatch[1]) || 1;
  const parts = trimmed.split(/\s+/).filter(Boolean);
  return parts.length;
}

function withResponsiveFallbacks(
  styles: Partial<Record<Breakpoint, Record<string, string | number>>> | undefined,
): {
  desktop: Record<string, string | number>;
  tablet: Record<string, string | number>;
  mobile: Record<string, string | number>;
} {
  const desktop = { ...(styles?.desktop ?? {}) };
  const tablet = { ...(styles?.tablet ?? {}) };
  const mobile = { ...(styles?.mobile ?? {}) };

  const gridCols = parseGridColumnCount(desktop.gridTemplateColumns);
  if (gridCols > 2 && tablet.gridTemplateColumns === undefined) {
    tablet.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
  }
  if (gridCols > 1 && mobile.gridTemplateColumns === undefined) {
    mobile.gridTemplateColumns = 'minmax(0, 1fr)';
  }

  if (
    desktop.display === 'flex' &&
    desktop.flexDirection !== 'column' &&
    desktop.flexDirection !== 'column-reverse' &&
    mobile.flexDirection === undefined &&
    desktop.flexWrap !== 'wrap'
  ) {
    mobile.flexDirection = 'column';
  }

  return { desktop, tablet, mobile };
}

/**
 * Build the stylesheet for a whole tree. Desktop rules first, then tablet and
 * mobile in max-width media queries (§17) AND `data-wb-viewport` container
 * selectors so in-editor / standalone device previews match real devices 1:1.
 * Animations are wrapped in `prefers-reduced-motion: no-preference` (§18).
 */
export function buildStylesheet(root: BuilderNode, scopeId: string, theme?: BuilderTheme | null): string {
  const breakpoints = { ...DEFAULT_BREAKPOINTS, ...(theme?.breakpoints ?? {}) };
  const desktop: string[] = [];
  const tabletMedia: string[] = [];
  const tabletViewport: string[] = [];
  const mobileMedia: string[] = [];
  const mobileViewport: string[] = [];
  const animations: string[] = [];
  const hovers: string[] = [];
  const custom: string[] = [];

  const baseGridCss = [
    `#${scopeId}{box-sizing:border-box;max-width:100%;overflow-x:clip}`,
    `#${scopeId} *, #${scopeId} *::before, #${scopeId} *::after{box-sizing:border-box}`,
    `#${scopeId} img, #${scopeId} video, #${scopeId} iframe{max-width:100%}`,
    `#${scopeId} .wb-auto-grid{display:grid;gap:1rem;grid-template-columns:repeat(var(--wb-cols, 3), minmax(0, 1fr))}`,
    `@media (max-width:${breakpoints.tablet}px){#${scopeId} .wb-auto-grid{grid-template-columns:repeat(var(--wb-tablet-cols, 2), minmax(0, 1fr))}}`,
    `#${scopeId}[data-wb-viewport="tablet"] .wb-auto-grid{grid-template-columns:repeat(var(--wb-tablet-cols, 2), minmax(0, 1fr))}`,
    `@media (max-width:${breakpoints.mobile}px){#${scopeId} .wb-auto-grid{grid-template-columns:repeat(var(--wb-mobile-cols, 1), minmax(0, 1fr))}}`,
    `#${scopeId}[data-wb-viewport="mobile"] .wb-auto-grid{grid-template-columns:repeat(var(--wb-mobile-cols, 1), minmax(0, 1fr))}`,
  ].join('');

  const visit = (node: BuilderNode) => {
    const selector = `#${scopeId} ${nodeSelector(node.id)}`;
    const resolved = withResponsiveFallbacks(node.styles);
    const desktopCss = declarations(resolved.desktop);
    if (desktopCss) desktop.push(`${selector}{${desktopCss}}`);
    const tabletCss = declarations(resolved.tablet);
    if (tabletCss) {
      tabletMedia.push(`${selector}{${tabletCss}}`);
      tabletViewport.push(`#${scopeId}[data-wb-viewport="tablet"] ${nodeSelector(node.id)},#${scopeId}[data-wb-viewport="mobile"] ${nodeSelector(node.id)}{${tabletCss}}`);
    }
    const mobileCss = declarations(resolved.mobile);
    if (mobileCss) {
      mobileMedia.push(`${selector}{${mobileCss}}`);
      mobileViewport.push(`#${scopeId}[data-wb-viewport="mobile"] ${nodeSelector(node.id)}{${mobileCss}}`);
    }

    const animation = node.animation;
    if (animation?.effect && animation.effect !== 'none') {
      animations.push(`${selector}{animation:wb-${animation.effect} ${animation.duration ?? 400}ms ease ${animation.delay ?? 0}ms both}`);
    }
    if (animation?.hover && animation.hover !== 'none' && HOVER_CSS[animation.hover]) {
      hovers.push(`${selector}{transition:transform .2s ease, box-shadow .2s ease}${selector}:hover{${HOVER_CSS[animation.hover]}}`);
    }
    if (node.customCss) {
      // Node-level CSS is already sanitized server-side; scope it here too.
      custom.push(node.customCss.replace(/&/g, selector));
    }
    for (const child of node.children ?? []) visit(child);
  };
  visit(root);

  const themeVars = theme
    ? `#${scopeId}{${Object.entries(theme.colors ?? {}).map(([token, value]) => `--wb-${token}:${value}`).join(';')}}`
    : '';
  const typographyCss = theme?.typography
    ? Object.entries(theme.typography).map(([token, style]) => {
      const target = token === 'heading' ? 'h1,h2,h3' : token === 'subheading' ? 'h4,h5,h6' : token === 'body' ? 'p,li' : token === 'button' ? 'button,.wb-btn' : '.wb-caption';
      const css = declarations({
        ...(style.family ? { fontFamily: style.family } : {}),
        ...(style.size ? { fontSize: style.size } : {}),
        ...(style.weight ? { fontWeight: style.weight } : {}),
        ...(style.lineHeight ? { lineHeight: style.lineHeight } : {}),
        ...(style.letterSpacing ? { letterSpacing: style.letterSpacing } : {}),
      } as Record<string, string | number>);
      return css ? `#${scopeId} ${target}{${css}}` : '';
    }).join('')
    : '';

  return [
    baseGridCss,
    themeVars,
    typographyCss,
    desktop.join(''),
    tabletMedia.length ? `@media (max-width:${breakpoints.tablet}px){${tabletMedia.join('')}}` : '',
    tabletViewport.join(''),
    mobileMedia.length ? `@media (max-width:${breakpoints.mobile}px){${mobileMedia.join('')}}` : '',
    mobileViewport.join(''),
    hovers.join(''),
    animations.length ? `@media (prefers-reduced-motion: no-preference){${ANIMATION_KEYFRAMES}${animations.join('')}}` : '',
    theme?.customCss ? theme.customCss.replace(/\.wb-scope/g, `#${scopeId}`) : '',
    custom.join(''),
  ].filter(Boolean).join('\n');
}

/** Inline styles used by the EDITOR canvas, where one breakpoint is previewed at a time. */
export function inlineStylesFor(node: BuilderNode, device: Breakpoint): Record<string, string | number> {
  const resolved = withResponsiveFallbacks(node.styles);
  const merged = {
    ...resolved.desktop,
    ...(device !== 'desktop' ? resolved.tablet : {}),
    ...(device === 'mobile' ? resolved.mobile : {}),
  };
  return Object.fromEntries(
    Object.entries(merged).map(([prop, value]) => [prop, typeof value === 'number' && !UNITLESS.has(prop) ? `${value}px` : value])
  );
}
