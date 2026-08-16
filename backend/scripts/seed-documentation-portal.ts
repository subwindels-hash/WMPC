// ============================================================
// WMPC — Documentation portal seed (STEP 212/233)
//
// Populates the 16-volume documentation library (documentation_volumes /
// documentation_pages, exposed via /api/v1/documentation/*) from the
// generated portal catalog (docs/portal/index.json).
//
// DB-GATED: requires a live DATABASE_URL (staging/production). It runs
// through the tenant-scoped service wrappers, so it must be executed with
// tenant context available (or platform context, see config/database.ts).
//
// Usage: DATABASE_URL=... npx tsx scripts/seed-documentation-portal.ts [--dry-run]
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createVolume,
  listVolumes,
  addDocPage,
  listDocPages,
  volumeForTopic,
} from '../src/services/documentationArchitecture.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.join(__dirname, '..', '..', 'docs', 'portal', 'index.json');

/** Section → default volume (used when volumeForTopic finds no topic). */
const SECTION_VOLUME: Record<string, number> = {
  platform: 1,
  commerce: 2,
  progress: 1,
  specs: 1,
  api: 9,
  sdks: 8,
  ops: 11,
  security: 6,
};

/** Map a catalog entry to its 16-volume-library volume. */
export function volumeForEntry(entry: { title: string; source: string; section?: string }): number {
  const byTopic = volumeForTopic(`${entry.title} ${entry.source}`);
  if (byTopic !== null) return byTopic;
  return SECTION_VOLUME[entry.section ?? ''] ?? 1;
}

async function main() {
  if (!fs.existsSync(catalogPath)) {
    console.error('❌ docs/portal/index.json missing — run `npm --prefix backend run docs-portal:generate` first.');
    process.exit(1);
  }
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const dryRun = process.argv.includes('--dry-run');
  const entries = catalog.sections.flatMap((s: { id: string; entries: unknown[] }) =>
    s.entries.map((e: { title: string; source: string }) => ({ ...e, section: s.id })),
  );

  // 1. Ensure the 16 volumes exist.
  const existing = await listVolumes();
  const existingVolumes = new Set(existing.map((v) => v.volume));
  const volumes: Record<number, number> = {}; // volume -> id
  for (let volume = 1; volume <= 16; volume += 1) {
    if (existingVolumes.has(volume)) {
      volumes[volume] = existing.find((v) => v.volume === volume)!.id;
    } else if (!dryRun) {
      const created = await createVolume(volume, `Volume ${volume}`);
      volumes[volume] = created.id;
      console.log(`  + volume ${volume} created`);
    }
  }

  // 2. Add pages that are not already present (slug-keyed).
  let added = 0;
  let skipped = 0;
  for (const entry of entries) {
    const volume = volumeForEntry(entry);
    const volumeId = volumes[volume];
    if (!volumeId) {
      if (dryRun) {
        skipped += 1;
        continue;
      }
      // volume row absent in dry-run mode only
      skipped += 1;
      continue;
    }
    const pages = await listDocPages(volumeId);
    if (pages.some((p) => p.slug === entry.slug)) {
      skipped += 1;
      continue;
    }
    if (dryRun) {
      added += 1;
      continue;
    }
    await addDocPage(volumeId, entry.title, entry.slug, entry.excerpt);
    added += 1;
  }

  console.log(`✅ Documentation library seed complete${dryRun ? ' (DRY RUN)' : ''}:`);
  console.log(`   entries: ${entries.length} · added: ${added} · already-present/skipped: ${skipped}`);
}

main().catch((err) => {
  console.error('❌ Seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
