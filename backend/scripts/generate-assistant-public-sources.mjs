#!/usr/bin/env node
// Compile the actual public UI help/navigation sources, never internal docs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
function load(name) {
  const source = path.join(root, 'frontend/src/lib', name);
  const code = ts.transpileModule(fs.readFileSync(source, 'utf8'), { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: specifier => {
    if (specifier !== './pageRoutes.json') throw new Error('Unexpected public source dependency');
    return JSON.parse(fs.readFileSync(path.join(root, 'frontend/src/lib/pageRoutes.json'), 'utf8'));
  } }, { filename: source });
  return exports;
}
const help = load('helpCenter.ts').ALL_HELP_ARTICLES.map(row => ({ type: 'website-help', title: row.title, body: row.blocks.flatMap(block => block.text ?? block.items ?? []).join(' '), url: `/help/${row.slug}`, keywords: row.keywords }));
const navigation = load('pageDiscovery.ts').pageRegistry.filter(row => row.status === 'implemented' && !row.audience.some(role => ['admin', 'super-admin', 'delivery'].includes(role)));
const output = path.join(root, 'backend/src/data/assistantPublicSources.json');
const content = JSON.stringify({ help, navigation }, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== content) { console.error('Assistant public source snapshot is stale. Run npm run assistant:sources:generate.'); process.exit(1); }
  console.log(`Assistant public sources synchronized: ${help.length} help articles, ${navigation.length} navigation entries`);
} else { fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, content); console.log(`Generated ${output}`); }
