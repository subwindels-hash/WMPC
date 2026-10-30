/**
 * Repair product categories that describe the same thing.
 *
 *   npm run categories:normalize            # report only, changes nothing
 *   npm run categories:normalize -- --apply # move products, retire duplicates
 *
 * A bulk product upload used to create a category per distinct value in the
 * sheet's `category` column, so a supplier file that repeated
 * "Solar Agro Equipment" with a generated per-row suffix produced a family of
 * categories named like database keys. This script reports them, and with
 * `--apply` merges each family onto one canonical category:
 *
 *   • every product moves to the canonical row (nothing is deleted),
 *   • child categories are re-parented,
 *   • the duplicate row is deactivated and renamed to the human label.
 *
 * It prints the same plan in both modes, so a dry run shows exactly what an
 * apply will do.
 */
import { mergeDuplicateCategories } from '../src/services/categoryMaintenance.service.js';
import { prisma } from '../src/config/database.js';

const apply = process.argv.includes('--apply');

const result = await mergeDuplicateCategories({ dryRun: !apply });

if (!result.groups.length) {
  console.log('No duplicate product categories found.');
} else {
  console.log(`${apply ? 'Merged' : 'Would merge'} ${result.groups.length} duplicate categor${result.groups.length === 1 ? 'y' : 'ies'}:`);
  for (const group of result.groups) {
    console.log(`  • "${group.displayName}" — keep #${group.canonicalId}, retire #${group.duplicateIds.join(', #')}` +
      ` (${group.productCount} product${group.productCount === 1 ? '' : 's'}, ${group.childCount} child categor${group.childCount === 1 ? 'y' : 'ies'} moved)`);
  }
  if (!apply) console.log('\nNothing was changed. Re-run with --apply to repair the data.');
}

await prisma.$disconnect();
