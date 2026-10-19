import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, runInTenant, uniq } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  getConfigurationOverview,
  putSecret,
  retireSecret,
  reactivateSecret,
  putPlatformSetting,
  saveIntegrationConfig,
} from '../src/services/superAdmin/superAdminConfiguration.service.js';
import { describeSecrets, encryptSecret, decryptSecret, secretsMasterKey } from '../src/services/secretsKeyManagement.service.js';
import { TEST_TENANT_CONTEXT } from './dbGate.js';

const prisma = tenantPrisma();
const ACTOR = 874101; // unclaimed range (SMM deletion suite owns 874001+)
const PREFIX = `test.sabox.${uniq()}`;

// ---------------------------------------------------------------------------
// Super Admin configuration (DB): the vault and settings writes against real
// PostgreSQL under FORCE RLS.
//
// The registry test proves the screen's shape. This proves the three properties
// that only a database can decide: a secret is stored encrypted and is never
// readable through the status path, a credential that does not decrypt under the
// current master key is surfaced rather than silently trusted, and retiring a
// credential is reversible while a hard delete is not.
// ---------------------------------------------------------------------------

const q = (sql: string) =>
  withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const raw = tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> };
    return raw.$executeRawUnsafe(sql);
  });

const row = (key: string) =>
  withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.secretEntry.findUnique({ where: { key } }));

