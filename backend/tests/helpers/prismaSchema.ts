import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '../..');

export function listPrismaSchemaFiles(root = backendRoot): string[] {
  const prismaDir = path.join(root, 'prisma');
  const baseFile = path.join(prismaDir, 'schema.prisma');
  const domainsDir = path.join(prismaDir, 'domains');
  const out: string[] = [];
  if (fs.existsSync(baseFile)) out.push(baseFile);
  if (fs.existsSync(domainsDir) && fs.statSync(domainsDir).isDirectory()) {
    for (const f of fs.readdirSync(domainsDir).filter((x) => x.endsWith('.prisma')).sort()) {
      out.push(path.join(domainsDir, f));
    }
  }
  return out;
}

export function loadPrismaSchemaEntries(root = backendRoot): Array<[string, string]> {
  return listPrismaSchemaFiles(root).map((filePath) => [filePath, fs.readFileSync(filePath, 'utf8')]);
}

export function readPrismaSchema(root = backendRoot): string {
  return loadPrismaSchemaEntries(root)
    .map(([, content]) => content.replace(/\n+$/, ''))
    .join('\n\n')
    .concat('\n');
}
