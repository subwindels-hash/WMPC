import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import { seedMarketplaceCategories } from '../prisma/marketplace-categories.js';

const prisma = new PrismaClient(prismaClientOptions());
async function main() {
  try {
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'wmpc' } });
    await seedMarketplaceCategories(prisma, tenant.id);
    console.log('Marketplace categories installed. Existing category settings and products were preserved.');
  } finally {
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
