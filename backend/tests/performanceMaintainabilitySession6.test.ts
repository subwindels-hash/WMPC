import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const backendRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(backendRoot, '..');

function sendRedisRaw(port: number, payload: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
      sock.write(payload);
    });
    let out = '';
    sock.on('data', (chunk) => {
      out += chunk.toString('utf8');
    });
    setTimeout(() => {
      sock.end();
      resolve(out);
    }, 80);
    sock.on('error', reject);
  });
}

describe('Session 6 — Performance, Offline Determinism, Redis Compatibility & Repo Hygiene', () => {
  it('miniredis declines HELLO 3 with -NOPROTO and replies to subscribed PING with ["pong", msg]', async () => {
    // Allocate free port
    const probe = net.createServer();
    await new Promise<void>((r) => probe.listen(0, '127.0.0.1', () => r()));
    const port = (probe.address() as net.AddressInfo).port;
    await new Promise<void>((r) => probe.close(() => r()));

    const proc = spawn(process.execPath, [path.join(backendRoot, 'scripts/miniredis.mjs')], {
      env: { ...process.env, REDIS_HOST: '127.0.0.1', REDIS_PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('miniredis start timeout')), 5000);
      proc.stdout.on('data', (d) => {
        if (String(d).includes('listening on')) {
          clearTimeout(timer);
          resolve();
        }
      });
    });

    try {
      const hello3Reply = await sendRedisRaw(port, '*2\r\n$5\r\nHELLO\r\n$1\r\n3\r\n');
      expect(hello3Reply).toContain('-NOPROTO unsupported protocol version');

      const pubsubPingReply = await sendRedisRaw(
        port,
        '*2\r\n$9\r\nSUBSCRIBE\r\n$11\r\nsocket.io#/\r\n*2\r\n$4\r\nPING\r\n$9\r\nkeepalive\r\n',
      );
      expect(pubsubPingReply).toContain('*2\r\n$4\r\npong\r\n$9\r\nkeepalive\r\n');
    } finally {
      proc.kill('SIGTERM');
    }
  });

  it('self-hosts Inter WOFF2 via next/font/local with zero Google Fonts network dependency and enables webpackMemoryOptimizations', () => {
    const layoutSrc = fs.readFileSync(path.join(repoRoot, 'frontend/src/app/layout.tsx'), 'utf8');
    expect(layoutSrc).toContain("from 'next/font/local'");
    expect(layoutSrc).not.toContain('next/font/google');
    expect(layoutSrc).not.toContain('fonts.gstatic.com');
    expect(layoutSrc).not.toContain('fonts.googleapis.com');

    const woff400 = path.join(repoRoot, 'frontend/src/app/fonts/inter-latin-400.woff2');
    const woff600 = path.join(repoRoot, 'frontend/src/app/fonts/inter-latin-600.woff2');
    expect(fs.statSync(woff400).size).toBeGreaterThan(10_000);
    expect(fs.statSync(woff600).size).toBeGreaterThan(10_000);

    const nextConfigSrc = fs.readFileSync(path.join(repoRoot, 'frontend/next.config.mjs'), 'utf8');
    expect(nextConfigSrc).toContain('webpackMemoryOptimizations: true');
    expect(nextConfigSrc).toContain('optimizePackageImports');
  });

  it('configures backend TypeScript incremental build without .d.ts AST bloat and single-pass Prisma client generation', () => {
    const tsconfig = JSON.parse(fs.readFileSync(path.join(backendRoot, 'tsconfig.json'), 'utf8'));
    expect(tsconfig.compilerOptions.strict).toBe(true);
    expect(tsconfig.compilerOptions.declaration).toBe(false);
    expect(tsconfig.compilerOptions.declarationMap).toBe(false);
    expect(tsconfig.compilerOptions.incremental).toBe(true);

    const genSrc = fs.readFileSync(path.join(backendRoot, 'scripts/generate-client.mjs'), 'utf8');
    expect(genSrc).not.toContain('await getDMMF(');
    expect(genSrc).toContain('await getGenerators(');
  });

  it('keeps repository root markdown inventory consolidated without duplicate (1) artifacts', () => {
    const rootMds = fs.readdirSync(repoRoot).filter((f) => f.endsWith('.md'));
    expect(rootMds.length).toBeLessThanOrEqual(28);
    expect(rootMds.some((f) => f.includes('(1)'))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, 'docs/archive/SPECIFICATION_V49_HISTORY.md'))).toBe(true);
  });
});
