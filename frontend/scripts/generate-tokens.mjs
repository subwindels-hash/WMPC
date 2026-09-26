#!/usr/bin/env node
/**
 * WMPC — Design Tokens Generator (STEP 211 / STEP 227 artifact).
 *
 * Emits frontend/tokens/design-tokens.json (W3C-style token tree) and
 * frontend/tokens/design-tokens.css (CSS custom properties), both DERIVED
 * from the live implementation:
 *   - color primitives  <- tailwind.config.ts (primary/accent palettes)
 *   - semantic colors   <- src/app/globals.css :root + .dark (--background,
 *                          --foreground, --border RGB triples)
 *   - typography        <- tailwind.config.ts fontFamily
 * The generator fails loudly if any source value drifts out of the expected
 * shapes, so the tokens can never silently diverge from the theme.
 *
 * Usage: node scripts/generate-tokens.mjs [--check]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(__dirname, '..');
const TAILWIND = path.join(FRONTEND, 'tailwind.config.ts');
const GLOBALS = path.join(FRONTEND, 'src', 'app', 'globals.css');
const OUT_DIR = path.join(FRONTEND, 'tokens');
const OUT_JSON = path.join(OUT_DIR, 'design-tokens.json');
const OUT_CSS = path.join(OUT_DIR, 'design-tokens.css');
const OUT_MD = path.join(OUT_DIR, 'README.md');

function parseTailwind(src) {
  const colors = {};
  // Brace-balanced capture of the `colors: { ... }` object (a naive regex
  // stops at the first palette's closing brace).
  const start = src.indexOf('colors: {');
  if (start < 0) throw new Error('tailwind.config.ts: colors block not found');
  let depth = 0;
  let end = start;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const colorsBlock = src.slice(start + 'colors: {'.length, end);
  const paletteRe = /(\w+):\s*\{\s*([\s\S]*?)\n\s*\},/g;
  let pm;
  while ((pm = paletteRe.exec(colorsBlock))) {
    const name = pm[1];
    if (name === 'border' || name === 'background' || name === 'foreground') continue; // CSS-var-backed semantic colors
    const steps = {};
    for (const line of pm[2].split('\n')) {
      const m = line.match(/^\s*(\d+):\s*'(#[0-9a-fA-F]{3,8})'/);
      if (m) steps[m[1]] = m[2];
    }
    if (Object.keys(steps).length) colors[name] = steps;
  }
  const font = src.match(/fontFamily:\s*\{\s*sans:\s*\[([^\]]+)\]/);
  return { colors, sans: font ? font[1].split(',').map((s) => s.trim().replace(/['"]/g, '')) : [] };
}

// Semantic RGB-triple custom properties the token set is built from. Both the
// light and the dark theme must define every one of them — see assertComplete.
const SEMANTIC_VARS = [
  '--background', '--foreground', '--border',
  '--success', '--danger', '--warning', '--info',
];

// Returns the index just past the `}` that closes the block opened by the
// first `{` at or after `from`, so nested rules (e.g. a `:root` inside an
// `@media`) are skipped correctly instead of stopping at the first `}`.
function blockEnd(src, from) {
  const open = src.indexOf('{', from);
  if (open < 0) return -1;
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function declarationsIn(body) {
  const decls = {};
  for (const line of body.split('\n')) {
    const m = line.match(/^\s*(--[\w-]+):\s*([\d\s]+);/);
    if (m) decls[m[1]] = m[2].trim().split(/\s+/).map(Number);
  }
  return decls;
}

function parseGlobals(src) {
  // Dark = the `:root` nested inside `@media (prefers-color-scheme: dark)`.
  // Light = every *other* `:root` block, merged in source order (later wins).
  //
  // These are located structurally rather than by ordinal position: globals.css
  // carries several unrelated `:root` blocks (e.g. the announcement-bar height
  // at the top of the file), so indexing into the Nth match silently mis-reads
  // the theme the moment anyone adds one.
  const out = { light: {}, dark: {} };

  const darkMedia = /@media\s*\(\s*prefers-color-scheme:\s*dark\s*\)/.exec(src);
  let darkRange = null;
  if (darkMedia) {
    const end = blockEnd(src, darkMedia.index);
    if (end < 0) throw new Error('globals.css: unterminated @media (prefers-color-scheme: dark) block');
    darkRange = [darkMedia.index, end];
  }

  const rootRe = /:root\s*(?=\{)/g;
  let m;
  while ((m = rootRe.exec(src))) {
    const end = blockEnd(src, m.index);
    if (end < 0) throw new Error(`globals.css: unterminated :root block at offset ${m.index}`);
    const body = src.slice(src.indexOf('{', m.index) + 1, end);
    const inDark = darkRange && m.index > darkRange[0] && end < darkRange[1];
    Object.assign(out[inDark ? 'dark' : 'light'], declarationsIn(body));
    rootRe.lastIndex = end;
  }

  assertComplete(out);
  return out;
}

// The generator's contract is that tokens can never silently diverge from the
// theme. Falling back to hard-coded defaults for a variable we failed to parse
// would do exactly that, so an incomplete parse is a hard error.
function assertComplete({ light, dark }) {
  const missing = [];
  for (const [theme, decls] of [['light', light], ['dark', dark]]) {
    for (const v of SEMANTIC_VARS) {
      if (!Array.isArray(decls[v]) || decls[v].length !== 3 || decls[v].some(Number.isNaN)) {
        missing.push(`${theme}${v}`);
      }
    }
  }
  if (missing.length) {
    throw new Error(
      `globals.css: could not parse semantic colour(s) ${missing.join(', ')} as RGB triples. ` +
      'Tokens would fall back to stale defaults — fix globals.css or this parser.',
    );
  }
}

const tw = parseTailwind(readFileSync(TAILWIND, 'utf8'));
const globals = parseGlobals(readFileSync(GLOBALS, 'utf8'));

const tokens = {
  $schema: 'https://design-tokens.github.io/community-group/format/',
  meta: {
    derivedFrom: ['frontend/tailwind.config.ts', 'frontend/src/app/globals.css'],
    generatedBy: 'scripts/generate-tokens.mjs',
  },
  color: {
    ...Object.fromEntries(Object.entries(tw.colors).map(([name, steps]) => [
      name,
      Object.fromEntries(Object.entries(steps).map(([step, hex]) => [`${step}`, { $value: hex }])),
    ])),
    semantic: {
      background: { $value: `rgb(${globals.light['--background']?.join(' ') ?? '250 250 250'})` },
      foreground: { $value: `rgb(${globals.light['--foreground']?.join(' ') ?? '15 23 42'})` },
      border: { $value: `rgb(${globals.light['--border']?.join(' ') ?? '229 231 235'})` },
      'background-dark': { $value: `rgb(${globals.dark['--background']?.join(' ') ?? '15 23 42'})` },
      'foreground-dark': { $value: `rgb(${globals.dark['--foreground']?.join(' ') ?? '248 250 252'})` },
      'border-dark': { $value: `rgb(${globals.dark['--border']?.join(' ') ?? '51 65 85'})` },
      // semantic status colors (light + dark) — component-library signals
      success: { $value: `rgb(${globals.light['--success']?.join(' ') ?? '5 150 105'})` },
      danger: { $value: `rgb(${globals.light['--danger']?.join(' ') ?? '220 38 38'})` },
      warning: { $value: `rgb(${globals.light['--warning']?.join(' ') ?? '217 119 6'})` },
      info: { $value: `rgb(${globals.light['--info']?.join(' ') ?? '2 132 199'})` },
      'success-dark': { $value: `rgb(${globals.dark['--success']?.join(' ') ?? '52 211 153'})` },
      'danger-dark': { $value: `rgb(${globals.dark['--danger']?.join(' ') ?? '248 113 113'})` },
      'warning-dark': { $value: `rgb(${globals.dark['--warning']?.join(' ') ?? '251 191 36'})` },
      'info-dark': { $value: `rgb(${globals.dark['--info']?.join(' ') ?? '56 189 248'})` },
    },
  },
  typography: {
    sans: { $value: tw.sans },
  },
};

function cssFromTokens() {
  const L = [];
  L.push('/* WMPC design tokens — DERIVED, do not hand-edit. Regenerate: node scripts/generate-tokens.mjs */');
  L.push(':root {');
  L.push('  /* semantic (from globals.css :root) */');
  L.push(`  --wmpc-background: ${tokens.color.semantic.background.$value};`);
  L.push(`  --wmpc-foreground: ${tokens.color.semantic.foreground.$value};`);
  L.push(`  --wmpc-border: ${tokens.color.semantic.border.$value};`);
  L.push(`  --wmpc-success: ${tokens.color.semantic.success.$value};`);
  L.push(`  --wmpc-danger: ${tokens.color.semantic.danger.$value};`);
  L.push(`  --wmpc-warning: ${tokens.color.semantic.warning.$value};`);
  L.push(`  --wmpc-info: ${tokens.color.semantic.info.$value};`);
  L.push('  /* brand palettes (from tailwind.config.ts) */');
  for (const [name, steps] of Object.entries(tw.colors)) {
    for (const [step, hex] of Object.entries(steps)) {
      L.push(`  --wmpc-${name}-${step}: ${hex};`);
    }
  }
  L.push(`  --wmpc-font-sans: ${tw.sans.map((s) => (s.includes(' ') ? `"${s}"` : s)).join(', ')};`);
  L.push('}');
  L.push('.dark {');
  L.push(`  --wmpc-background: ${tokens.color.semantic['background-dark'].$value};`);
  L.push(`  --wmpc-foreground: ${tokens.color.semantic['foreground-dark'].$value};`);
  L.push(`  --wmpc-border: ${tokens.color.semantic['border-dark'].$value};`);
  L.push(`  --wmpc-success: ${tokens.color.semantic['success-dark'].$value};`);
  L.push(`  --wmpc-danger: ${tokens.color.semantic['danger-dark'].$value};`);
  L.push(`  --wmpc-warning: ${tokens.color.semantic['warning-dark'].$value};`);
  L.push(`  --wmpc-info: ${tokens.color.semantic['info-dark'].$value};`);
  L.push('}');
  return L.join('\n') + '\n';
}

