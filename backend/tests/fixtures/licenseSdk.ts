import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { expect, vi } from 'vitest';
import { z } from 'zod';
import { InstallationClient, type Binding } from '../../../sdk/typescript/src/installation';
import { getServiceContext, withTenantContext } from '../../src/config/database.js';
import { sandbox } from '../../src/config/licenseProfile.js';
import compiled from '../../scripts/license-sdk-workers.json';
import { httpsLab } from './licenseHttps.js';
import { workspace } from './licenseConsole.js';

const origin = 'https://sandbox.windels.invalid';
const version = '1.0.0';
const root = process.cwd();
const config = (tenantId: number, productId: number) => ({
  origin,
  tenantId,
  productId,
  installationId: randomUUID(),
  environment: 'STAGING' as const,
  host: 'sdk.windels.invalid',
});
type Config = ReturnType<typeof config>;

// Retain the SDK's signed URI and bytes. Only the destination socket changes.
function loopback(port: number) {
  let loseReply = false,
    substituteSigner = false,
    offline = false,
    requests = 0;
  const send: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (
      url.origin !== origin ||
      url.search ||
      url.hash ||
      !/^\/api\/v1\/licensing\/(activations|installations\/check|activations\/[a-f0-9-]{36}\/deactivate|updates\/check|downloads(?:\/consume)?)$/.test(
        url.pathname,
      ) ||
      init?.method !== 'POST'
    )
      throw Error('Unexpected SDK target');
    requests++;
    if (offline) throw Error('Simulated outage');
    const response = await fetch(`http://127.0.0.1:${port}${url.pathname}`, {
      ...init,
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(10000),
    });
    if (response.headers.get('x-windels-environment') !== 'SANDBOX') throw Error('Wrong environment');
    if (loseReply) {
      await response.arrayBuffer();
      throw Error('Lost reply');
    }
    if (substituteSigner && url.pathname.endsWith('/updates/check')) {
      const envelope = await response.json();
      envelope.data.signature = sign(
        null,
        Buffer.from(envelope.data.manifest),
        generateKeyPairSync('ed25519').privateKey,
      ).toString('base64');
      return Response.json(envelope);
    }
    return response;
  };
  return {
    send,
    get requests() {
      return requests;
    },
    set loseReply(value: boolean) {
      loseReply = value;
    },
    set substituteSigner(value: boolean) {
      substituteSigner = value;
    },
    set offline(value: boolean) {
      offline = value;
    },
  };
}

async function typescript(c: Config, send: typeof fetch) {
  const key = await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify']);
  if (!('privateKey' in key)) throw Error('Missing installation signer');
  const publicKey = (await crypto.subtle.exportKey('jwk', key.publicKey)).x!;
  const client = new InstallationClient(
    { ...c, publicKey },
    (bytes) => crypto.subtle.sign('Ed25519', key.privateKey, bytes),
    send,
  );
  return {
    descriptor: client.descriptor(),
    activate: (approval: unknown, id: string) => client.activate(approval, id),
    check: (binding: Binding) => client.check(binding, version),
    release: (binding: Binding) => client.release(binding, 'Retire test device', randomUUID()),
    download: async (binding: Binding, pin: string) => {
      const result = await client.downloadUpdate(binding, version, pin);
      return (
        result && {
          ...result,
          bytes: Buffer.from(result.bytes).toString('base64'),
        }
      );
    },
    close: async () => {},
  };
}

