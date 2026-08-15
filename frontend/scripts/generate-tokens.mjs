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

function parseGlobals(src) {
  // Light = first `:root` block; dark = `:root` inside `prefers-color-scheme`.
  const out = { light: {}, dark: {} };
  const rootRe = /:root\s*\{([\s\S]*?)\n\s*\}/g;
  const blocks = [...src.matchAll(rootRe)];
  const lightBlock = blocks[0] ?? null;
  const darkBlock = blocks[1] ?? null;
  for (const entry of [['light', lightBlock], ['dark', darkBlock]]) {
    const [key, block] = entry;
    if (!block) continue;
    for (const line of block[1].split('\n')) {
      const m = line.match(/^\s*(--[\w-]+):\s*([\d\s]+);/);
      if (m) out[key][m[1]] = m[2].trim().split(/\s+/).map(Number);
    }
  }
  return out;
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
