import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultBackendDir = path.resolve(__dirname, '..');

export function getPrismaDir(backendDir = defaultBackendDir) {
  return path.join(backendDir, 'prisma');
}

export function getPrismaDomainsDir(backendDir = defaultBackendDir) {
  return path.join(backendDir, 'prisma', 'domains');
}

/**
 * Returns ordered Prisma schema files:
 *   1. `prisma/schema.prisma` (generator + datasource configuration)
 *   2. `prisma/domains/*.prisma` in deterministic lexicographical order
 */
export function listPrismaSchemaFiles(backendDir = defaultBackendDir) {
  const prismaDir = getPrismaDir(backendDir);
  const baseFile = path.join(prismaDir, 'schema.prisma');
  const domainsDir = getPrismaDomainsDir(backendDir);
  const files = [];
  if (fs.existsSync(baseFile)) {
    files.push(baseFile);
  }
  if (fs.existsSync(domainsDir) && fs.statSync(domainsDir).isDirectory()) {
    const domainFiles = fs
      .readdirSync(domainsDir)
      .filter((f) => f.endsWith('.prisma'))
      .sort()
      .map((f) => path.join(domainsDir, f));
    files.push(...domainFiles);
  }
  if (files.length === 0) {
    throw new Error(`No Prisma schema files found under ${prismaDir}`);
  }
  return files;
}

/**
 * Returns `[filePath, content][]` tuples accepted natively by Prisma 6
 * `@prisma/internals` (`getDMMF({ datamodel })`, `getConfig({ datamodel })`).
 */
export function loadPrismaSchemaEntries(backendDir = defaultBackendDir) {
  return listPrismaSchemaFiles(backendDir).map((filePath) => [
    filePath,
    fs.readFileSync(filePath, 'utf8'),
  ]);
}

/**
 * Returns the combined Prisma datamodel text across `prisma/schema.prisma`
 * and all `prisma/domains/*.prisma` files in deterministic order.
 */
export function readCombinedPrismaSchema(backendDir = defaultBackendDir) {
  return loadPrismaSchemaEntries(backendDir)
    .map(([, content]) => content.replace(/\n+$/, ''))
    .join('\n\n')
    .concat('\n');
}
