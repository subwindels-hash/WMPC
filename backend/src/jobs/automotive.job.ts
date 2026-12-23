import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { expireReservations } from '../services/automotive/orders.service.js';

const prisma = new PrismaClient(prismaClientOptions());

/** Refund lapsed vehicle reservations for every active tenant. */
export async function runAutomotiveExpirySweep(): Promise<void> {
  const tenants = await prisma.tenant.findMany({ where: { status: 'ACTIVE' }, select: { id: true } });
  for (const { id } of tenants) await expireReservations(id);
}
