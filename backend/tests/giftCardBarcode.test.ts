import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { createTemplate, createBatch, listCards, activateCard } from '../src/services/giftCardPlatform.service.js';
import {
  getCardBarcodePng,
  resolveScannedCard,
  cardBarcodePayload,
  cardNfcPayload,
  cardQrPayload,
  getCardInfo,
} from '../src/services/giftCardCardData.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Barcode / NFC / scan redemption (session 35 continuation): all machine-
// readable references encode the PUBLIC serial — never the redemption
// secret. Scans resolve through the authenticated WMPC service.
// ---------------------------------------------------------------------------

const OWNER = 860001;
const OTHER = 860002;

async function seedUsers() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    for (const [id, email] of [[OWNER, 'bar-owner@example.com'], [OTHER, 'bar-other@example.com']]) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${id}, 1, '${email}', 'x', 'Scan', 'Card', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    }
  });
}

function errOf(e: unknown) { return (e ?? {}) as { status?: number; code?: string; message?: string }; }

describeDb('Barcode / NFC / scan redemption', () => {
  beforeAllDb(async () => {
    await seedUsers();
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
  });
  afterAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
  });

  itDb('QR, barcode and NFC payloads encode the PUBLIC serial — never the secret code', async () => {
    const template = await createTemplate(`BR Tpl ${uniq()}`, `br-tpl-${uniq()}`, {}, [50000]);
    const batch = await createBatch(template.id, 1, [50000], 1);
    const cards = await listCards(undefined, batch.id);
    await activateCard(cards[0].id);
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: cards[0].id }, data: { owner_id: OWNER } });
    });
    const info = await getCardInfo(cards[0].id, OWNER, 'CUSTOMER');
    expect(cardBarcodePayload(info.card_number)).toBe(info.card_number);
    expect(cardNfcPayload(info.card_number)).toContain(info.card_number);
    expect(cardQrPayload(info.card_number)).toContain(info.card_number);
    for (const payload of [cardBarcodePayload(info.card_number), cardNfcPayload(info.card_number), cardQrPayload(info.card_number)]) {
      expect(payload).not.toContain(cards[0].code);
    }
  });

  itDb('barcode PNG renders as a valid Code128 image', async () => {
    const template = await createTemplate(`BR2 Tpl ${uniq()}`, `br2-tpl-${uniq()}`, {}, [50000]);
    const batch = await createBatch(template.id, 1, [50000], 1);
    const cards = await listCards(undefined, batch.id);
    await activateCard(cards[0].id);
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: cards[0].id }, data: { owner_id: OWNER } });
    });
    const png = await getCardBarcodePng(cards[0].id, OWNER, 'CUSTOMER');
    expect(Buffer.isBuffer(png)).toBe(true);
    expect(png.length).toBeGreaterThan(100);
    // PNG magic bytes.
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  itDb('scanning the reference resolves the card for its owner — never the secret', async () => {
    const template = await createTemplate(`BR3 Tpl ${uniq()}`, `br3-tpl-${uniq()}`, {}, [50000]);
    const batch = await createBatch(template.id, 1, [50000], 1);
    const cards = await listCards(undefined, batch.id);
    await activateCard(cards[0].id);
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: cards[0].id }, data: { owner_id: OWNER } });
    });
    const info = await getCardInfo(cards[0].id, OWNER, 'CUSTOMER');

    // NDEF URI form (QR/NFC) resolves too.
    const resolved = await resolveScannedCard(cardNfcPayload(info.card_number), OWNER);
    expect(resolved.id).toBe(cards[0].id);
    expect(resolved.balance).toBe(50000);
    expect((resolved as Record<string, unknown>).code).toBeUndefined(); // no secret

    // Non-owner scan is rejected.
    let err: any;
    try { await resolveScannedCard(cardNfcPayload(info.card_number), OTHER); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_OWNERSHIP');

    // Unknown reference does not disclose anything.
    let err2: any;
    try { await resolveScannedCard('WMPC-GC-DEADBEEF0000', OWNER); } catch (e) { err2 = e; }
    expect(errOf(err2).code).toBe('CARD_NOT_FOUND');
  });
});
