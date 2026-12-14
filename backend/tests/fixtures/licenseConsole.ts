import { randomBytes } from 'node:crypto';
import { createConnection } from 'node:net';
import { vi } from 'vitest';
import { z } from 'zod';
import { sandbox } from '../../src/config/licenseProfile.js';
import { getServiceContext, withTenantContext } from '../../src/config/database.js';
import { dispatchLicenseWebhooks } from '../../src/services/licenseWebhook.service.js';

type Response = { status: number; data?: unknown; error?: { code?: string } };
type Device = {
  activate(): Promise<Response>;
  check(): () => Promise<Response>;
  release(): Promise<Response>;
};
type App = {
  server: import('node:http').Server;
  f: {
    key: string;
    other: { id: number; token: string };
    reviewer: { id: number };
    outsider: { id: number };
    tenant: number;
    unit: number;
    productId: number;
    licenseId: string;
    buyer: { id: number; token: string };
    vendor: { id: number; token: string };
  };
  base: string;
  call(
    path: string,
    body: unknown,
    token: string,
    headers?: Record<string, string>,
    method?: string,
  ): Promise<Response>;
  device(index: number): Promise<Device | Response>;
  verifyLicenseWebhook(
    body: string,
    headers: Headers,
    pin: {
      publicKey: string;
      keyVersion: number;
      subscriptionId: string;
      tenantId: number;
      productId: number;
      topics: string[];
    },
  ): Promise<boolean>;
  verify(): Promise<Response>;
  close(): Promise<void>;
};
const window = z.object({ allowed: z.boolean(), daysRemaining: z.number().nullable() });
const decision = z.object({
  status: z.string(),
  revision: z.number(),
  use: window,
  support: window,
  updates: window,
  activation: z.object({ used: z.number(), limit: z.number(), bindingValid: z.boolean().nullable() }),
});
const help = [
  'guide typescript|python|php|java|dotnet (HTTPS rehearsal)',
  'step <next checkpoint> (guided workspace only)',
  'new <slots 1-5> <use days 1-365>',
  'verify',
  'inspect',
  'activate <1-6>',
  'check <1-6>',
  'release <1-6>',
  'advance <days>',
  'renew use|support|update (30 days for 5 test NGN)',
  'revoke',
  'hooks ok|fail|retry',
  'history',
  'reset',
  'quit',
];
const failure = ({ status, error }: Response) => ({ http: status, error: error?.code ?? 'REQUEST_FAILED' });