describeDb('super admin configuration — vault', () => {
  beforeAllDb(async () => {
    await q(`DELETE FROM secret_entries WHERE key LIKE '${PREFIX}%'`);
  }, 30_000);

  afterAllDb(async () => {
    await q(`DELETE FROM secret_entries WHERE key LIKE '${PREFIX}%'`);
  }, 30_000);

  itDb('stores a secret encrypted and returns only a masked tail', async () => {
    const key = `${PREFIX}.twilio_auth_token`;
    const plaintext = 'super-secret-value-9f3a';

    const described = await runInTenant(() => putSecret(ACTOR, key, plaintext, { category: 'api' }), TEST_SUPER_CONTEXT);

    // What the caller gets back is a descriptor, not the value.
    expect(JSON.stringify(described)).not.toContain(plaintext);
    expect((described as { masked?: string }).masked).toBe('••••9f3a');

    const stored = await row(key);
    expect(stored).not.toBeNull();
    // Ciphertext at rest: the plaintext must not appear anywhere in the column.
    expect(stored!.encrypted_value).not.toContain(plaintext);
    expect(stored!.encrypted_value).toMatch(/^[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/);
    // …and it round-trips under the same key the consumers resolve.
    expect(decryptSecret(stored!.encrypted_value, secretsMasterKey())).toBe(plaintext);
  }, 30_000);

  itDb('rejects an empty value instead of silently blanking a stored credential', async () => {
    const key = `${PREFIX}.blank`;
    await putSecret(ACTOR, key, 'first-value', { category: 'api' });
    await expect(runInTenant(() => putSecret(ACTOR, key, '   '), TEST_SUPER_CONTEXT)).rejects.toMatchObject({ statusCode: 400 });
    // The original is still there and still readable.
    expect(decryptSecret((await row(key))!.encrypted_value, secretsMasterKey())).toBe('first-value');
  }, 30_000);

  itDb('reports a credential encrypted under a different master key as unreadable, not present', async () => {
    const key = `${PREFIX}.wrong_key`;
    // Simulate the historical bug: a row written with a key the readers do not use.
    const orphan = encryptSecret('written-with-a-different-key', 'some-other-master-key');
    await q(
      `INSERT INTO secret_entries (key, encrypted_value, category, is_active, created_at, updated_at)
       VALUES ('${key}', '${orphan}', 'api', true, now(), now())`
    );

    const described = await describeSecrets([key]);
    const entry = described.get(key)!;
    expect(entry).toBeDefined();
    expect(entry.readable).toBe(false);
    expect(entry.masked).toBeNull();
    // Re-saving repairs it, which is the fix the UI offers.
    await putSecret(ACTOR, key, 'now-correct', { category: 'api' });
    expect((await describeSecrets([key])).get(key)!.readable).toBe(true);
  }, 30_000);

  itDb('surfaces stored_unusable in the overview for a credential nothing can decrypt', async () => {
    // Uses a throwaway SMM panel rather than a real provider's key, so the test
    // owns every row it touches and cannot race another file.
    const code = `SABOXBAD${uniq().replace(/[^0-9]/g, '').slice(-5)}`;
    const key = `smm.provider.${code}.api_key`;
    const created = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.smmProvider.create({
        data: { tenant_id: 1, code, name: `Unreadable key panel ${code}`, api_url: 'https://panel.example.test/api/v2', is_active: true },
      })
    );
    const orphan = encryptSecret('not-our-key', 'unrelated-master-key');
    await q(
      `INSERT INTO secret_entries (key, encrypted_value, category, is_active, created_at, updated_at)
       VALUES ('${key}', '${orphan}', 'api', true, now(), now())`
    );
    try {
      const overview = await runInTenant(() => getConfigurationOverview(), TEST_SUPER_CONTEXT);
      const panel = overview.integrations.find((i) => i.id === `smm.${code}`)!;
      expect(panel.state).toBe('stored_unusable');
      expect(panel.notes.join(' ')).toContain('does not decrypt');
      expect(overview.summary.storedUnusable).toBeGreaterThanOrEqual(1);
      // And the overview still never leaks the ciphertext or a fake tail.
      expect(panel.credentials[0].masked).toBeNull();
    } finally {
      await q(`DELETE FROM secret_entries WHERE key = '${key}'`);
      await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smmProvider.delete({ where: { id: created.id } }));
    }
  }, 60_000);

  itDb('deactivates reversibly: the row survives and consumers stop seeing it', async () => {
    const key = `${PREFIX}.deactivate`;
    await putSecret(ACTOR, key, 'value-to-keep', { category: 'api' });

    await runInTenant(() => retireSecret(ACTOR, key), TEST_SUPER_CONTEXT);
    const retired = await row(key);
    expect(retired).not.toBeNull(); // soft by default — nothing destroyed
    expect(retired!.is_active).toBe(false);

    await runInTenant(() => reactivateSecret(ACTOR, key, true), TEST_SUPER_CONTEXT);
    expect((await row(key))!.is_active).toBe(true);
    expect(decryptSecret((await row(key))!.encrypted_value, secretsMasterKey())).toBe('value-to-keep');
  }, 30_000);

  itDb('hard delete removes the row, and a second delete is a 404 rather than a silent success', async () => {
    const key = `${PREFIX}.hard_delete`;
    await putSecret(ACTOR, key, 'goodbye', { category: 'api' });

    const result = await runInTenant(() => retireSecret(ACTOR, key, { hard: true }), TEST_SUPER_CONTEXT);
    expect(result).toMatchObject({ key, hard: true });
    expect(await row(key)).toBeNull();

    await expect(runInTenant(() => retireSecret(ACTOR, key, { hard: true }), TEST_SUPER_CONTEXT)).rejects.toMatchObject({
      statusCode: 404,
    });
  }, 30_000);

  itDb('never stores a secret whose key nothing would read', async () => {
    await expect(runInTenant(() => putSecret(ACTOR, 'nodots', 'x'), TEST_SUPER_CONTEXT)).rejects.toMatchObject({ statusCode: 400 });
    expect(await row('nodots')).toBeNull();
  }, 30_000);
});

