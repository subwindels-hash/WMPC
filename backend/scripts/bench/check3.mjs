import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../src/config/prismaAdapter.js';
const prisma = new PrismaClient(prismaClientOptions());
for (const id of [6001, 6002, 9799]) {
  const p = await prisma.product.findUnique({ where: { id }, select: { id: true, status: true, tenant_id: true, vendor_id: true, slug: true } });
  console.log(JSON.stringify(p));
}
const minmax = await prisma.product.aggregate({ _min: { id: true }, _max: { id: true }, _count: true });
console.log(minmax);
await prisma.$disconnect();
