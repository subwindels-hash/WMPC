import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../src/config/prismaAdapter.js';
const prisma = new PrismaClient(prismaClientOptions());
const terms = ['wireless', 'wireless headphones', 'headphone'];
const or = terms.flatMap((term) => [
  { name: { contains: term, mode: 'insensitive' } },
  { description: { contains: term, mode: 'insensitive' } },
  { tags: { has: term } },
  { category: { name: { contains: term, mode: 'insensitive' } } },
  { vendor: { vendor_profile: { business_name: { contains: term, mode: 'insensitive' } } } },
  { vendor: { vendor_profile: { what_are_you_selling: { contains: term, mode: 'insensitive' } } } },
]);
const where = { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' }, OR: or };
const t0 = performance.now();
const rows = await prisma.product.findMany({ where, take: 20, orderBy: [{ sales_count: 'desc' }, { created_at: 'desc' }], select: { id: true } });
const t1 = performance.now();
const count = await prisma.product.count({ where });
const t2 = performance.now();
console.log(`findMany: ${(t1-t0).toFixed(1)}ms rows=${rows.length}, count: ${(t2-t1).toFixed(1)}ms total=${count}`);
// Simpler name-only ILIKE
const t3 = performance.now();
const rows2 = await prisma.product.findMany({ where: { status: 'ACTIVE', OR: [{ name: { contains: 'wireless', mode: 'insensitive' } }, { tags: { has: 'wireless' } }] }, take: 20, select: { id: true } });
const t4 = performance.now();
console.log(`name/tags-only findMany: ${(t4-t3).toFixed(1)}ms rows=${rows2.length}`);
await prisma.$disconnect();