describeDb('super admin configuration — settings and dispatch', () => {
  itDb('writes an editable platform setting and reads it back', async () => {
    const before = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.platformSetting.findUnique({ where: { key: 'commission_default_rate' } })
    );
    const originalValue = before?.value;
    try {
      const saved = await runInTenant(
        () => putPlatformSetting(ACTOR, 'commission_default_rate', { rate: 4.25 }),
        TEST_SUPER_CONTEXT
      );
      expect(saved.value).toMatchObject({ rate: 4.25 });
      expect(await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.platformSetting.findUnique({ where: { key: 'commission_default_rate' } }))).toMatchObject({
        key: 'commission_default_rate',
      });
    } finally {
      if (originalValue !== undefined && originalValue !== null) {
        await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
          tx.platformSetting.update({ where: { key: 'commission_default_rate' }, data: { value: originalValue as never } })
        );
      }
    }
  }, 30_000);

  itDb('refuses to write a setting that belongs to a module', async () => {
    // nigerian_provider_twilio is owned by twilio.config.ts, which validates its
    // own fields; letting the generic settings path write it would bypass that.
    await expect(
      runInTenant(() => putPlatformSetting(ACTOR, 'nigerian_provider_twilio', { enabled: true }), TEST_SUPER_CONTEXT)
    ).rejects.toMatchObject({ statusCode: 400 });
  }, 30_000);

  itDb('rejects a non-object setting value', async () => {
    await expect(
      runInTenant(() => putPlatformSetting(ACTOR, 'maintenance_mode', 'off' as never), TEST_SUPER_CONTEXT)
    ).rejects.toMatchObject({ statusCode: 400 });
  }, 30_000);

  itDb('rejects an unknown integration and an env-only integration with distinct codes', async () => {
    await expect(
      runInTenant(() => saveIntegrationConfig(ACTOR, 'not-real', { config: {} }), TEST_SUPER_CONTEXT)
    ).rejects.toMatchObject({ statusCode: 404 });

    await expect(
      runInTenant(() => saveIntegrationConfig(ACTOR, 'paystack', { credentials: { secretKey: 'fake-test-value' } }), TEST_SUPER_CONTEXT)
    ).rejects.toMatchObject({ statusCode: 405 });
  }, 30_000);

  itDb('rejects a save that names a field the integration does not accept', async () => {
    await expect(
      runInTenant(() => saveIntegrationConfig(ACTOR, 'twilio', { config: { notAField: 'x' } }), TEST_SUPER_CONTEXT)
    ).rejects.toMatchObject({ statusCode: 400 });
  }, 30_000);
});

describeDb('super admin configuration — overview', () => {
  itDb('returns every registered integration with the secret-free credential facts', async () => {
    const overview = await runInTenant(() => getConfigurationOverview(), TEST_SUPER_CONTEXT);

    expect(overview.integrations.length).toBeGreaterThanOrEqual(10);
    expect(overview.summary.total).toBe(overview.integrations.length);
    expect(overview.summary.ready + overview.summary.incomplete + overview.summary.disabled + overview.summary.storedUnusable + overview.summary.environmentOnly)
      .toBeLessThanOrEqual(overview.integrations.length);
    expect(typeof overview.vault.keyConfigured).toBe('boolean');
    // The key source is a variable NAME, never a value.
    expect(['SECRETS_MASTER_KEY', 'JWT_ACCESS_SECRET', null]).toContain(overview.vault.keySource);

    for (const integration of overview.integrations) {
      for (const credential of integration.credentials) {
        expect(credential).not.toHaveProperty('value');
        if (credential.masked) expect(credential.masked).toMatch(/^••••/);
      }
    }
    const serialised = JSON.stringify(overview);
    expect(serialised).not.toContain('fake-paystack-value');
  }, 60_000);

  itDb('lists the editable settings with their stored state', async () => {
    const overview = await runInTenant(() => getConfigurationOverview(), TEST_SUPER_CONTEXT);
    const keys = overview.settings.map((s) => s.key);
    expect(keys).toContain('commission_default_rate');
    expect(keys).toContain('maintenance_mode');
    for (const setting of overview.settings) {
      expect(setting).toHaveProperty('stored');
      expect(setting).toHaveProperty('value');
      expect(setting.help.length).toBeGreaterThan(10);
    }
  }, 60_000);

  itDb('includes one descriptor per SMM panel and derives its key from the provider code', async () => {
    const code = `SABOX${uniq().replace(/[^0-9]/g, '').slice(-6)}`;
    const created = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.smmProvider.create({
        data: {
          tenant_id: 1,
          code,
          name: `Config test panel ${code}`,
          api_url: 'https://panel.example.test/api/v2',
          is_active: false,
        },
      })
    );
    try {
      const overview = await runInTenant(() => getConfigurationOverview(), TEST_SUPER_CONTEXT);
      const descriptor = overview.integrations.find((i) => i.id === `smm.${code}`);
      expect(descriptor, 'each SMM provider must appear as its own integration').toBeTruthy();
      expect(descriptor!.credentials[0].secretKey).toBe(`smm.provider.${code}.api_key`);
      expect(descriptor!.advancedHref).toBe('/dashboard/admin/smm');
    } finally {
      await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smmProvider.delete({ where: { id: created.id } }));
    }
  }, 60_000);
});

// A reminder in the test file itself: the vault is write-only, so the only place
// a plaintext secret may exist is the row's ciphertext, under the deployment key.
void TEST_TENANT_CONTEXT;
void prisma;
