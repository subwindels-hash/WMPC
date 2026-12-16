// Wire-level exercises on loopback only. These peers are not provider evidence.
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import http from 'node:http';
import net from 'node:net';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readPrivateFile, storePrivateFile } from '../src/middleware/upload.middleware.js';
import { sendEmail } from '../src/utils/email.js';

// Exercise the production branches without using the process's real endpoints.
const local = vi.hoisted(() => ({
  NODE_ENV: 'production',
  STORAGE_PROVIDER: 's3',
  S3_BUCKET: 'catalog-test',
  S3_FORCE_PATH_STYLE: 'true',
  S3_ENDPOINT: '',
  AWS_REGION: 'eu-west-1',
  MALWARE_SCAN_HOST: '127.0.0.1',
  MALWARE_SCAN_PORT: 0,
  MALWARE_SCAN_TIMEOUT_MS: 500,
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: 0,
  EMAIL_FROM: 'fixture@example.test',
}));
vi.mock('../src/config/env.js', () => ({ env: local }));
const servers: net.Server[] = [];
async function listen(server: net.Server) {
  servers.push(server);
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return (server.address() as net.AddressInfo).port;
}
const files = new Map<string, Buffer>();
const writes: http.IncomingHttpHeaders[] = [];
const reads: string[] = [];
const objects = http.createServer(async (req, res) => {
  const key = req.url!.split('?')[0];
  if (req.method === 'PUT') {
    const chunks: Buffer[] = [];
    for await (const part of req) chunks.push(part);
    writes.push(req.headers);
    files.set(key, Buffer.concat(chunks));
    res.writeHead(200).end();
    return;
  }
  if (req.method === 'DELETE') {
    files.delete(key);
    res.writeHead(204).end();
    return;
  }
  const bytes = files.get(key);
  if (!bytes) {
    res.writeHead(404).end();
    return;
  }
  reads.push(req.headers.range ?? '');
  res.writeHead(206, { 'content-length': bytes.length }).end(bytes);
});
let answer = 'stream: OK\0';
const scans: Buffer[] = [];
const scanner = net.createServer((socket) => {
  let buffer = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    if (buffer.length < 10 || buffer.subarray(0, 10).toString() !== 'zINSTREAM\0') return;
    const parts: Buffer[] = [];
    for (let pos = 10; pos + 4 <= buffer.length;) {
      const length = buffer.readUInt32BE(pos);
      pos += 4;
      if (length === 0) {
        scans.push(Buffer.concat(parts));
        socket.end(
          answer === 'sample-error' ? (scans.at(-1)?.length === 68 ? 'stream: ERROR\0' : 'stream: OK\0') : answer,
        );
        return;
      }
      if (pos + length > buffer.length) return;
      parts.push(buffer.subarray(pos, pos + length));
      pos += length;
    }
  });
});
const messages: string[] = [];
let smtpAccept = false;
const mail = net.createServer((socket) => {
  socket.write('220 loopback ESMTP\r\n');
  let pending = '',
    body: string | null = null;
  socket.on('data', (chunk) => {
    pending += chunk.toString();
    while (pending.includes('\r\n')) {
      const end = pending.indexOf('\r\n'),
        line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (body !== null) {
        if (line !== '.') body += line + '\n';
        else {
          messages.push(body);
          body = null;
          socket.write('250 accepted\r\n');
        }
      } else if (line === 'DATA') {
        body = '';
        socket.write('354 continue\r\n');
      } else if (line === 'QUIT') socket.end('221 bye\r\n');
      else if (line.startsWith('RCPT TO:') && !smtpAccept) socket.write('451 temporarily unavailable\r\n');
      else socket.write('250 loopback\r\n');
    }
  });
});
beforeAll(async () => {
  vi.stubEnv('AWS_ACCESS_KEY_ID', 'test')
    .stubEnv('AWS_SECRET_ACCESS_KEY', 'test')
    .stubEnv('AWS_PROFILE', undefined)
    .stubEnv('AWS_SESSION_TOKEN', undefined)
    .stubEnv('AWS_EC2_METADATA_DISABLED', 'true')
    .stubEnv('LICENSE_PRIVATE_BUCKET', 'private-test');
  local.S3_ENDPOINT = `http://127.0.0.1:${await listen(objects)}`;
  local.MALWARE_SCAN_PORT = await listen(scanner);
  local.SMTP_PORT = await listen(mail);
});
afterAll(async () => {
  objects.closeAllConnections();
  await Promise.all(servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  vi.unstubAllEnvs();
});
const bytes = Buffer.alloc(70001, 65),
  digest = createHash('sha256').update(bytes).digest('hex');
it.each(['releases', 'support', 'digital'] as const)('scans and verifies private %s using the S3 wire client', async (purpose) => {
  answer = 'stream: OK\0';
  const id = randomUUID(),
    key = `/private-test/${purpose}/1/${id}/${digest}`;
  expect(await storePrivateFile(bytes, 1, id, digest, purpose)).toBe('CLEAN');
  expect(scans.at(-1)?.equals(bytes)).toBe(true);
  expect(files.get(key)?.equals(bytes)).toBe(true);
  expect(writes.at(-1)).toMatchObject({
    'x-amz-server-side-encryption': 'AES256',
    'cache-control': 'private, no-store',
    'x-amz-checksum-sha256': Buffer.from(digest, 'hex').toString('base64'),
  });
  const read = () => readPrivateFile(1, id, digest, bytes.length, purpose);
  expect((await read()).equals(bytes)).toBe(true);
  expect(reads.at(-1)).toBe(`bytes=0-${bytes.length}`);
  files.set(key, Buffer.alloc(bytes.length, 66));
  await expect(read()).rejects.toMatchObject({ code: 'FILE_UNAVAILABLE' });
  files.set(key, bytes.subarray(1));
  await expect(read()).rejects.toMatchObject({ code: 'FILE_UNAVAILABLE' });
});
it.each([
  ['stream: fixture FOUND\0', 'MALWARE_DETECTED'],
  ['stream: NOT OK\0', 'MALWARE_SCANNER_UNAVAILABLE'],
  ['stream: ERROR\0stream: OK\0', 'MALWARE_SCANNER_UNAVAILABLE'],
  ['', 'MALWARE_SCANNER_UNAVAILABLE'],
])('refuses ambiguous or rejected scan %j before storage', async (response, code) => {
  answer = response;
  const before = writes.length;
  await expect(storePrivateFile(bytes, 1, randomUUID(), digest, 'releases')).rejects.toMatchObject({ code });
  expect(writes).toHaveLength(before);
});
it('does not allow private releases in the public bucket', async () => {
  answer = 'stream: OK\0';
  const before = writes.length;
  vi.stubEnv('LICENSE_PRIVATE_BUCKET', local.S3_BUCKET);
  try {
    await expect(storePrivateFile(bytes, 1, randomUUID(), digest, 'releases')).rejects.toMatchObject({
      code: 'PRIVATE_STORAGE_REQUIRED',
    });
  } finally {
    vi.stubEnv('LICENSE_PRIVATE_BUCKET', 'private-test');
  }
  expect(writes).toHaveLength(before);
});
it('reports a temporary SMTP rejection, then one accepted notice on retry', async () => {
  const message = {
    to: 'buyer@example.test',
    subject: 'License issued',
    text: 'Open My Licenses in Windels for details.',
  };
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect(await sendEmail(message)).toBe(false);
    expect(messages).toHaveLength(0);
    expect(JSON.stringify(log.mock.calls)).not.toContain(message.to);
    smtpAccept = true;
    expect(await sendEmail(message)).toBe(true);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(message.text);
  } finally {
    log.mockRestore();
  }
});