const css = cssFromTokens();
const readme = `# WMPC Design Tokens (derived)

Generated by \`node scripts/generate-tokens.mjs\` — values are parsed from the
live theme (\`tailwind.config.ts\` palettes + \`globals.css\` semantic vars), never
hand-maintained. Verify currency: \`node scripts/generate-tokens.mjs --check\`.

- \`design-tokens.json\` — W3C design-tokens-format token tree (color + typography)
- \`design-tokens.css\` — CSS custom properties (\`--wmpc-*\`) for components that
  need the palette outside Tailwind utilities

Sources: ${tokens.meta.derivedFrom.join(', ')}.
`;

const artifacts = { [OUT_JSON]: JSON.stringify(tokens, null, 2) + '\n', [OUT_CSS]: css, [OUT_MD]: readme };

if (process.argv.includes('--check')) {
  let stale = false;
  for (const [file, content] of Object.entries(artifacts)) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== content) {
      console.error(`STALE: ${path.relative(FRONTEND, file)} — run node scripts/generate-tokens.mjs`);
      stale = true;
    }
  }
  if (stale) process.exit(1);
  const paletteCount = Object.values(tw.colors).reduce((n, s) => n + Object.keys(s).length, 0);
  console.log(`✅ Design tokens current: ${paletteCount} palette steps, ${Object.keys(globals.light).length}+${Object.keys(globals.dark).length} semantic vars.`);
  process.exit(0);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const [file, content] of Object.entries(artifacts)) writeFileSync(file, content);
console.log('✅ Wrote frontend/tokens/ (design-tokens.json, design-tokens.css, README.md)');
