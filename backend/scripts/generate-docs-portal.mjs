#!/usr/bin/env node
/**
 * WMPC — Documentation Portal Generator (STEP 212 / STEP 233 artifact).
 *
 * Builds a self-contained, static documentation portal from the repository's
 * committed documentation:
 *
 *   docs/portal/index.html   single-file portal (embedded catalog + all
 *                            markdown rendered to HTML by `marked`; search +
 *                            sidebar + content panes; opens via file:// or
 *                            any static host — zero network, zero runtime
 *                            dependencies)
 *   docs/portal/index.json   machine-readable catalog (sections, entries,
 *                            headings, excerpts, rendered HTML) — consumed by
 *                            the internal documentation seed
 *                            (`scripts/seed-documentation-portal.ts`), whose
 *                            API is admin-only
 *
 * INTERNAL ONLY — THIS IS NOT A WEBSITE ARTIFACT.
 *
 * The portal is built from every committed markdown file, so it necessarily
 * contains internal engineering records: build reports, session trackers,
 * audits, internal specifications, operations runbooks, the SBOM and the
 * STRIDE threat model. Ordinary shoppers and vendors must never see it.
 *
 * It previously also wrote `frontend/src/lib/docs-catalog.json`, which fed
 * public `/docs` pages — that published the entire internal build history on
 * the marketplace. The public surface has been removed and replaced by the
 * hand-authored Help Center (`frontend/src/lib/helpCenter.ts`); `/docs` and
 * `/documentation` now redirect to `/help`. Do not reintroduce a website
 * artifact here without an explicit access decision.
 *
 * Everything is derived from committed files; nothing is invented. Output is
 * deterministic (no timestamps) so `--check` is byte-stable.
 *
 * Usage: node scripts/generate-docs-portal.mjs [--check]
 *   --check  exit 1 if any committed portal artifact is stale (CI / gate)
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { marked } from 'marked';
import { parse as parseYaml } from 'yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..');
const BACKEND = path.resolve(__dirname, '..');
const PORTAL_DIR = path.join(REPO, 'docs', 'portal');
const OUT_HTML = path.join(PORTAL_DIR, 'index.html');
const OUT_JSON = path.join(PORTAL_DIR, 'index.json');
// No frontend artifact is written. See the INTERNAL ONLY note above.

/* ------------------------------------------------------------------ *
 * 1. Collect markdown sources (deterministic order: sorted by path).
 * ------------------------------------------------------------------ */
