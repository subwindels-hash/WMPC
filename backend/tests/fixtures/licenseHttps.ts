import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:https';
import { dirname, resolve } from 'node:path';
import { expect, vi } from 'vitest';

// Keep trust local to the SDK subprocess. Never change a machine trust store.
export async function httpsLab(dir: string, java: boolean, send: typeof fetch) {
  const cwd = mkdtempSync(`${dir}/tls-`);
  const run = (program: string, args: string[]) =>
    execFileSync(program, args, { cwd, env: {}, timeout: 10000, stdio: 'ignore' });
  function certificate(name: string) {
    run('/usr/bin/openssl', [
      'req',
      '-new',
      '-x509',
      '-nodes',
      '-newkey',
      'rsa:2048',
      '-days',
      '1',
      '-subj',
      `/CN=${name}`,
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-keyout',
      `${name}.key`,
      '-out',
      `${name}.pem`,
    ]);
    return { key: readFileSync(`${cwd}/${name}.key`), cert: readFileSync(`${cwd}/${name}.pem`) };
  }
  const trusted = certificate('trusted');
  const ca = `${cwd}/trusted.pem`;
  if (java) {
    const bin = dirname(realpathSync('.local/bin/java'));
    run(resolve(bin, 'keytool'), [
      '-importcert',
      '-noprompt',
      '-alias',
      'lab',
      '-file',
      ca,
      '-storetype',
      'JKS',
      '-keystore',
      `${ca}.jks`,
      '-storepass',
      'changeit',
    ]);
  }
  let requests = 0;
  let redirect = false;
  const server = createServer(certificate('untrusted'), async (req, res) => {
    requests++;
    try {
      if (redirect) {
        res.writeHead(307, { location: '/refused' }).end();
        return;
      }
      if (req.method !== 'POST' || !req.url?.startsWith('/api/v1/licensing/')) throw Error();
      const headers = new Headers();
      for (const name of [
        'content-type',
        'content-digest',
        'signature',
        'signature-input',
        'x-tenant-id',
        'idempotency-key',
      ]) {
        const value = req.headers[name];
        if (typeof value !== 'string') throw Error();
        headers.set(name, value);
      }
      let body = '';
      for await (const chunk of req.setEncoding('utf8')) {
        body += chunk;
        if (body.length > 8192) throw Error();
      }
      const result = await send('https://sandbox.windels.invalid' + req.url, {
        method: 'POST',
        headers,
        body,
      });
      const bytes = Buffer.from(await result.arrayBuffer());
      res
        .writeHead(result.status, {
          'content-type': result.headers.get('content-type') ?? 'application/json',
        })
        .end(bytes);
    } catch {
      res.destroy();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error();
  const origin = `https://127.0.0.1:${address.port}`;
  // Verify the original proof over the TLS URL, not the internal relay URL.
  vi.stubEnv('LICENSE_PUBLIC_ORIGIN', origin);
  return {
    ca,
    origin,
    async probe(check: () => Promise<unknown>) {
      const connected = once(server, 'connection', { signal: AbortSignal.timeout(10000) });
      const [decision] = await Promise.all([check(), connected]);
      expect(decision).toEqual({ use: 'unavailable' });
      expect(requests).toBe(0);
      server.setSecureContext(trusted);
      redirect = true;
      expect(await check()).toEqual({ use: 'unavailable' });
      expect(requests).toBe(1);
      redirect = false;
    },
    async close() {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    },
  };
}