// Only descriptor, pairing and SDK methods cross the pipe. The worker never gets
// the application environment, owner session, license key or database URL.
type WorkerLanguage = keyof typeof compiled | 'python' | 'php' | 'wordpress' | 'multisite' | 'recovery';
async function native(
  language: WorkerLanguage | 'typescript',
  c: Config,
  send: typeof fetch,
  dir: string,
  pin: string,
  ca?: string,
) {
  const wp = ['wordpress', 'multisite', 'recovery'].includes(language);
  const mode = language === 'multisite' ? 'network' : language === 'recovery' ? 'restore' : 'single';
  const cwd = wp ? resolve(dir, mode, 'wp') : root;
  if (wp) {
    mkdirSync(cwd, { recursive: true });
    writeFileSync(
      resolve(cwd, '../plugin.zip'),
      execFileSync('/bin/bash', [resolve(root, '../sdk/wordpress/package.sh')], {
        env: { PATH: '/usr/bin:/bin', TMPDIR: dir },
        timeout: 10000,
      }),
    );
    execFileSync(
      resolve(root, '.local/bin/php'),
      [resolve(root, '../sdk/licensing/wordpress_sandbox.php'), 'setup', mode],
      { env: {}, cwd, timeout: 15000, stdio: 'ignore' },
    );
  }
  const [program, ...args] =
    language === 'typescript'
      ? [process.execPath, '--import', 'tsx', resolve(root, '../sdk/licensing/typescript_sandbox.mts')]
      : language === 'java' || language === 'dotnet'
        ? [resolve(root, '.local/bin', language), ...compiled[language]]
        : language === 'python'
          ? [
              resolve(root, '.venv/bin/python'),
              '-I',
              '-B',
              resolve(root, '../sdk/licensing/python_sandbox.py'),
            ]
          : [
              resolve(root, '.local/bin/php'),
              resolve(root, '../sdk/licensing/php_sandbox.php'),
              ...(wp ? [mode] : []),
            ];
  const env: NodeJS.ProcessEnv = {};
  if (ca) {
    if (language === 'java') args.unshift(`-Djavax.net.ssl.trustStore=${ca}.jks`);
    else if (language === 'php') args.unshift('-d', `curl.cainfo=${ca}`);
    else if (language === 'typescript') env.NODE_EXTRA_CA_CERTS = ca;
    else env.SSL_CERT_FILE = ca;
  }
  const worker = spawn(program, args, {
    cwd,
    env,
    stdio: ['pipe', 'pipe', 'ignore'],
    timeout: process.env.WMPC_SANDBOX_SOCKET ? 310000 : 45000,
  });
  const exited = once(worker, 'close').catch(() => [null]);
  const lines = createInterface({ input: worker.stdout })[Symbol.asyncIterator]();
  const write = (value: unknown) => worker.stdin.write(JSON.stringify(value) + '\n');
  worker.stdin.on('error', () => worker.kill());
  async function invoke(value: unknown) {
    write(value);
    for (;;) {
      const next = await lines.next();
      if (next.done) throw Error('SDK worker stopped');
      const message = JSON.parse(next.value);
      if (message.error) throw Error('Licensing operation unavailable');
      if (!message.request) {
        if (!Object.hasOwn(message, 'result')) throw Error('Invalid SDK result');
        return message.result;
      }
      if (ca) throw Error('Expected default HTTPS transport');
      const { url, headers, body } = message.request;
      try {
        const response = await send(url, { method: 'POST', headers, body });
        write({
          status: response.status,
          body: Buffer.from(await response.arrayBuffer()).toString('base64'),
        });
      } catch {
        write(null);
      }
    }
  }
  let descriptor;
  try {
    descriptor = await invoke(
      wp
        ? {
            ...c,
            pin,
            environment: language === 'recovery' ? 'PRODUCTION' : c.environment,
          }
        : c,
    );
  } catch (error) {
    worker.kill();
    await exited;
    throw error;
  }
  return {
    descriptor,
    snapshot: () => invoke(['snapshot', []]),
    restore: (state: unknown) => invoke(['restore', [state]]),
    replace: (approval: unknown) => invoke(['replace', [approval]]),
    archive: () => invoke(['archive', []]),
    offer: () => invoke(['offer', []]),
    upgrade: (action: string) => invoke(['upgrade', [action]]),
    offlinePage: () => invoke(['offline', []]),
    activate: (approval: unknown, id: string) => invoke(['activate', [approval, id]]),
    check: (binding: Binding) => invoke(['check', [binding, version]]),
    release: (binding: Binding) => invoke(['release', [binding, 'Retire test device', randomUUID()]]),
    download: (binding: Binding, pin: string) => invoke(['download', [binding, version, pin]]),
    close: async () => {
      worker.stdin.end();
      expect((await exited)[0]).toBe(0);
    },
  };
}