export async function workspace(app: App, product?: string) {
  if (!sandbox) throw Error('Not a sandbox');
  const { f, call, base } = app;
  const ctx = getServiceContext('sandbox.console', { tenantId: f.tenant });
  const tenant_id = f.tenant;
  await withTenantContext(ctx, async (tx) => {
    await tx.product.update({
      where: { id: f.productId },
      data: { status: 'ACTIVE', ...(product ? { name: `Sandbox ${product}` } : {}) },
    });
    await tx.wallet.update({ where: { user_id: f.buyer.id }, data: { balance: 50 } });
  });
  const topics = ['ACTIVATE', 'DEACTIVATE', 'REVOKE'];
  vi.stubEnv('LICENSE_WEBHOOK_ROOT_V1', randomBytes(32).toString('hex'));
  vi.stubEnv(
    'LICENSE_WEBHOOK_GRANTS',
    JSON.stringify([
      {
        tenant: tenant_id,
        seller: f.vendor.id,
        product: f.productId,
        topics,
        url: 'https://sandbox.windels.invalid/events',
        address: '93.184.216.34',
      },
    ]),
  );
  const path = `/vendor/products/${f.productId}/webhooks`;
  const hooks = async () => (await call(path, undefined, f.vendor.token)).data;
  const { approved } = z.object({ approved: z.object({ receiver: z.string() }) }).parse(await hooks());
  await call(path, { action: 'SUBSCRIBE', receiver: approved.receiver, topics }, f.vendor.token);
  const { subscription } = z
    .object({ subscription: z.object({ id: z.string(), keyVersion: z.number(), publicKey: z.string() }) })
    .parse(await hooks());
  const pin = {
    ...subscription,
    subscriptionId: subscription.id,
    tenantId: tenant_id,
    productId: f.productId,
    topics,
  };
  async function dispatch(mode: string) {
    if (mode === 'retry')
      await withTenantContext(ctx, (tx) =>
        tx.licenseHookDelivery.updateMany({
          where: { tenant_id, hook_id: subscription.id, state: 'QUEUED' },
          data: { due_at: new Date(0) },
        }),
      );
    const deliveries: { topic: string; verified: boolean; status: number }[] = [];
    await dispatchLicenseWebhooks(tenant_id, 10, async (message) => {
      const event = JSON.parse(message.body);
      const verified =
        event.sandbox === true &&
        (await app.verifyLicenseWebhook(message.body, new Headers(message.headers), pin));
      const status = !verified ? 400 : mode === 'fail' ? 503 : 200;
      deliveries.push({ topic: event.topic, verified, status });
      return { status, echo: event.challenge };
    });
    return { deliveries };
  }
  const challenge = await dispatch('ok');
  if (challenge.deliveries[0]?.status !== 200) throw Error('Receiver unavailable');
  let elapsed = 0;
  const devices = new Map<number, Device>();
  async function execute(command: string, arg: string) {
    const n = Number(arg);
    if (command === 'hooks') return dispatch(arg);
    if (command === 'advance') {
      if (elapsed + n > 3650) return { error: 'DAY_LIMIT' };
      // Translate synthetic windows together. Never replace Date.now or move
      // the server clock, audit timestamps, pairing deadlines or signatures.
      await withTenantContext(
        ctx,
        (tx) => tx.$executeRaw`UPDATE license_rights
        SET starts_at=starts_at-${n}::int*interval '24 hours', ends_at=ends_at-${n}::int*interval '24 hours'
        WHERE tenant_id=${tenant_id} AND license_id=${f.unit} AND mode='FINITE'`,
      );
      elapsed += n;
      return { elapsed };
    }
    if (command === 'inspect') {
      const response = await call(`${base}/activations`, undefined, f.buyer.token);
      if (response.status !== 200) return failure(response);
      const view = z.object({ decision }).parse(response.data);
      const wallet = await withTenantContext(ctx, (tx) =>
        tx.wallet.findFirstOrThrow({
          where: { tenant_id, user_id: f.buyer.id },
          select: { balance: true },
        }),
      );
      return { ...view, testNGN: wallet.balance.toFixed(2), elapsed, devices: [...devices.keys()] };
    }
    if (command === 'verify') {
      const result = await app.verify();
      return result.status === 200 ? decision.parse(result.data) : failure(result);
    }
    if (command === 'revoke') {
      const current = await call(`${base}/activations`, undefined, f.buyer.token);
      if (current.status !== 200) return failure(current);
      const { decision: state } = z.object({ decision }).parse(current.data);
      const result = await call(
        `/vendor/licenses/${f.licenseId}/actions`,
        { action: 'REVOKE', reason: 'Sandbox exercise' },
        f.vendor.token,
        { 'if-match': `"${state.revision}"` },
      );
      if (result.status === 200) devices.clear();
      return result.status === 200 ? { status: 'REVOKED' } : failure(result);
    }
    if (command === 'renew') {
      const url = base + '/renewals';
      const list = await call(url, undefined, f.buyer.token);
      if (list.status !== 200) return failure(list);
      const { offers } = z
        .object({
          offers: z.array(
            z.object({
              offer: z.object({ kind: z.string() }),
              document: z.object({ sha256: z.string(), text: z.string() }),
              currency: z.string(),
              total: z.string(),
              quoteId: z.string(),
              expiresAt: z.string(),
              termsDigest: z.string(),
            }),
          ),
        })
        .parse(list.data);
      const q = offers.find((o) => o.offer.kind === `RENEW_${arg.toUpperCase()}`);
      if (!q || q.currency !== 'NGN' || q.total !== '5.00' || !q.document.text.startsWith('SANDBOX'))
        return { error: 'OFFER_UNAVAILABLE' };
      const result = await call(
        url,
        {
          kind: q.offer.kind,
          quoteId: q.quoteId,
          expiresAt: q.expiresAt,
          acceptedTermsDigest: q.termsDigest,
          acceptedAgreementDigest: q.document.sha256,
        },
        f.buyer.token,
      );
      return result.status === 200 ? { extended: arg, days: 30, testNGN: 5 } : failure(result);
    }
    const device = devices.get(n);
    if (command === 'activate') {
      if (device) return { error: 'DEVICE_IN_USE' };
      const instance = await app.device(n);
      if ('status' in instance) return failure(instance);
      const result = await instance.activate();
      if (result.status !== 201) return failure(result);
      devices.set(n, instance);
      return { device: n, active: true };
    }
    if (!device) return { error: 'UNKNOWN_DEVICE' };
    if (command === 'release') {
      const result = await device.release();
      if (result.status !== 200) return failure(result);
      devices.delete(n);
      return { device: n, active: false };
    }
    const result = await device.check()();
    return result.status === 200 ? decision.parse(result.data) : failure(result);
  }
  return { execute, challenge };
}

