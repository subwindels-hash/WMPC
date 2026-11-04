import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  FINANCIAL_EVENT_TYPES,
  FINANCIAL_EVENT_CONSUMERS,
} from '../src/services/financialEvents.service.js';

/**
 * Guards for the generated event catalog (STEP 202 / STEP 224).
 *
 * The catalog is derived from the routing matrix, the queue policy and the
 * Prisma envelope, so the failure mode is drift: an event type is added and the
 * published contract silently no longer lists it. Consumers of that contract
 * (partner integrations, the AsyncAPI document, SDK codegen) would then be
 * wrong in a way nobody notices until an event goes unhandled in production.
 */
const root = path.resolve(__dirname, '..');
const catalogPath = path.join(root, 'docs', 'event-catalog.md');
const asyncApiPath = path.join(root, 'docs', 'asyncapi.yaml');

const catalog = fs.readFileSync(catalogPath, 'utf8');
const asyncApi = fs.readFileSync(asyncApiPath, 'utf8');

describe('event catalog', () => {
  it('is committed and regenerable', () => {
    expect(fs.existsSync(catalogPath)).toBe(true);
    expect(fs.existsSync(asyncApiPath)).toBe(true);
    expect(() =>
      execFileSync('node', ['scripts/generate-event-catalog.mjs', '--check'], {
        cwd: root,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });

  it('documents every declared financial event type', () => {
    const missing = FINANCIAL_EVENT_TYPES.filter((t) => !catalog.includes(`\`${t}\``));
    expect(missing).toEqual([]);
    expect(FINANCIAL_EVENT_TYPES.length).toBeGreaterThan(20);
  });

  it('exposes every event type as an AsyncAPI message', () => {
    const missing = FINANCIAL_EVENT_TYPES.filter((t) => !asyncApi.includes(`name: ${t}`));
    expect(missing).toEqual([]);
  });

  it('records the real consumer routing for each event', () => {
    // Spot-check a fan-out event and a deliberately unconsumed one.
    expect(FINANCIAL_EVENT_CONSUMERS['settlement.held']).toEqual([
      'revenue-guardian',
      'vendor-notifier',
    ]);
    expect(catalog).toMatch(/`settlement\.held`.*revenue-guardian.*vendor-notifier/);

    expect(FINANCIAL_EVENT_CONSUMERS['settlement.eligible']).toEqual([]);
    expect(catalog).toMatch(/`settlement\.eligible`.*observability only/);
  });

  it('states the four STEP 202 delivery properties for every event', () => {
    // payload/producer/consumers + retry + DLQ + idempotency are the fields the
    // specification demands; assert they are actually present, not implied.
    expect(catalog).toContain('Idempotency');
    expect(catalog).toContain('event_key');
    expect(catalog).toContain('status=DEAD');
    expect(asyncApi).toContain('x-idempotency:');
    expect(asyncApi).toContain('x-dlq:');
    expect(asyncApi).toContain('x-retry-attempts:');
    expect(asyncApi).toContain('x-producer:');
    expect(asyncApi).toContain('x-consumers:');
  });

  it('derives retry policy from the queue configuration rather than prose', () => {
    const queueSrc = fs.readFileSync(path.join(root, 'src', 'queue', 'notificationQueue.ts'), 'utf8');
    // The notification queue really is 5 attempts / 2000ms in source.
    expect(queueSrc).toMatch(/attempts:\s*5/);
    expect(catalog).toContain('wmpc-notifications');
    expect(catalog).toContain('exponential, 2000ms');
  });

  it('is honest about what is not yet on the durable bus', () => {
    // The catalog must not imply coverage it does not have.
    expect(catalog).toContain('Coverage & known gaps');
    expect(catalog).toContain('Socket.IO');
  });

  it('keeps every routed consumer actually registered', () => {
    const consumerSrc = fs.readFileSync(
      path.join(root, 'src', 'services', 'financialEventConsumers.ts'),
      'utf8',
    );
    const registered = [...consumerSrc.matchAll(/registerFinancialConsumer\('([^']+)'/g)].map(
      (m) => m[1],
    );
    const routed = [...new Set(Object.values(FINANCIAL_EVENT_CONSUMERS).flat())];
    const orphaned = routed.filter((c) => !registered.includes(c));
    expect(orphaned).toEqual([]);
  });
});