it.each(['disabled', 'sample-error'])('keeps the storage certification blocked for scanner state %s', async (state) => {
  const output = mkdtempSync(join(tmpdir(), 'license-provider-'));
  answer = state;
  try {
    // The existing certification runner uses NODE_ENV=test, where a missing
    // scanner can otherwise return a successful development-only result.
    const run = promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/provider-certification.ts'], {
      timeout: 12000,
      env: {
        NODE_ENV: 'test',
        CERTIFICATION_PROVIDER: 'storage',
        CERTIFICATION_LEVEL: 'full',
        CERTIFICATION_OUTPUT_DIR: output,
        JWT_ACCESS_SECRET: 'loopback-test-access-000000000000000000',
        JWT_REFRESH_SECRET: 'loopback-test-refresh-0000000000000000',
        DATABASE_URL: 'postgresql://127.0.0.1/unused',
        S3_ENDPOINT: local.S3_ENDPOINT,
        S3_FORCE_PATH_STYLE: 'true',
        S3_BUCKET: 'catalog-test',
        AWS_ACCESS_KEY_ID: 'test',
        AWS_SECRET_ACCESS_KEY: 'test',
        AWS_EC2_METADATA_DISABLED: 'true',
        AWS_REGION: local.AWS_REGION,
        MALWARE_SCAN_HOST: state === 'disabled' ? '' : local.MALWARE_SCAN_HOST,
        MALWARE_SCAN_PORT: String(local.MALWARE_SCAN_PORT),
      },
    });
    await expect(run).rejects.toMatchObject({ code: 1 });
    const report = JSON.parse(readFileSync(join(output, 'storage.json'), 'utf8'));
    expect(report.certificationVerdict).toBe('CERTIFICATION_BLOCKED_OR_FAILED');
    expect(report.results).toMatchObject([
      { check: 'storage.put-get-delete', status: 'passed' },
      { check: 'storage.malware.clean', status: state === 'disabled' ? 'failed' : 'passed' },
      { check: 'storage.malware.eicar-rejected', status: 'failed' },
    ]);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});