const MD_DIRS = [
  { dir: REPO, glob: (d) => d.filter((f) => f.endsWith('.md')), base: '' },
  { dir: path.join(REPO, 'docs'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs' },
  { dir: path.join(REPO, 'docs', 'ops'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/ops' },
  { dir: path.join(REPO, 'docs', 'part-xvi'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/part-xvi' },
  { dir: path.join(REPO, 'docs', 'part-xxi'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/part-xxi' },
  { dir: path.join(REPO, 'docs', 'security'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/security' },
  // Module documentation lives in subdirectories. It was invisible in the
  // portal (the scanner only walked specific folders), so ten auction
  // deliverables could exist and never be discoverable from /docs.
  { dir: path.join(REPO, 'docs', 'auctions'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/auctions' },
  // Added phase 9: compliance documentation lived outside the portal's scan
  // list, so a runbook could be written and never appear in the index.
  { dir: path.join(REPO, 'docs', 'legal'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/legal' },
  // Delivery Service (2026-10-29): the audit, the provider decision record,
  // the operations runbook and the verification report live in their own
  // folder. Without this entry the delivery documentation would exist and be
  // invisible in the portal — the exact failure the auctions/legal entries
  // above were added for.
  { dir: path.join(REPO, 'docs', 'delivery'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/delivery' },
  { dir: path.join(REPO, 'docs', 'modules'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/modules' },
  // Integrations documentation (Meta Pixel, TikTok Pixel, evidence) lived
  // outside the portal's scan list — an integration runbook could be
  // written and never appear in the index.
  { dir: path.join(REPO, 'docs', 'integrations'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/integrations' },
  { dir: path.join(REPO, 'docs', 'archive'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'docs/archive' },
  { dir: path.join(BACKEND, 'docs'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'backend/docs' },
  { dir: path.join(BACKEND, 'docs', 'graphql'), glob: (d) => d.filter((f) => f.endsWith('.md')), base: 'backend/docs/graphql' },
];

const SDK_DIRS = ['typescript', 'python', 'php', 'java', 'dotnet']
  .map((lang) => path.join(REPO, 'sdk', lang))
  .filter((dir) => existsSync(dir));

function collectMdFiles() {
  const files = [];
  for (const { dir, glob, base } of MD_DIRS) {
    if (!existsSync(dir)) continue;
    for (const f of glob(readdirSync(dir))) {
      const rel = base ? path.join(base, f) : f;
      files.push({ rel, abs: path.join(dir, f) });
    }
  }
  for (const dir of SDK_DIRS) {
    for (const f of ['README.md', 'GENERATED.md']) {
      const abs = path.join(dir, f);
      if (existsSync(abs)) {
        const lang = path.basename(dir);
        files.push({ rel: `sdk/${lang}/${f}`, abs });
      }
    }
  }
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

/* ------------------------------------------------------------------ *
 * 2. Sections (static, deterministic taxonomy).
 * ------------------------------------------------------------------ */
function sectionFor(rel) {
  if (rel.startsWith('docs/part-xvi') || rel.startsWith('docs/part-xxi') || rel === 'docs/part-xvi-xvii-specification.md') return 'specs';
  if (rel.startsWith('docs/ops')) return 'ops';
  if (rel.startsWith('docs/security')) return 'security';
  if (rel.startsWith('docs/legal')) return 'legal';
  if (rel.startsWith('sdk/')) return 'sdks';
  if (rel.startsWith('backend/docs')) return 'api';
  if (rel.startsWith('docs/integrations/')) return 'api';
  if (rel.startsWith('docs/modules/')) return 'commerce';
  if (rel.startsWith('docs/archive/')) return 'progress';
  if (rel.endsWith('HOMEPAGE.md') || rel === 'EXTERNAL_GIFT_CARD_MARKETPLACE.md' || rel === 'TELEGRAM_COMMERCE.md' || rel === 'WHATSAPP_COMMERCE.md' || rel === 'NIGERIAN_SERVICES.md' || rel === 'SMM_PANEL.md' || rel === 'STORE_BUILDER.md' || rel === 'MOBILE_APP.md' || rel === 'GIFT_CARD_PLATFORM_AUDIT.md') return 'commerce';
  if (['SESSION_TRACKER.md', 'COMPLETED_MODULES.md', 'SESSION_34_AUDIT.md', 'SESSION_35_AUDIT.md', 'TEST_REPORT.md', 'STAMPS_BATCH.md', 'SPEC_V31_V46_COVERAGE_AUDIT.md', 'PRODUCT_TYPE_ENGINE_AUDIT.md', 'FEATURE_CONTROL_SYSTEM.md'].includes(rel)) return 'progress';
  return 'platform';
}

const SECTIONS = [
  { id: 'platform', title: 'Platform & Engineering' },
  { id: 'commerce', title: 'Commerce, Channels & Payments' },
  { id: 'progress', title: 'Progress, Audits & Reports' },
  { id: 'specs', title: 'Specifications (Parts I–XXII)' },
  { id: 'api', title: 'API & Integration Documentation' },
  { id: 'sdks', title: 'SDKs' },
  { id: 'ops', title: 'Operations & Evidence' },
  { id: 'security', title: 'Security' },
  { id: 'legal', title: 'Legal, Privacy & Compliance' },
];

/* ------------------------------------------------------------------ *
 * 3. Generated artifacts catalogue (non-markdown, metadata only).
 * ------------------------------------------------------------------ */
const ARTIFACTS = [
  { name: 'OpenAPI 3.1 (REST surface)', path: 'backend/docs/windels-platform.openapi.yaml', description: 'Internal route inventory derived from the Express router tree (openapi:check); not a public integration contract.' },
  { name: 'Public reviewed REST v1 reference', path: 'frontend/src/lib/public-api-reference.json', description: 'Explicitly reviewed subset with OpenAPI validation, synthetic example checks and source fingerprints (api-reference:check).' },
  { name: 'GraphQL schema (SDL)', path: 'backend/docs/windels-platform.graphql', description: 'Internal SDL derived from the Prisma model inventory (graphql:check).' },
  { name: 'AsyncAPI 3.0 (events)', path: 'backend/docs/asyncapi.yaml', description: '22 message types over the event bus (events:check).' },
  { name: 'Event catalog', path: 'backend/docs/event-catalog.md', description: 'Event types, consumers, envelope/retry/DLQ semantics.' },
  { name: 'ER / C4 / DDD / sequence diagrams', path: 'backend/docs/diagrams/', description: 'er.puml + er.mmd, domain-map.puml, context.puml, sequence-checkout.puml (diagrams:check).' },
  { name: 'SBOM (CycloneDX 1.5)', path: 'backend/docs/sbom/wmpc-sbom.json', description: 'Dependency inventory derived from workspace lockfiles (sbom:check).' },
  { name: 'Threat model / STRIDE', path: 'docs/security/threat-model.md', description: 'STRIDE per component + attack trees; residual risks marked PENDING.' },
  { name: 'Design tokens (W3C)', path: 'frontend/tokens/design-tokens.json', description: 'Design system tokens + --wmpc-* CSS variables (tokens:check).' },
  { name: 'IaC (Docker / Terraform / Helm)', path: 'infra/', description: 'Dockerfiles, AWS Terraform root, Helm chart (infra:check).' },
  { name: 'CI/CD pipeline', path: '.github/workflows/ci.yml', description: '7-job workflow, 26+ gates; active on GitHub Actions.' },
  { name: 'SDKs (5 languages)', path: 'sdk/', description: 'Internal generated TypeScript/Python/PHP/Java/.NET clients (sdk:check); not a public SDK release promise.' },
];

/* ------------------------------------------------------------------ *
 * 3b. Scope: internal only.
 *
 * Every committed markdown file is included — that is the point of the
 * portal. It therefore contains internal engineering records that must
 * never reach a marketplace shopper or vendor: build reports, session
 * trackers, audits, internal specifications (Parts I–XXII), operations
 * runbooks and evidence, the SBOM, the STRIDE threat model, the IaC
 * layout and the CI/CD pipeline definition.
 *
 * Nothing here is published to the website. The public help surface is
 * `frontend/src/lib/helpCenter.ts` (served at /help), which is hand-authored
 * and contains no internal documentation.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * 4. Entry building.
 * ------------------------------------------------------------------ */
function slugFor(rel) {
  const stem = rel.replace(/\.md$/, '').replace(/\.[^/]+$/, '');
  let s = stem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!s) s = 'doc';
  return s;
}

function firstHeading(src) {
  const m = src.match(/^#\s+(.+)$/m);
  if (m) return m[1].replace(/[`*_#]/g, '').trim();
  return '';
}

function headingsOf(src) {
  const out = [];
  const re = /^#{1,4}\s+(.+)$/gm;
  let m;
  while ((m = re.exec(src)) && out.length < 12) {
    out.push(m[1].replace(/[`*_#]/g, '').trim());
  }
  return out;
}

function excerptOf(src) {
  const noFences = src.replace(/```[\s\S]*?```/g, ' ');
  const text = noFences
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[|*_`#>]/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return text.slice(0, 240) + (text.length > 240 ? '…' : '');
}

/* ------------------------------------------------------------------ *
 * 5. Build the portal model.
 * ------------------------------------------------------------------ */
function buildModel() {
  const files = collectMdFiles();
  const usedSlugs = new Set();
  const entries = [];

  for (const { rel, abs } of files) {
    const src = readFileSync(abs, 'utf8');
    let slug = slugFor(rel);
    let i = 2;
    while (usedSlugs.has(slug)) {
      slug = `${slugFor(rel)}-${i}`;
      i += 1;
    }
    usedSlugs.add(slug);
    const size = statSync(abs).size;
    entries.push({
      slug,
      title: firstHeading(src) || path.basename(rel).replace(/\.md$/, ''),
      source: rel,
      size,
      headings: headingsOf(src),
      excerpt: excerptOf(src),
      html: marked.parse(src),
    });
  }

  const sections = SECTIONS.map((s) => ({
    id: s.id,
    title: s.title,
    entries: entries.filter((e) => sectionFor(e.source) === s.id).sort((a, b) => a.source.localeCompare(b.source)),
  })).filter((s) => s.entries.length > 0);

  const artifacts = ARTIFACTS.map((a) => {
    let size = 0;
    try {
      const p = path.join(REPO, a.path.replace(/\/$/, ''));
      // Sum regular files only. `readdirSync(recursive)` also yields the
      // directory entries themselves, and a directory's reported st_size is a
      // property of the filesystem (ext4, overlayfs, tmpfs and the GitHub
      // Actions runner all differ), not of the repository contents. Including
      // them made the committed size non-reproducible, so the drift check
      // failed on CI while passing locally.
      // Build outputs are excluded for the same reason: CI steps that
      // compile the SDKs (java target/, dotnet bin/, python build/ +
      // egg-info, node_modules) run before this drift check in the
      // backend-gates job, and counting their output made the committed
      // size non-reproducible there. The fingerprint covers sources.
      const BUILD_DIRS = new Set(['node_modules', 'target', 'bin', 'obj', 'build', 'dist', '__pycache__', '.venv']);
      size = statSync(p).isDirectory()
        ? readdirSync(p, { recursive: true }).reduce((acc, f) => {
          if (f.split(/[\\/]/).some((seg) => BUILD_DIRS.has(seg) || seg.endsWith('.egg-info'))) return acc;
          const st = statSync(path.join(p, f));
          return st.isFile() ? acc + st.size : acc;
        }, 0)
        : statSync(p).size;
    } catch {
      size = 0;
    }
    return { ...a, size };
  });

  const sourceHash = createHash('sha256')
    .update(entries.map((e) => `${e.source}:${e.size}`).join('\n'))
    .digest('hex');

  return {
    generatedFrom: 'backend/scripts/generate-docs-portal.mjs',
    sourceHash: sourceHash.slice(0, 16),
    stats: {
      files: entries.length,
      bytes: entries.reduce((a, e) => a + e.size, 0),
      sections: sections.length,
      artifacts: artifacts.length,
    },
    sections,
    artifacts,
  };
}

/* ------------------------------------------------------------------ *
 * 6. Single-file HTML portal (self-contained viewer).
 * ------------------------------------------------------------------ */
function buildHtml(model) {
  const json = JSON.stringify(model);
  const sectionsHtml = model.sections
    .map(
      (s) => `<section class="doc-section" data-section="${s.id}">
      <h2>${s.title} <span class="count">${s.entries.length}</span></h2>
      <ul>${s.entries.map((e) => `<li><a href="#${e.slug}" data-slug="${e.slug}">${e.title}</a><span class="src">${e.source}</span></li>`).join('')}</ul>
    </section>`,
    )
    .join('\n');
  const artifactsHtml = model.artifacts
    .map(
      (a) => `<li class="artifact"><strong>${a.name}</strong><span class="src">${a.path}</span><p>${a.description}</p></li>`,
    )
    .join('\n');
  const entriesJs = model.sections
    .flatMap((s) => s.entries)
    .map((e) => `  ${JSON.stringify(e.slug)}: ${JSON.stringify(e.html)}`)
    .join(',\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WMPC Documentation Portal</title>
<style>
  :root { --bg:#0f172a; --panel:#1e293b; --ink:#e2e8f0; --mut:#94a3b8; --acc:#38bdf8; --line:#334155; }
  * { box-sizing:border-box; }
  body { margin:0; font:14px/1.6 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--ink); display:flex; height:100vh; }
  aside { width:340px; min-width:340px; background:var(--panel); border-right:1px solid var(--line); overflow-y:auto; padding:16px; }
  main { flex:1; overflow-y:auto; padding:28px 40px; }
  h1 { font-size:20px; margin:0 0 12px; }
  .sub { color:var(--mut); font-size:12px; margin-bottom:16px; }
  #q { width:100%; padding:8px 10px; border-radius:8px; border:1px solid var(--line); background:var(--bg); color:var(--ink); margin-bottom:14px; }
  .doc-section h2 { font-size:12px; text-transform:uppercase; letter-spacing:.08em; color:var(--acc); margin:18px 0 6px; }
  .count { color:var(--mut); }
  .doc-section ul { list-style:none; margin:0 0 8px; padding:0; }
  .doc-section a { color:var(--ink); text-decoration:none; display:block; padding:3px 6px; border-radius:6px; }
  .doc-section a:hover { background:var(--bg); color:var(--acc); }
  .src { display:block; font-size:11px; color:var(--mut); font-family:ui-monospace, monospace; }
  .hidden { display:none !important; }
  .artifact { margin-bottom:10px; }
  .artifact strong { color:var(--acc); }
  .artifact p { margin:2px 0 0; color:var(--mut); font-size:12px; }
  .doc-body { max-width:960px; }
  .doc-body h1 { font-size:26px; border-bottom:1px solid var(--line); padding-bottom:8px; }
  .doc-body h2 { font-size:20px; margin-top:28px; border-bottom:1px solid var(--line); padding-bottom:4px; }
  .doc-body h3 { font-size:16px; margin-top:22px; }
  .doc-body code { background:var(--panel); padding:1px 5px; border-radius:4px; font-size:12px; }
  .doc-body pre { background:var(--panel); padding:12px; border-radius:8px; overflow-x:auto; }
  .doc-body pre code { background:none; padding:0; }
  .doc-body table { border-collapse:collapse; width:100%; margin:12px 0; }
  .doc-body th, .doc-body td { border:1px solid var(--line); padding:6px 10px; text-align:left; font-size:13px; }
  .doc-body th { background:var(--panel); }
  .doc-body blockquote { border-left:3px solid var(--acc); margin:10px 0; padding:2px 12px; color:var(--mut); }
  .doc-body a { color:var(--acc); }
  .stats { color:var(--mut); font-size:12px; margin-top:18px; border-top:1px solid var(--line); padding-top:10px; }
  #home h1 { font-size:28px; }
  #home .cards { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:12px; }
  .card { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:14px; }
  .card h3 { margin:0 0 4px; font-size:14px; }
  .card p { margin:0; color:var(--mut); font-size:12px; }
  @media (max-width:800px) { body { flex-direction:column; } aside { width:100%; min-width:0; max-height:40vh; } }
</style>
</head>
<body>
<aside>
  <h1>WMPC Docs</h1>
  <div class="sub">${model.stats.files} documents · ${(model.stats.bytes / 1024).toFixed(0)} KB · ${model.stats.sections} sections · ${model.stats.artifacts} artifacts · src ${model.sourceHash}</div>
  <input id="q" type="search" placeholder="Search titles, headings, excerpts…" autocomplete="off">
  <nav id="nav">${sectionsHtml}</nav>
  <div class="stats">Generated from committed sources — <code>npm --prefix backend run docs-portal:generate</code></div>
</aside>
<main id="main">
  <div id="home">
    <h1>WINDELS MarketPlace Community — Documentation Portal</h1>
    <p class="sub">STEP 212/233 artifact. Self-contained: all documentation rendered below, zero network, zero dependencies. Search in the sidebar.</p>
    <div class="cards">
      ${model.sections.map((s) => `<div class="card"><h3>${s.title}</h3><p>${s.entries.length} documents</p></div>`).join('')}
    </div>
    <h2>Generated artifacts</h2>
    <ul class="artifact-list">${artifactsHtml}</ul>
  </div>
  <div id="doc" class="doc-body hidden"></div>
</main>
<script>
window.WMPC_DOCS = {
${entriesJs}
};
const q = document.getElementById('q');
const nav = document.getElementById('nav');
const doc = document.getElementById('doc');
const home = document.getElementById('home');
function show(slug) {
  const html = window.WMPC_DOCS[slug];
  if (!html) return;
  doc.innerHTML = html;
  home.classList.add('hidden');
  doc.classList.remove('hidden');
  document.querySelectorAll('#nav a').forEach(a => a.style.fontWeight = a.dataset.slug === slug ? '700' : '');
  history.replaceState(null, '', '#' + slug);
  doc.scrollTop = 0;
  main.scrollTop = 0;
}
function home2() {
  doc.classList.add('hidden');
  home.classList.remove('hidden');
  document.querySelectorAll('#nav a').forEach(a => a.style.fontWeight = '');
  history.replaceState(null, '', '#');
}
q.addEventListener('input', () => {
  const t = q.value.trim().toLowerCase();
  document.querySelectorAll('#nav a').forEach(a => {
    const hay = (a.textContent + ' ' + a.dataset.slug).toLowerCase();
    a.classList.toggle('hidden', t !== '' && !hay.includes(t));
  });
  document.querySelectorAll('.doc-section').forEach(s => {
    const any = [...s.querySelectorAll('a')].some(a => !a.classList.contains('hidden'));
    s.classList.toggle('hidden', t !== '' && !any);
  });
});
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('#nav a');
  if (a) { ev.preventDefault(); show(a.dataset.slug); }
  const h = ev.target.closest('a[href="#"]');
  if (h) { ev.preventDefault(); home2(); }
});
if (location.hash && window.WMPC_DOCS[location.hash.slice(1)]) show(location.hash.slice(1));
</script>
</body>
</html>
`;
}

/* ------------------------------------------------------------------ *
 * 7. Emit.
 * ------------------------------------------------------------------ */
function main() {
  const model = buildModel();
  const html = buildHtml(model);
  const json = JSON.stringify(model, null, 2) + '\n';

  if (process.argv.includes('--check')) {
    let stale = false;
    for (const [rel, content] of [
      ['docs/portal/index.html', html],
      ['docs/portal/index.json', json],
    ]) {
      const p = path.join(REPO, rel);
      if (!existsSync(p)) {
        console.error(`❌ CHECK FAILED — ${rel} is missing. Run docs-portal:generate.`);
        stale = true;
        continue;
      }
      if (readFileSync(p, 'utf8') !== content) {
        console.error(`❌ CHECK FAILED — ${rel} is out of date. Run docs-portal:generate.`);
        stale = true;
      }
    }
    if (stale) process.exit(1);
    console.log(`✅ CHECK PASSED — docs portal in sync (${model.stats.files} docs · ${model.stats.sections} sections · ${model.stats.artifacts} artifacts). Internal only — nothing is published to the website.`);
    return;
  }

  mkdirSync(PORTAL_DIR, { recursive: true });
  writeFileSync(OUT_HTML, html);
  writeFileSync(OUT_JSON, json);
  console.log(`✅ Wrote docs/portal/index.html (${(html.length / 1024).toFixed(0)} KB)`);
  console.log(`✅ Wrote docs/portal/index.json (${(json.length / 1024).toFixed(0)} KB)`);
  console.log(`   ${model.stats.files} documents · ${model.stats.sections} sections · ${model.stats.artifacts} artifacts`);
  console.log('   Scope: internal engineering portal. Not published to the website (see /help).');
}

main();