type App = Parameters<typeof workspace>[0];
export async function runSdk(language: 'typescript' | WorkerLanguage, app: App, port: number, https = false) {
  // Batch and guided runs execute the same assertions. Only the console pauses.
  for await (const checkpoint of sdkSteps(language, app, port, https)) {
    expect(checkpoint).toBeTruthy();
  }
}

export async function* sdkSteps(
  language: 'typescript' | WorkerLanguage,
  app: App,
  port: number,
  https: boolean,
  existing?: Awaited<ReturnType<typeof workspace>>,
  useDays = 10,
) {
  const dir = process.env.TMPDIR;
  if (!sandbox || !dir || !/^\/tmp\/windels-sandbox-\w+$/.test(dir))
    throw Error('Private workspace required');
  const { f, base, call } = app;
  const lab = existing ?? (await workspace(app));
  const wire = loopback(port);
  const signer = generateKeyPairSync('ed25519');
  const pin = signer.publicKey.export({ format: 'jwk' }).x!;
  const wp = language === 'wordpress' || language === 'multisite';
  const scope = config(f.tenant, f.productId);
  if (language === 'recovery') return runRecovery(app, wire, dir, pin);
  const tls = https ? await httpsLab(dir, language === 'java', wire.send) : undefined;
  const open = (settings: Config) =>
    language === 'typescript' && !tls
      ? typescript(settings, wire.send)
      : native(
          language,
          { ...settings, origin: tls?.origin ?? settings.origin },
          wire.send,
          dir,
          pin,
          tls?.ca,
        );
  const client = await open(scope).catch(async (error) => {
    await tls?.close();
    throw error;
  });
  const ctx = getServiceContext('sandbox.sdk', { tenantId: f.tenant });
  const unit = { tenant_id: f.tenant, license_id: f.unit };
  const downloads = () =>
    withTenantContext(ctx, (tx) =>
      tx.productDownloadRecord.findMany({
        where: unit,
        select: { consumed_at: true },
      }),
    );
  try {
    // The sandbox uses a dedicated Vitest fork. Resolve uploads-private inside
    // the disposable directory without changing the deployed storage adapter.
    if (tls) await tls.probe(() => client.check({ activationId: randomUUID(), licenseId: f.licenseId }));
    yield 'activate';
    process.chdir(dir);
    const paired = await call(base + '/pairings', { ...client.descriptor, key: f.key }, f.buyer.token);
    expect(paired.status).toBe(201);
    const approval = z.object({ tenantId: z.number() }).passthrough().parse(paired.data);
    const token = randomUUID();
    await expect(client.activate({ ...approval, tenantId: f.tenant + 1 }, token)).rejects.toThrow(
      'Licensing operation unavailable',
    );
    expect(wire.requests).toBe(0);
    if (wp) {
      wire.loseReply = true;
      await expect(client.activate(approval, token)).rejects.toThrow('Licensing operation unavailable');
      wire.loseReply = false;
    }
    const binding = await client.activate(approval, token);
    expect(binding.licenseId).toBe(f.licenseId);
    if (!wp) expect(await client.activate(approval, token)).toEqual(binding);
    expect(wire.requests).toBe(2);
    expect(await lab.execute('hooks', 'ok')).toEqual({
      deliveries: [{ topic: 'ACTIVATE', verified: true, status: 200 }],
    });
    const initial = { use: 'allow', support: true, updates: false };
    expect(await client.check(binding)).toEqual(initial);
    const beforeOutage = wire.requests;
    wire.offline = true;
    expect(await client.check(binding)).toEqual({ use: 'unavailable' });
    expect(wire.requests).toBe(beforeOutage + 1);
    wire.offline = false;
    expect(await client.check(binding)).toEqual(initial);
    yield 'expire';
    await lab.execute('advance', String(useDays + 1));
    expect(await client.check(binding)).toEqual({ ...initial, use: 'deny' });
    yield 'renew';
    expect(await lab.execute('renew', 'use')).toMatchObject({
      extended: 'use',
    });
    expect(await client.check(binding)).toEqual(initial);

    yield 'coverage';
    vi.stubEnv(
      'LICENSE_MANIFEST_KEY_V1',
      signer.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
    );
    const site = 'archive' in client && wp ? client : null;
    const bytes = site
      ? Buffer.from(await site.archive(), 'base64')
      : Buffer.concat([Buffer.from('SANDBOX · inert update fixture\n'), Buffer.from([0, 255, 128])]);
    const prepared = await call(
      `/vendor/products/${f.productId}/versions`,
      {
        version: '1.1.0',
        minimumVersion: version,
        changelog: 'SDK sandbox sample',
        kind: 'FEATURE',
        sha256: createHash('sha256').update(bytes).digest('hex'),
        size: bytes.length,
        contentType: 'application/octet-stream',
      },
      f.vendor.token,
    );
    const draft = z.object({ versionId: z.string().uuid(), uploadPath: z.string() }).parse(prepared.data);
    expect(
      (
        await app.call(
          draft.uploadPath,
          bytes,
          f.vendor.token,
          { 'content-type': 'application/octet-stream' },
          'PUT',
        )
      ).status,
    ).toBe(200);
    expect(
      (await call(`/vendor/versions/${draft.versionId}/publish`, {}, f.vendor.token)).data,
    ).toMatchObject({ sequence: 1 });
    if (site) expect(await site.offer()).toBeNull();
    expect(await client.download(binding, pin)).toBeNull();
    expect(await downloads()).toHaveLength(0);
    yield 'updates';
    expect(await lab.execute('renew', 'update')).toMatchObject({
      extended: 'update',
    });
    expect(await client.check(binding)).toEqual({ ...initial, updates: true });
    const wrong = generateKeyPairSync('ed25519').publicKey.export({
      format: 'jwk',
    }).x!;
    // WP uses a fixed host pin, so exercise an unexpected signer on the wire.
    wire.substituteSigner = wp;
    if (site) expect(await site.offer()).toBeNull();
    await expect(client.download(binding, wrong)).rejects.toThrow('Licensing operation unavailable');
    expect(await downloads()).toHaveLength(0);
    wire.substituteSigner = false;
    yield 'download';
    if (site) {
      expect(await site.offer()).toBe('1.1.0');
      expect(await downloads()).toHaveLength(0);
      wire.offline = true;
      expect(await site.upgrade('deny')).toBe('1.0.0');
      wire.offline = false;
      // A real cached core offer must not survive an entitlement lapse.
      await lab.execute('advance', '31');
      expect(await site.upgrade('deny')).toBe('1.0.0');
      expect(await lab.execute('renew', 'use')).toMatchObject({
        extended: 'use',
      });
      expect(await client.check(binding)).toEqual(initial);
      expect(await site.upgrade('deny')).toBe('1.0.0');
      expect(await lab.execute('renew', 'update')).toMatchObject({
        extended: 'update',
      });
      expect(await downloads()).toHaveLength(0);
      expect(await site.upgrade('rollback')).toBe('1.0.0');
      expect(await downloads()).toEqual([{ consumed_at: expect.any(Date) }]);
      expect(await site.offer()).toBe('1.1.0');
      expect(await site.upgrade('install')).toBe('1.1.0');
      expect(await site.offer()).toBeNull();
    } else
      expect(await client.download(binding, pin)).toEqual({
        version: '1.1.0',
        bytes: bytes.toString('base64'),
      });
    expect(await downloads()).toEqual(Array(site ? 2 : 1).fill({ consumed_at: expect.any(Date) }));
    yield 'release';
    if (wp) {
      wire.offline = true;
      if ('offlinePage' in client) expect(await client.offlinePage()).toBe(true);
      await expect(client.release(binding)).rejects.toThrow('Licensing operation unavailable');
      wire.offline = false;
      expect(await client.check(binding)).toEqual({
        ...initial,
        updates: true,
      });
    }
    await client.release(binding);
    expect(await client.check(binding)).toEqual({ use: 'deny', support: false, updates: false });
    await expect(client.download(binding, pin)).rejects.toThrow('Licensing operation unavailable');
    expect(await downloads()).toHaveLength(site ? 2 : 1);
    expect(await lab.execute('hooks', 'ok')).toEqual({
      deliveries: [{ topic: 'DEACTIVATE', verified: true, status: 200 }],
    });
    expect(
      await withTenantContext(ctx, (tx) => tx.licenseChange.count({ where: { ...unit, kind: 'ACTIVATE' } })),
    ).toBe(1);
    expect(await lab.execute('inspect', '')).toMatchObject({
      decision: { activation: { used: 0 } },
      testNGN: site ? '30.00' : '40.00',
    });
    yield 'recover';
    if (!wp) {
      // The source has released. Move to a fresh signing identity, keeping
      // the paid rights, original product, owner and one-slot ceiling.
      vi.stubEnv('LICENSE_INSTALLATION_RECOVERY_V1', `${f.tenant}:${f.productId}`);
      const successor = await open({
        ...config(f.tenant, f.productId),
        host: 'next.windels.invalid',
      });
      try {
        const linked = await call(
          base + '/pairings',
          {
            ...successor.descriptor,
            key: f.key,
            replacesActivationId: binding.activationId,
          },
          f.buyer.token,
        );
        expect(linked.status).toBe(201);
        const next = z
          .object({
            replacement: z.object({
              activationId: z.string(),
              environment: z.string(),
            }),
          })
          .passthrough()
          .parse(linked.data);
        expect(next.replacement).toEqual({
          activationId: binding.activationId,
          environment: scope.environment,
        });
        const retry = randomUUID();
        const before = wire.requests;
        await expect(
          successor.activate(
            {
              ...next,
              replacement: { ...next.replacement, environment: 'PRODUCTION' },
            },
            retry,
          ),
        ).rejects.toThrow('Licensing operation unavailable');
        expect(wire.requests).toBe(before);
        wire.loseReply = true;
        await expect(successor.activate(next, retry)).rejects.toThrow('Licensing operation unavailable');
        wire.loseReply = false;
        const replacement = await successor.activate(next, retry);
        expect(replacement.licenseId).toBe(binding.licenseId);
        expect(replacement.activationId).not.toBe(binding.activationId);
        expect(await successor.check(replacement)).toEqual({
          ...initial,
          updates: true,
        });
        expect(await client.check(binding)).toEqual({ use: 'deny', support: false, updates: false });
        expect((await call(base + '/activations', undefined, f.buyer.token)).data).toMatchObject({
          decision: { activation: { used: 1, limit: 1 } },
          items: [
            {
              activationId: replacement.activationId,
              target: 'next.windels.invalid',
            },
            {
              activationId: binding.activationId,
              replacedBy: replacement.activationId,
            },
          ],
        });
        await successor.release(replacement);
        expect(await lab.execute('inspect', '')).toMatchObject({
          decision: { activation: { used: 0 } },
          testNGN: '40.00',
        });
        expect(await downloads()).toHaveLength(1);
      } finally {
        await successor.close();
      }
    }
  } finally {
    process.chdir(root);
    try {
      await client.close();
    } finally {
      await tls?.close();
    }
  }
}

