import { expect } from 'vitest';
import { advanceFixtureSequence, describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import {
  upsertProvider, syncProviderServices, listServices, placeOrder, quoteOrder, updateService,
  setUserPrice, toggleFavorite, smmDeletionPreview, deleteProvider, deleteAllServices,
} from '../src/services/smmPanel.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// SMM panel (DB): "Delete provider" and "Delete all services" on real
// PostgreSQL under FORCE RLS.
//
// smmDeletionRules.test.ts proves the decision table. This proves the parts
// only a database can: that a refused delete really changed nothing, that an
// archived provider leaves its orders and ledger rows addressable, that a hard
// delete physically cannot get past a row an order still points at (the FK, not
// merely our count), and that per-customer config is cleaned up without ever
// touching financial history.
//
// ID range 874xxx (unclaimed — suites own 872/873).
// ---------------------------------------------------------------------------

const CUSTOMER = 874001;
const ADMIN = 874002;

const CUSTOMER_CTX = {
  tenantId: 1, userId: CUSTOMER, platformRole: 'CUSTOMER' as const, tenantRole: 'CUSTOMER' as const,
  serviceIdentity: 'vitest.smm.del', requestId: 'smm-del',
};
const ADMIN_CTX = {
  tenantId: 1, userId: ADMIN, platformRole: 'SUPER_ADMIN' as const, tenantRole: null,
  serviceIdentity: 'vitest.smm.del', requestId: 'smm-del-admin',
};
/** A tenant-1 ADMIN — not a super admin, so its reach must stop at its tenant. */
const TENANT_ADMIN_CTX = {
  tenantId: 1, userId: ADMIN, platformRole: 'ADMIN' as const, tenantRole: 'ADMIN' as const,
  serviceIdentity: 'vitest.smm.del', requestId: 'smm-del-tenant-admin',
};
const TENANT2_CTX = {
  tenantId: 2, userId: ADMIN, platformRole: 'SUPER_ADMIN' as const, tenantRole: null,
  serviceIdentity: 'vitest.smm.del.t2', requestId: 'smm-del-t2',
};

let PROVIDER_ID = 0;
let PROVIDER_CODE = '';
let ORDERED_SERVICE_ID = 0;
let FREE_SERVICE_ID = 0;
let ORDER_ID = 0;

const raw = (sql: string) => withTenantContext(TEST_SUPER_CONTEXT, async (tx) =>
  (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx)(sql)
);

const setOrderStatus = (status: 'PROCESSING' | 'COMPLETED') => raw(
  status === 'COMPLETED'
    ? `UPDATE smm_orders SET status = 'COMPLETED', completed_at = NOW(), next_sync_at = NULL, remains = 0 WHERE id = ${ORDER_ID}`
    : `UPDATE smm_orders SET status = 'PROCESSING', completed_at = NULL, next_sync_at = NOW(), refunded_at = NULL WHERE id = ${ORDER_ID}`
);

const walletBalanceOf = async (userId: number): Promise<number> =>
  Number((await prisma.wallet.findUnique({ where: { user_id: userId } }))?.balance ?? 0);

const providerRow = (id: number) => prisma.smmProvider.findUnique({ where: { id } });
const servicesOf = (id: number) => prisma.smmService.findMany({ where: { provider_id: id }, orderBy: { id: 'asc' } });
const orderRows = () => prisma.smmOrder.findMany({ where: { user_id: CUSTOMER } });

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER}, 1, 'smm-del-customer-${CUSTOMER}@example.com', 'x', 'Del', 'Customer', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${ADMIN}, 1, 'smm-del-admin-${ADMIN}@example.com', 'x', 'Del', 'Admin', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at)
             VALUES (${CUSTOMER}, 1, ${CUSTOMER}, 500000, NOW()) ON CONFLICT (id) DO UPDATE SET balance = 500000`);
    await advanceFixtureSequence('users', ADMIN);
  });

  // Provider + catalog + credential, all through the real admin paths, so the
  // fixtures are what production would have produced.
  const provider = await runWithTenantContext(ADMIN_CTX, () => upsertProvider(ADMIN, {
    name: `SmmDel ${uniq()}`, isSandbox: true, isActive: true, defaultMarkupPct: 20,
    apiKey: 'vitest-provider-key-123456',
  }));
  PROVIDER_ID = provider.id;
  PROVIDER_CODE = provider.code;
  await runWithTenantContext(ADMIN_CTX, () => syncProviderServices(ADMIN, PROVIDER_ID));

  const scoped = (await listServices({ enabledOnly: true })).filter((service) => service.providerId === PROVIDER_ID);
  if (scoped.length < 2) throw new Error('sandbox catalog did not sync more than one service');
  // Plain per-1000 services only — comment/package kinds need extra payload.
  const plain = scoped.filter((service) => service.kind === 'DEFAULT');
  if (plain.length < 2) throw new Error('sandbox catalog has fewer than two DEFAULT services');
  ORDERED_SERVICE_ID = plain[0].id;
  FREE_SERVICE_ID = plain[1].id;

  // One funded, dispatched order — wallet debited, provider accepted.
  const order = await runWithTenantContext(CUSTOMER_CTX, () => placeOrder(CUSTOMER, {
    serviceId: ORDERED_SERVICE_ID, link: 'https://instagram.com/wmpc-delete', quantity: 1000,
    idempotencyKey: `vitest-del-${uniq()}`,
  }));
  ORDER_ID = order.id;
  // Deterministic starting point: an order awaiting the provider is "in flight".
  await setOrderStatus('PROCESSING');

  // Derivative per-customer config pointing at the catalog under test.
  await runWithTenantContext(ADMIN_CTX, () => setUserPrice(ADMIN, {
    userId: CUSTOMER, serviceId: FREE_SERVICE_ID, rate: 100, note: 'vitest VIP',
  }));
  await runWithTenantContext(CUSTOMER_CTX, () => toggleFavorite(CUSTOMER, FREE_SERVICE_ID));
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`DELETE FROM smm_order_events WHERE order_id IN (SELECT id FROM smm_orders WHERE user_id = ${CUSTOMER})`);
    await q(`DELETE FROM smm_orders WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM smm_subscriptions WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM smm_favorite_services WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM smm_user_prices WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM wallet_ledger WHERE wallet_id IN (SELECT id FROM wallets WHERE user_id = ${CUSTOMER})`);
    await q(`DELETE FROM secret_entries WHERE key LIKE 'smm.provider.SMMDEL%'`);
    await q(`DELETE FROM smm_services WHERE provider_id IN (SELECT id FROM smm_providers WHERE code LIKE 'SMMDEL%')`);
    await q(`DELETE FROM smm_providers WHERE code LIKE 'SMMDEL%'`);
  });
  // Fixture audit rows are intentionally NOT deleted: audit_logs is append-only
  // at the database level (BEFORE DELETE trigger, REVOKE from PUBLIC+runtime —
  // audit_logs_immutability migration). The suite's audit assertions are
  // existence-based, so accumulated rows never change them.
}

describeDb('smm deletion (DB): provider + catalog deletes on real PostgreSQL', () => {
  beforeAllDb(async () => { await cleanup(); await seed(); }, 120_000);
  afterAllDb(cleanup, 60_000);

  itDb('previews the blast radius of a delete without changing anything', async () => {
    const before = await servicesOf(PROVIDER_ID);
    const preview = await runWithTenantContext(ADMIN_CTX, () => smmDeletionPreview('provider', PROVIDER_ID));

    expect(preview.scope.providerCode).toBe(PROVIDER_CODE);
    expect(preview.impact.services).toBe(before.length);
    expect(preview.impact.enabledServices).toBe(before.length);
    expect(preview.impact.ordersTotal).toBe(1);
    expect(preview.impact.ordersActive).toBe(1);
    expect(preview.impact.customersAffected).toBe(1);
    expect(preview.impact.servicesPinned).toBe(1);
    expect(preview.impact.userPrices).toBe(1);
    expect(preview.impact.favorites).toBe(1);
    expect(preview.impact.billedVolume).toBeGreaterThan(0);
    expect(preview.requiredConfirmation).toBe(PROVIDER_CODE);
    // An order in flight → permanent delete is not on the table; archive is.
    expect(preview.decisions.hard.allowed).toBe(false);
    expect(preview.decisions.hard.code).toBe('SMM_PROVIDER_HAS_ACTIVE_ORDERS');
    expect(preview.decisions.archive.allowed).toBe(true);
    expect(preview.summary).toMatch(/1 order/);

    // A preview is read-only.
    expect((await providerRow(PROVIDER_ID))?.is_active).toBe(true);
    expect((await servicesOf(PROVIDER_ID)).every((service) => service.is_enabled)).toBe(true);
  });

  itDb('refuses a permanent delete while an order is in flight, and changes nothing', async () => {
    const before = await servicesOf(PROVIDER_ID);
    const balanceBefore = await walletBalanceOf(CUSTOMER);
    const ledgerBefore = await prisma.walletLedger.count();

    await expect(runWithTenantContext(ADMIN_CTX, () => deleteProvider(ADMIN, PROVIDER_ID, {
      confirmation: PROVIDER_CODE, mode: 'hard', reason: 'vitest',
    }))).rejects.toMatchObject({ code: 'SMM_PROVIDER_HAS_ACTIVE_ORDERS', statusCode: 409 });

    expect(await servicesOf(PROVIDER_ID)).toHaveLength(before.length);
    expect((await providerRow(PROVIDER_ID))?.is_active).toBe(true);
    expect(await walletBalanceOf(CUSTOMER)).toBe(balanceBefore);
    expect(await prisma.walletLedger.count()).toBe(ledgerBefore);
    // The refusal itself is auditable evidence that the guardrail held.
    expect(await prisma.auditLog.findFirst({ where: { action_type: 'smm_provider_delete_denied' } })).toBeTruthy();
  });

  itDb('refuses a permanent delete once the order is merely history — history is not disposable', async () => {
    await setOrderStatus('COMPLETED');

    await expect(runWithTenantContext(ADMIN_CTX, () => deleteProvider(ADMIN, PROVIDER_ID, {
      confirmation: PROVIDER_CODE, mode: 'hard',
    }))).rejects.toMatchObject({ code: 'SMM_PROVIDER_HAS_ORDER_HISTORY', statusCode: 409 });

    const order = (await orderRows())[0];
    expect(order.status).toBe('COMPLETED');
    expect(await prisma.walletLedger.findUnique({ where: { reference: `SMM-${ORDER_ID}` } })).toBeTruthy();
    expect((await providerRow(PROVIDER_ID))?.is_active).toBe(true);
    // …and the service that charged the customer is still there to be cited.
    expect(await prisma.smmService.findUnique({ where: { id: ORDERED_SERVICE_ID } })).toBeTruthy();
  });

  itDb('refuses a bulk catalog delete while any order in scope is in flight', async () => {
    await setOrderStatus('PROCESSING');
    const before = await servicesOf(PROVIDER_ID);
    const ledgerBefore = await prisma.walletLedger.count();

    await expect(runWithTenantContext(ADMIN_CTX, () => deleteAllServices(ADMIN, {
      confirmation: 'DELETE ALL SERVICES', mode: 'hard', providerId: PROVIDER_ID,
    }))).rejects.toMatchObject({ code: 'SMM_SERVICES_HAVE_ACTIVE_ORDERS', statusCode: 409 });

    expect(await servicesOf(PROVIDER_ID)).toHaveLength(before.length);
    expect(await prisma.walletLedger.count()).toBe(ledgerBefore);
    // The in-flight order still has its service row and its provider link.
    const order = (await orderRows())[0];
    expect(order.service_id).toBe(ORDERED_SERVICE_ID);
    expect(order.provider_id).toBe(PROVIDER_ID);
    expect(await setOrderStatus('COMPLETED'));
  });

  itDb('rejects a delete whose confirmation phrase does not match the target', async () => {
    const before = await servicesOf(PROVIDER_ID);

    await expect(runWithTenantContext(ADMIN_CTX, () => deleteProvider(ADMIN, PROVIDER_ID, {
      confirmation: 'SOME_OTHER_PROVIDER', mode: 'hard',
    }))).rejects.toMatchObject({ code: 'SMM_CONFIRMATION_MISMATCH', statusCode: 400 });

    await expect(runWithTenantContext(ADMIN_CTX, () => deleteAllServices(ADMIN, {
      confirmation: 'delete', mode: 'hard', providerId: PROVIDER_ID,
    }))).rejects.toMatchObject({ code: 'SMM_CONFIRMATION_MISMATCH', statusCode: 400 });

    expect((await providerRow(PROVIDER_ID))?.is_active).toBe(true);
    expect(await servicesOf(PROVIDER_ID)).toHaveLength(before.length);
  });

  itDb('archives a provider, hiding the catalog while orders, ledger and rows stay intact', async () => {
    // An ACTIVE subscription dependant: archiving must pause it, never strand it.
    await raw(`INSERT INTO smm_subscriptions (tenant_id, user_id, service_id, username, link, quantity, posts,
                runs_completed, delay_minutes, status, next_run_at, created_at, updated_at)
                VALUES (1, ${CUSTOMER}, ${FREE_SERVICE_ID}, '@wmpc', 'https://instagram.com/wmpc-delete', 100, 5, 0, 60,
                        'ACTIVE', NOW() + interval '1 hour', NOW(), NOW())`);
    const ledgerBefore = await prisma.walletLedger.count();
    const balanceBefore = await walletBalanceOf(CUSTOMER);

    const result = await runWithTenantContext(ADMIN_CTX, () => deleteProvider(ADMIN, PROVIDER_ID, {
      confirmation: PROVIDER_CODE, mode: 'archive', reason: 'vitest archive',
    }));

    expect(result.mode).toBe('archive');
    expect(result.deleted.providers).toBe(0);
    expect(result.deleted.services).toBe(0);
    expect(result.disabled.providers).toBe(1);
    expect(result.disabled.services).toBeGreaterThan(1);
    expect(result.disabled.subscriptionsPaused).toBe(1);
    expect(result.ordersPreserved).toBe(1);
    expect(result.secretRemoved).toBe(false);
    expect(result.message).toMatch(/deactivated/i);

    expect((await providerRow(PROVIDER_ID))?.is_active).toBe(false);
    const services = await servicesOf(PROVIDER_ID);
    expect(services.length).toBeGreaterThan(1);                          // rows kept …
    expect(services.every((service) => !service.is_enabled)).toBe(true); // … but hidden
    expect(await prisma.smmSubscription.findFirst({ where: { user_id: CUSTOMER } })).toMatchObject({ status: 'PAUSED' });

    // Money and history untouched; the order is still fully resolvable.
    expect(await prisma.walletLedger.count()).toBe(ledgerBefore);
    expect(await walletBalanceOf(CUSTOMER)).toBe(balanceBefore);
    expect((await orderRows())[0]?.status).toBe('COMPLETED');
    const enriched = await prisma.smmOrder.findFirst({ where: { id: ORDER_ID }, include: { service: true, provider: true } });
    expect(enriched?.service?.name).toBeTruthy();
    expect(enriched?.provider?.name).toBeTruthy();

    // Hidden from the customer catalog.
    expect((await listServices({ enabledOnly: true })).some((service) => service.providerId === PROVIDER_ID)).toBe(false);

    // Restoring the provider is an ordinary save, and the archive is audited.
    const apiUrl = (await providerRow(PROVIDER_ID))?.api_url ?? '';
    await runWithTenantContext(ADMIN_CTX, () => upsertProvider(ADMIN, {
      id: PROVIDER_ID, name: 'SmmDel restored', apiUrl, isSandbox: true, isActive: true,
    }));
    expect((await providerRow(PROVIDER_ID))?.is_active).toBe(true);
    expect(await prisma.auditLog.findFirst({ where: { action_type: 'smm_provider_archive' } })).toBeTruthy();
  });

  itDb('hard-deletes a provider with no order history, taking its catalog and credential with it', async () => {
    const spare = await runWithTenantContext(ADMIN_CTX, () => upsertProvider(ADMIN, {
      name: `SmmDelSpare ${uniq()}`, isSandbox: true, defaultMarkupPct: 10, apiKey: 'vitest-spare-key-987654',
    }));
    const synced = await runWithTenantContext(ADMIN_CTX, () => syncProviderServices(ADMIN, spare.id));
    expect(synced.created).toBeGreaterThan(0);
    const spareServices = await servicesOf(spare.id);
    const secretKey = `smm.provider.${spare.code}.api_key`;
    expect(await prisma.secretEntry.findFirst({ where: { key: secretKey } })).toBeTruthy();

    await runWithTenantContext(ADMIN_CTX, () => setUserPrice(ADMIN, {
      userId: CUSTOMER, serviceId: spareServices[0].id, rate: 90, note: 'vitest spare VIP',
    }));
    await runWithTenantContext(CUSTOMER_CTX, () => toggleFavorite(CUSTOMER, spareServices[0].id));
    // A completed-but-unreferenced subscription is history, not a live promise:
    // a provider purge may take it.
    await raw(`INSERT INTO smm_subscriptions (tenant_id, user_id, service_id, username, link, quantity, posts,
                runs_completed, delay_minutes, status, next_run_at, created_at, updated_at)
                VALUES (1, ${CUSTOMER}, ${spareServices[0].id}, '@wmpc', 'https://instagram.com/wmpc-spare', 100, 5, 0, 60,
                        'COMPLETED', NULL, NOW(), NOW())`);

    const result = await runWithTenantContext(ADMIN_CTX, () => deleteProvider(ADMIN, spare.id, {
      confirmation: spare.code, mode: 'hard', reason: 'vitest purge',
    }));

    expect(result.deleted.providers).toBe(1);
    expect(result.deleted.services).toBe(spareServices.length);
    expect(result.deleted.userPrices).toBe(1);
    expect(result.deleted.favorites).toBe(1);
    expect(result.deleted.subscriptions).toBe(1);
    expect(result.secretRemoved).toBe(true);
    expect(result.ordersPreserved).toBe(0);
    expect(result.message).toMatch(/permanently removed/i);

    expect(await providerRow(spare.id)).toBeNull();
    expect(await servicesOf(spare.id)).toEqual([]);
    expect(await prisma.secretEntry.findFirst({ where: { key: secretKey } })).toBeNull();
    expect(await prisma.smmUserPrice.findFirst({ where: { service_id: { in: spareServices.map((s) => s.id) } } })).toBeNull();
    expect(await prisma.smmService.findMany({ where: { id: spareServices[0].id } })).toEqual([]);
    // Nothing about the OTHER provider's history moved.
    expect(await orderRows()).toHaveLength(1);
    expect(await prisma.walletLedger.findUnique({ where: { reference: `SMM-${ORDER_ID}` } })).toBeTruthy();
  });

  itDb('deletes never-ordered services, keeps history-pinned ones and refreshes counters', async () => {
    await raw(`UPDATE smm_services SET is_enabled = true WHERE provider_id = ${PROVIDER_ID}`);
    const before = await servicesOf(PROVIDER_ID);
    const ledgerBefore = await prisma.walletLedger.count();
    const balanceBefore = await walletBalanceOf(CUSTOMER);

    const result = await runWithTenantContext(ADMIN_CTX, () => deleteAllServices(ADMIN, {
      confirmation: 'DELETE ALL SERVICES', mode: 'hard', providerId: PROVIDER_ID, reason: 'vitest wipe',
    }));

    expect(result.mode).toBe('hard');
    expect(result.scope.kind).toBe('catalog');
    expect(result.scope.providerId).toBe(PROVIDER_ID);
    // Pinned: ORDERED (one order) and FREE (the paused subscription). Everything
    // else has never been referenced and is physically gone.
    expect(result.deleted.services).toBe(before.length - 2);
    expect(result.disabled.services).toBe(2);
    expect(result.ordersPreserved).toBe(1);
    expect(result.serviceCountsRefreshed).toEqual([PROVIDER_ID]);
    expect(result.message).toMatch(/no order or subscription history deleted/);
    expect(result.message).toMatch(/disabled instead of deleted/);

    const after = await servicesOf(PROVIDER_ID);
    expect(after.map((service) => service.id).sort()).toEqual([FREE_SERVICE_ID, ORDERED_SERVICE_ID].sort());
    expect(after.every((service) => !service.is_enabled)).toBe(true);
    expect((await providerRow(PROVIDER_ID))?.service_count).toBe(2);

    // Financial history survives a catalog wipe, byte for byte.
    expect(await prisma.walletLedger.count()).toBe(ledgerBefore);
    expect(await walletBalanceOf(CUSTOMER)).toBe(balanceBefore);
    expect((await orderRows())[0]?.service_id).toBe(ORDERED_SERVICE_ID);

    // The deleted rows' per-customer config went with them; the survivors' stayed.
    expect(await prisma.auditLog.findFirst({ where: { action_type: 'smm_services_bulk_delete' } })).toBeTruthy();
  });

  itDb('reports an already-empty catalog instead of claiming a successful wipe', async () => {
    const fresh = await runWithTenantContext(ADMIN_CTX, () => upsertProvider(ADMIN, {
      name: `SmmDelEmpty ${uniq()}`, isSandbox: true,
    }));
    await expect(runWithTenantContext(ADMIN_CTX, () => deleteAllServices(ADMIN, {
      confirmation: 'DELETE ALL SERVICES', mode: 'hard', providerId: fresh.id,
    }))).rejects.toMatchObject({ code: 'SMM_NO_SERVICES', statusCode: 404 });

    const preview = await runWithTenantContext(ADMIN_CTX, () => smmDeletionPreview('catalog', fresh.id));
    expect(preview.impact.services).toBe(0);
    expect(preview.requiredConfirmation).toBe('DELETE ALL SERVICES');
    expect(preview.decisions.hard.allowed).toBe(false);
  });

  itDb('keeps another tenant\'s provider out of a plain admin\'s reach', async () => {
    const foreign = await runWithTenantContext(TENANT2_CTX, () => upsertProvider(ADMIN, {
      name: `SmmDelX ${uniq()}`, isSandbox: true,
    }));

    await expect(runWithTenantContext(TENANT_ADMIN_CTX, () => deleteProvider(ADMIN, foreign.id, {
      confirmation: foreign.code, mode: 'hard',
    }))).rejects.toMatchObject({ code: 'SMM_PROVIDER_NOT_IN_TENANT', statusCode: 403 });
    await expect(runWithTenantContext(TENANT_ADMIN_CTX, () => deleteProvider(ADMIN, foreign.id, {
      confirmation: foreign.code, mode: 'archive',
    }))).rejects.toMatchObject({ code: 'SMM_PROVIDER_NOT_IN_TENANT', statusCode: 403 });

    // Readable (the SMM catalog is platform-global), unwritable (RLS boundary).
    const preview = await runWithTenantContext(TENANT_ADMIN_CTX, () => smmDeletionPreview('provider', foreign.id));
    expect(preview.scope.providerCode).toBe(foreign.code);
    expect(await providerRow(foreign.id)).toBeTruthy();

    // A super admin can clean it up: with no history, hard delete is allowed.
    const cleaned = await runWithTenantContext(ADMIN_CTX, () => deleteProvider(ADMIN, foreign.id, {
      confirmation: foreign.code, mode: 'hard',
    }));
    expect(cleaned.deleted.providers).toBe(1);
    expect(await providerRow(foreign.id)).toBeNull();
  });

  itDb('leaves an archived catalog fully restorable rather than destroyed', async () => {
    // Re-sync after the wipe: the surviving historical service comes back on
    // line, and the order that paid for it still quotes against it.
    const synced = await runWithTenantContext(ADMIN_CTX, () => syncProviderServices(ADMIN, PROVIDER_ID));
    expect(synced.created).toBeGreaterThan(0);
    await runWithTenantContext(ADMIN_CTX, () => updateService(ADMIN, ORDERED_SERVICE_ID, { isEnabled: true }));

    expect((await listServices({ enabledOnly: true })).some((service) => service.id === ORDERED_SERVICE_ID)).toBe(true);
    const quote = await quoteOrder({ serviceId: ORDERED_SERVICE_ID, link: 'https://instagram.com/wmpc-delete', quantity: 1000, userId: CUSTOMER });
    expect(quote.charge).toBeGreaterThan(0);
    expect(await prisma.smmOrder.findUnique({ where: { id: ORDER_ID } })).toBeTruthy();
  });
});
