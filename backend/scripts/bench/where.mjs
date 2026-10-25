import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../src/config/prismaAdapter.js';
const prisma = new PrismaClient(prismaClientOptions());
const terms = ['wireless', 'wireless headphones', 'headphone'];
function fullWhere() {
  return { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' }, OR: terms.flatMap((term) => [
    { name: { contains: term, mode: 'insensitive' } },
    { description: { contains: term, mode: 'insensitive' } },
    { tags: { has: term } },
    { category: { name: { contains: term, mode: 'insensitive' } } },
    { vendor: { vendor_profile: { business_name: { contains: term, mode: 'insensitive' } } } },
    { vendor: { vendor_profile: { what_are_you_selling: { contains: term, mode: 'insensitive' } } } },
  ]) };
}
function leanWhere() {
  return { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' }, OR: terms.flatMap((term) => [
    { name: { contains: term, mode: 'insensitive' } },
    { description: { contains: term, mode: 'insensitive' } },
    { tags: { has: term } },
  ]) };
}
async function time(label, fn) {
  await fn(); // warm
  const t = [];
  for (let i = 0; i < 10; i++) { const s = performance.now(); await fn(); t.push(performance.now() - s); }
  t.sort((a,b)=>a-b);
  console.log(`${label}: median ${t[5].toFixed(1)}ms min ${t[0].toFixed(1)}ms`);
}
await time('FULL where findMany ', () => prisma.product.findMany({ where: fullWhere(), take: 20, select: { id: true } }));
await time('LEAN where findMany ', () => prisma.product.findMany({ where: leanWhere(), take: 20, select: { id: true } }));
await time('FULL where count    ', () => prisma.product.count({ where: fullWhere() }));
await time('LEAN where count    ', () => prisma.product.count({ where: leanWhere() }));
await time('tx GUC overhead     ', () => prisma.$transaction(async (tx) => {
  await tx.$executeRawUnsafe('SET LOCAL ROLE "wmpc_runtime"');
  for (const k of ['app.tenant_id','app.user_id','app.platform_role','app.tenant_role','app.service_identity']) {
    await tx.$executeRawUnsafe('SELECT set_config($1, $2, $3)', k, '', true);
  }
  return tx.product.findFirst({ where: { id: 9001 }, select: { id: true } });
}));
await prisma.$disconnect();
