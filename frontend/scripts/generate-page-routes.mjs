import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, '../src/app');
const output = path.resolve(scriptDir, '../src/lib/pageRoutes.json');
const assistantSourcesScript = path.resolve(scriptDir, '../../backend/scripts/generate-assistant-public-sources.mjs');
async function pages(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    if (entry.name.startsWith('(') || entry.name.startsWith('@')) {
      if (entry.isDirectory()) found.push(...await pages(path.join(directory, entry.name), prefix));
      continue;
    }
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await pages(full, `${prefix}/${entry.name}`));
    else if (entry.name === 'page.tsx' || entry.name === 'page.ts') found.push(prefix || '/');
  }
  return found;
}
const generated = `${JSON.stringify([...new Set(await pages(root))].sort(), null, 2)}\n`;
if (process.argv.includes('--check')) {
  const current = await readFile(output, 'utf8').catch(() => '');
  if (current !== generated) {
    console.error('Page route inventory is stale. Run npm run routes:generate.');
    process.exitCode = 1;
  }
} else {
  await writeFile(output, generated);
  if (existsSync(assistantSourcesScript)) {
    execFileSync(process.execPath, [assistantSourcesScript], { stdio: 'inherit' });
  }
}
