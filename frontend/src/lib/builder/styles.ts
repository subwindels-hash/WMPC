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

/**
 * Build the stylesheet for a whole tree. Desktop rules first, then tablet and
 * mobile in max-width media queries (§17), then animations — which are wrapped
 * in `prefers-reduced-motion: no-preference` so motion is opt-out by the OS
 * rather than forced on every visitor (§18).
 */
export function buildStylesheet(root: BuilderNode, scopeId: string, theme?: BuilderTheme | null): string {
  const breakpoints = { ...DEFAULT_BREAKPOINTS, ...(theme?.breakpoints ?? {}) };
  const desktop: string[] = [];
  const tablet: string[] = [];
  const mobile: string[] = [];
  const animations: string[] = [];
  const hovers: string[] = [];
  const custom: string[] = [];

  const visit = (node: BuilderNode) => {
    const selector = `#${scopeId} ${nodeSelector(node.id)}`;
    const desktopCss = declarations(node.styles?.desktop);
    if (desktopCss) desktop.push(`${selector}{${desktopCss}}`);
    const tabletCss = declarations(node.styles?.tablet);
    if (tabletCss) tablet.push(`${selector}{${tabletCss}}`);
    const mobileCss = declarations(node.styles?.mobile);
    if (mobileCss) mobile.push(`${selector}{${mobileCss}}`);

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
    themeVars,
    typographyCss,
    desktop.join(''),
    tablet.length ? `@media (max-width:${breakpoints.tablet}px){${tablet.join('')}}` : '',
    mobile.length ? `@media (max-width:${breakpoints.mobile}px){${mobile.join('')}}` : '',
    hovers.join(''),
    animations.length ? `@media (prefers-reduced-motion: no-preference){${ANIMATION_KEYFRAMES}${animations.join('')}}` : '',
    theme?.customCss ? theme.customCss.replace(/\.wb-scope/g, `#${scopeId}`) : '',
    custom.join(''),
  ].filter(Boolean).join('\n');
}

/** Inline styles used by the EDITOR canvas, where one breakpoint is previewed at a time. */
export function inlineStylesFor(node: BuilderNode, device: Breakpoint): Record<string, string | number> {
  const merged = {
    ...(node.styles?.desktop ?? {}),
    ...(device !== 'desktop' ? node.styles?.tablet ?? {} : {}),
    ...(device === 'mobile' ? node.styles?.mobile ?? {} : {}),
  };
  return Object.fromEntries(
    Object.entries(merged).map(([prop, value]) => [prop, typeof value === 'number' && !UNITLESS.has(prop) ? `${value}px` : value])
  );
}