const allowed =
  /^(?:guide (?:typescript|python|php|java|dotnet)(?: (?:atlas|ledger|studio) (?:7|10|30))?|step (?:activate|expire|renew|coverage|updates|download|release|recover)|new [1-5] [1-9]\d{0,2}|verify|inspect|(?:activate|check|release) [1-6]|advance [1-9]\d{0,3}|renew (?:use|support|update)|revoke|hooks (?:ok|fail|retry)|history|reset|help|quit)$/;
export async function runConsole(create: (limit: number, days: number) => Promise<App>) {
  const path = process.env.WMPC_SANDBOX_SOCKET;
  if (
    !sandbox ||
    path !== `${process.env.TMPDIR}/console.sock` ||
    !/^\/tmp\/windels-sandbox-\w+\/console\.sock$/.test(path)
  )
    throw Error('Not a sandbox');
  const seconds = z.coerce.number().int().min(1).max(300).parse(process.env.WMPC_SANDBOX_SECONDS);
  const channel = createConnection({ path, allowHalfOpen: true });
  const send = (result: object) =>
    !channel.writableEnded && channel.write(JSON.stringify({ environment: 'SANDBOX', ...result }) + '\n');
  let expired = false;
  const deadline = setTimeout(() => {
    expired = true;
    send({ closed: 'TIME_LIMIT' });
    channel.end();
  }, seconds * 1000);
  let app: App | undefined, active: Awaited<ReturnType<typeof workspace>> | undefined;
  let steps: ReturnType<typeof import('./licenseSdk.js').sdkSteps> | undefined;
  let guide:
    | {
        days?: number;
        product?: string;
        language: string;
        passed: string[];
        next: string | null;
        failed: string | null;
      }
    | undefined;
  async function advance() {
    if (!steps || !guide || !guide.next) return { error: 'STEP_UNAVAILABLE' };
    try {
      const checkpoint = await steps.next();
      guide.passed = [...guide.passed, guide.next];
      guide.next = checkpoint.done ? null : checkpoint.value;
    } catch {
      // Assertion details and worker output can contain signed requests. Only
      // report the stage; never continue after a partial mutation.
      guide.failed = guide.next;
      guide.next = null;
    }
    return { guide: { ...guide } };
  }
  async function close() {
    try {
      await steps?.return(undefined);
    } finally {
      steps = undefined;
      guide = undefined;
      await app?.close();
      app = undefined;
      active = undefined;
    }
  }
  const history: object[] = [];
  let issued = 0,
    commands = 0;
  const registryMode = process.env.WMPC_REGISTRY_LAB === 'disposable';
  let desk: Awaited<ReturnType<typeof import('./applicationRegistry.js').registryDesk>> | undefined;
  async function processLine(line: string) {
    if (expired) return false;
    if (++commands > 60) {
      send({ closed: 'COMMAND_LIMIT' });
      return false;
    }
    if (registryMode) {
      if (line === 'quit') return false;
      const start =
        /^ledger new ([a-z][a-z0-9-]{2,23}) (personal|organization) (typescript|python|php|java|dotnet)$/.exec(
          line,
        );
      if (start && !desk) {
        app = await create(1, 10);
        const { registryDesk } = await import('./applicationRegistry.js');
        desk = await registryDesk(app, start[1], start[2], start[3]);
        send({ command: line, result: await desk('read') });
      } else if (
        desk &&
        /^ledger (read|consent|test|submit|interrupt|withdraw|approve|return|suspend|reopen|revoke)$/.test(
          line,
        )
      ) {
        send({ command: line, result: await desk(line.slice(7)) });
      } else send({ error: 'INVALID_COMMAND' });
      return true;
    }
    if (!allowed.test(line)) {
      send({ error: 'INVALID_COMMAND' });
      return true;
    }
    const [command, arg, option, duration] = line.split(' ');
    if (command === 'quit') return false;
    if (command === 'help') send({ help });
    else if (command === 'history') send({ history });
    else if (command === 'reset') {
      await close();
      history.length = 0;
      send({ reset: true, remaining: 3 - issued });
    } else {
      let result: object;
      if (command === 'new' || command === 'guide') {
        if (active) result = { error: 'RESET_REQUIRED' };
        else if (issued >= 3) result = { error: 'WORKSPACE_LIMIT' };
        else if (command === 'guide') {
          const language = z.enum(['typescript', 'python', 'php', 'java', 'dotnet']).parse(arg);
          const days = duration ? Number(duration) : 10;
          app = await create(1, days);
          issued++;
          const product = option; // Optional synthetic product alias for a linked guide.
          active = await workspace(app, product);
          const address = app.server.address();
          if (!address || typeof address === 'string' || address.address !== '127.0.0.1')
            throw Error('Not loopback');
          const { sdkSteps } = await import('./licenseSdk.js');
          steps = sdkSteps(language, app, address.port, true, active, days);
          guide = {
            language,
            product,
            days: product ? days : undefined,
            passed: [],
            next: 'setup',
            failed: null,
          };
          result = await advance();
        } else if (+option > 365) result = { error: 'DAY_LIMIT' };
        else {
          app = await create(+arg, +option);
          issued++;
          active = await workspace(app);
          result = { issued: true, slots: +arg, days: +option, testNGN: 50, ...active.challenge };
        }
      } else if (!active) result = { error: 'NO_WORKSPACE' };
      else if (command === 'step')
        result = guide?.next === arg ? await advance() : { error: 'STEP_UNAVAILABLE' };
      else if (guide) result = { error: 'GUIDED_ONLY' };
      else result = await active.execute(command, arg);
      const entry = { command: line, result };
      history.push(entry);
      if (history.length > 12) history.shift();
      send(entry);
    }
    return true;
  }
  try {
    send({
      help: registryMode ? ['Dashboard registry only'] : help,
      seconds,
      maxCommands: 60,
      maxWorkspaces: registryMode ? 1 : 3,
    });
    let line = '';
    for await (const chunk of channel.iterator({ destroyOnReturn: false })) {
      for (const byte of chunk) {
        if (byte === 10) {
          if (!(await processLine(line.trim()))) return;
          line = '';
        } else if (line.length >= 80) {
          send({ closed: 'LINE_LIMIT' });
          return;
        } else line += String.fromCharCode(byte);
      }
    }
    if (line) await processLine(line.trim());
  } finally {
    clearTimeout(deadline);
    channel.end();
    await close();
  }
}
