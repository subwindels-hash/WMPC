#!/usr/bin/env node
// One-shot codemod: convert single-line self-closing <img .../> tags to
// <SmartImage .../>. Multi-line tags and excluded surfaces are reported for
// manual handling. Blob/data URIs keep working via SmartImage's fallback.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const files = process.argv.slice(2).map((f) => path.resolve(root, f));

const IMG_RE = /<img\b([^>]*?)\/>/gs;

function attr(tag, name) {
  const re = new RegExp(`\\b${name}=("([^"]*)"|\\{([^}]*)\\})`);
  const m = tag.match(re);
  if (!m) return null;
  return m[3] !== undefined ? { expr: m[3] } : { literal: m[2] };
}

function buildSmart(tag) {
  const src = attr(tag, 'src');
  const alt = attr(tag, 'alt');
  if (!src) return null;
  const cls = attr(tag, 'className');
  const loading = attr(tag, 'loading');
  const onLoad = attr(tag, 'onLoad');
  const onError = attr(tag, 'onError');
  const style = attr(tag, 'style');
  const parts = [];
  parts.push(`src=${src.expr ? `{${src.expr}}` : JSON.stringify(src.literal)}`);
  parts.push(`alt=${alt ? (alt.expr ? `{${alt.expr}}` : JSON.stringify(alt.literal)) : '""'}`);
  const clsExpr = cls?.expr ?? (cls?.literal !== undefined ? `"${cls.literal}"` : null);
  if (clsExpr) parts.push(`className=${clsExpr.startsWith('"') ? clsExpr : `{${clsExpr}}`}`);
  if (loading) parts.push(`loading=${loading.literal ? `"${loading.literal}"` : `{${loading.expr}}`}`);
  if (onLoad) parts.push(`onLoad={${onLoad.expr}}`);
  if (onError) parts.push(`onError={${onError.expr}}`);
  if (style) parts.push(`style={${style.expr}}`);
  // Absolute inset-0 images already have a positioned parent: render bare.
  if (clsExpr && /absolute/.test(clsExpr)) parts.push('bare');
  return `<SmartImage ${parts.join(' ')} />`;
}

let converted = 0;
let skipped = 0;
for (const file of files) {
  let text = fs.readFileSync(file, 'utf8');
  const multiline = [...text.matchAll(IMG_RE)].filter((m) => m[0].includes('\n'));
  if (multiline.length) {
    console.log(`SKIP (multi-line, manual): ${path.relative(root, file)}`);
    skipped += multiline.length;
  }
  const before = text;
  text = text.replace(IMG_RE, (whole, inner) => {
    if (whole.includes('\n')) return whole;
    const replacement = buildSmart(whole);
    if (!replacement) return whole;
    converted += 1;
    return replacement;
  });
  if (text !== before && !text.includes("from '@/components/ui/SmartImage'")) {
    const lines = text.split('\n');
    const lastImport = lines.map((l) => l.startsWith('import ')).lastIndexOf(true);
    lines.splice(lastImport + 1, 0, "import SmartImage from '@/components/ui/SmartImage';");
    text = lines.join('\n');
  }
  fs.writeFileSync(file, text);
}
console.log(`Converted ${converted} single-line img tags; ${skipped} multi-line tags left for manual review.`);
