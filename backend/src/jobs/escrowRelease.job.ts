import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Escrow Release Job
 * Runs periodically to auto-release escrow for delivered orders past the auto_release_at date.
 */
export async function runEscrowReleaseJob() {
  console.log('[EscrowReleaseJob] Running...');

  const now = new Date();

  const readyToRelease = await prisma.escrowLedger.findMany({
    where: {
      status: 'HELD',
      auto_release_at: { lte: now },
    },
    include: { order: true },
  });

  let released = 0;
  let errors = 0;

  for (const escrow of readyToRelease) {
    try {
      if (escrow.order.status === 'DELIVERED' || escrow.order.status === 'COMPLETED') {
        const amountToRelease = Number(escrow.amount_held) - Number(escrow.amount_released);

        const vendorWallet = await prisma.wallet.findUnique({
          where: { user_id: escrow.order.vendor_id },
        });

        if (vendorWallet) {
          const balanceBefore = vendorWallet.balance;
          const balanceAfter = Number(balanceBefore) + amountToRelease;

          await prisma.$transaction(async (tx: any) => {
            await tx.escrowLedger.update({
              where: { id: escrow.id },
              data: {
                amount_released: escrow.amount_held,
                status: 'RELEASED',
                release_reason: 'Auto-released after delivery confirmation period',
                released_at: now,
                events: {
                  create: {
                    event_type: 'release',
                    amount: amountToRelease,
                    performed_by: 0,
                    note: 'Auto-released by escrow release job',
                  },
                },
              },
            });

            await tx.wallet.update({
              where: { id: vendorWallet.id },
              data: { balance: balanceAfter },
            });

            await tx.walletLedger.create({
              data: {
                wallet_id: vendorWallet.id,
                type: 'CREDIT',
                category: 'ESCROW_RELEASE',
                amount: amountToRelease,
                balance_before: balanceBefore,
                balance_after: balanceAfter,
                description: `Auto-released escrow for order #${escrow.order.order_number}`,
                related_entity: 'order',
                related_entity_id: escrow.order_id,
              },
            });

            await tx.order.update({
              where: { id: escrow.order_id },
              data: { status: 'COMPLETED' },
            });
          });

          released++;
        }
      }
    } catch (err) {
      console.error(`[EscrowReleaseJob] Error releasing escrow ${escrow.id}:`, err);
      errors++;
    }
  }

  console.log(`[EscrowReleaseJob] Done. Released: ${released}, Errors: ${errors}`);
  return { released, errors, checked: readyToRelease.length };
}