// Two independent WordPress installs. Only the database option is restored;
// the root never leaves either PHP process. A spare slot tests link uniqueness
// independently of the ordinary activation cap.
async function runRecovery(app: App, wire: ReturnType<typeof loopback>, dir: string, pin: string) {
  const { f, call, base } = app;
  const c = config(f.tenant, f.productId);
  const workers: Awaited<ReturnType<typeof native>>[] = [];
  async function open(language: WorkerLanguage, host = c.host) {
    const client = await native(language, { ...c, host, installationId: randomUUID() }, wire.send, dir, pin);
    workers.push(client);
    return client;
  }
  const pair = (descriptor: Record<string, unknown>, replacesActivationId?: string) =>
    call(base + '/pairings', { ...descriptor, key: f.key, replacesActivationId }, f.buyer.token);
  const error = 'Licensing operation unavailable';
  try {
    const old = await open('wordpress');
    const original = await old.activate((await pair(old.descriptor)).data, randomUUID());
    const id = original.activationId;
    expect(await old.check(original)).toMatchObject({ use: 'allow' });
    const moved = await open('recovery');
    const snapshot = await old.snapshot();
    const descriptor = await moved.restore(snapshot);
    expect(descriptor).toMatchObject({
      environment: 'PRODUCTION',
      host: 'moved.windels.invalid',
    });
    expect(descriptor.installationId).not.toBe(old.descriptor.installationId);
    expect(descriptor.publicKey).not.toBe(old.descriptor.publicKey);
    expect((await pair(descriptor, id)).status).toBe(404);
    vi.stubEnv('LICENSE_INSTALLATION_RECOVERY_V1', `${f.tenant}:${f.productId}`);
    expect((await pair(descriptor, id)).status).toBe(409);
    const competitor = await open('php', 'another.windels.invalid');
    const cancelled = (await pair(competitor.descriptor)).data;
    const path = `/activations/${id}/deactivate`;
    const reason = 'Move to another host';
    expect((await call(path, { reason }, f.other.token)).status).toBe(404);
    expect(await old.check(original)).toMatchObject({ use: 'allow' });
    const headers = { 'idempotency-key': randomUUID() };
    const released = await call(path, { reason }, f.buyer.token, headers);
    expect(released.data).toMatchObject({ used: 0 });
    expect((await call(path, { reason }, f.buyer.token, headers)).data).toEqual(released.data);
    await expect(competitor.activate(cancelled, randomUUID())).rejects.toThrow(error);
    expect(await old.check(original)).toEqual({ use: 'deny', support: false, updates: false });
    expect((await pair({ ...descriptor, publicKey: old.descriptor.publicKey }, id)).status).toBe(409);
    expect((await pair({ ...descriptor, installationId: old.descriptor.installationId }, id)).status).toBe(
      409,
    );
    const rival = z
      .object({
        replacement: z.object({
          activationId: z.string(),
          environment: z.string(),
        }),
      })
      .passthrough()
      .parse((await pair(competitor.descriptor, id)).data);
    await expect(competitor.activate({ ...rival, replacement: undefined }, randomUUID())).rejects.toThrow(
      error,
    );
    const approval = (await pair(descriptor, id)).data;
    expect(approval).toMatchObject({
      replacement: { activationId: id, environment: 'PRODUCTION' },
    });
    wire.loseReply = true;
    await expect(moved.replace(approval)).rejects.toThrow(error);
    wire.loseReply = false;
    expect(await moved.snapshot()).toEqual(snapshot);
    await expect(competitor.activate(rival, randomUUID())).rejects.toThrow(error);
    const next = await moved.replace(approval);
    expect(next.licenseId).toBe(original.licenseId);
    expect(await moved.check(next)).toEqual({
      use: 'allow',
      support: true,
      updates: false,
    });
    expect(await old.check(original)).toEqual({ use: 'deny', support: false, updates: false });
    expect((await pair(descriptor, id)).status).toBe(409);
    expect((await call(base + '/activations', undefined, f.buyer.token)).data).toMatchObject({
      decision: { activation: { used: 1, limit: 2 } },
      items: [
        {
          activationId: next.activationId,
          environment: 'PRODUCTION',
          target: descriptor.host,
          closedAt: null,
        },
        {
          activationId: id,
          reason,
          replacedBy: next.activationId,
          environment: 'STAGING',
        },
      ],
    });
    const ctx = getServiceContext('sandbox.recovery', { tenantId: f.tenant });
    const records = await withTenantContext(ctx, (tx) =>
      tx.auditLog.findMany({
        where: {
          tenant_id: f.tenant,
          entity_type: 'license',
          entity_id: f.unit,
          action_type: 'licensing.INSTALLATION_REPLACED',
        },
        select: { metadata: true },
      }),
    );
    expect(records).toEqual([
      {
        metadata: {
          priorActivationId: id,
          activationId: next.activationId,
          environment: 'PRODUCTION',
        },
      },
    ]);
    await moved.release(next);
    expect((await call(base + '/activations', undefined, f.buyer.token)).data).toMatchObject({
      decision: { activation: { used: 0 } },
    });
  } finally {
    await Promise.all(workers.map((worker) => worker.close()));
  }
}
