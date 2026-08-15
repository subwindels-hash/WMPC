import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  DELIVERY_CHANNELS,
  SENDING_CHANNELS,
  deliveryPlan,
  maskCode,
  claimUrl,
  renderGiftCardMessage,
  giftCardDeliveryContext,
} from '../src/services/giftCardDelivery.service.js';

/**
 * Delivery guards for the WMPC gift card pipeline (STEP 283).
 *
 * THE DEFECT THIS GUARDS. `createDistribution` wrote a row with
 * status 'QUEUED' and then did nothing at all. There was no worker, no
 * notification call, and no code path anywhere in the repository that ever
 * moved a distribution off 'QUEUED' or set `sent_at`. A distribution was an
 * intent record that never became a delivery, so a purchased gift card never
 * reached its recipient. This was reproduced against real PostgreSQL 17.10:
 *
 *   [DISTRIBUTE] channel=email recipient=buyer@example.com
 *                status=QUEUED sent_at=null   -> stayed QUEUED forever
 *
 * Separately, the only way to move a card from UNACTIVATED to ACTIVE was a
 * manual admin call to POST /cards/:id/activate, so even a delivered code was
 * unredeemable until a human intervened.
 *
 * The fix is `giftCardDelivery.service.ts`, which actually sends, records the
 * outcome on the distribution row, and activates the card as part of issuing.
 *
 * These are source-contract and pure-function tests: they run offline with no
 * database and no SMTP/SMS transport, in line with the rest of the suite.
 */

const SERVICE = path.resolve(__dirname, '../src/services/giftCardDelivery.service.ts');
const CONTROLLER = path.resolve(__dirname, '../src/controllers/giftCardPlatform.controller.ts');
const ROUTES = path.resolve(__dirname, '../src/routes/giftCardPlatform.routes.ts');

const service = fs.readFileSync(SERVICE, 'utf8');
const controller = fs.readFileSync(CONTROLLER, 'utf8');
const routes = fs.readFileSync(ROUTES, 'utf8');

describe('gift card delivery — channel decisions', () => {
  it('treats email and sms as the only channels that send outbound', () => {
    expect([...SENDING_CHANNELS].sort()).toEqual(['email', 'sms']);
    for (const channel of SENDING_CHANNELS) {
      expect(DELIVERY_CHANNELS).toContain(channel);
    }
  });

  it('sends when a sending channel has a recipient', () => {
    expect(deliveryPlan('email', 'buyer@example.com').action).toBe('SEND');
    expect(deliveryPlan('sms', '+2348012345678').action).toBe('SEND');
  });

  it('rejects a sending channel with no recipient instead of silently queueing', () => {
    for (const channel of SENDING_CHANNELS) {
      const plan = deliveryPlan(channel, undefined);
      expect(plan.action).toBe('REJECT');
      expect(plan.reason).toMatch(/recipient/i);
    }
  });

  it('materialises link, print and pos rather than faking an outbound send', () => {
    for (const channel of ['link', 'print', 'pos'] as const) {
      expect(deliveryPlan(channel, null).action).toBe('MATERIALISE');
    }
  });

  it('rejects an unknown channel', () => {
    expect(deliveryPlan('carrier-pigeon', 'x').action).toBe('REJECT');
  });
});

describe('gift card delivery — the code is a bearer credential', () => {
  it('masks all but the last four characters', () => {
    expect(maskCode('WMPC-ABCDEF123456')).toBe('*************3456');
    expect(maskCode('WMPC-ABCDEF123456')).not.toContain('ABCDEF');
  });

  it('never returns a mask longer or shorter than the input', () => {
    for (const code of ['WMPC-1', 'WMPC-ABCDEF123456', 'A'.repeat(40)]) {
      expect(maskCode(code)).toHaveLength(code.length);
    }
  });

  it('does not log the raw code anywhere in the service', () => {
    // Any logger call that interpolates a bare `code` would leak a spendable
    // credential into log aggregation.
    const logLines = service
      .split('\n')
      .filter((l) => /logger\.(info|warn|error|debug)/.test(l));
    for (const line of logLines) {
      expect(line).not.toMatch(/\$\{\s*(card\.)?code\s*\}/);
      expect(line).not.toMatch(/\bcode\s*:\s*(card\.)?code\b/);
    }
  });

  it('stores only a masked code in lifecycle metadata', () => {
    expect(service).toMatch(/code:\s*maskCode\(/);
  });
});

describe('gift card delivery — message rendering', () => {
  it('builds a claim url from the configured frontend origin', () => {
    const url = claimUrl('WMPC-TEST-1234');
    expect(url).toContain('WMPC-TEST-1234');
    expect(url).toMatch(/^https?:\/\//);
  });

  it('puts the real code in the recipient message', () => {
    // The recipient is the one party who must see the unmasked code.
    const msg = renderGiftCardMessage({
      code: 'WMPC-TEST-1234',
      amount: 5000,
      currency: 'NGN',
    });
    expect(msg.subject).toBeTruthy();
    expect(msg.text).toContain('WMPC-TEST-1234');
    expect(msg.html).toContain('WMPC-TEST-1234');
  });
});

describe('gift card delivery — worker context', () => {
  it('runs as a platform super admin with a service identity, not a user', () => {
    const ctx = giftCardDeliveryContext();
    // Delivery runs outside any HTTP request, so there is no request-scoped
    // context to inherit; it must declare its own or RLS rejects the write.
    expect(ctx.platformRole).toBe('SUPER_ADMIN');
    expect(ctx.serviceIdentity).toBe('giftCardDelivery.worker');
    expect(ctx.userId).toBeNull();
  });
});

describe('gift card delivery — distribution no longer dead-ends at QUEUED', () => {
  it('advances the distribution row to SENT and stamps sent_at', () => {
    expect(service).toMatch(/'SENT'/);
    expect(service).toMatch(/data:\s*\{\s*status:\s*nextStatus,\s*sent_at:/);
  });

  it('only stamps sent_at when the send actually succeeded', () => {
    expect(service).toMatch(/sent_at:\s*ok\s*\?\s*new Date\(\)\s*:\s*null/);
  });

  it('records a failure state rather than leaving a failed send as QUEUED', () => {
    expect(service).toMatch(/'FAILED'/);
    expect(service).toMatch(/DELIVERY_FAILED/);
  });

  it('is idempotent — an already-sent distribution is never re-sent', () => {
    // Re-sending is a real hazard: the code is bearer value, and a duplicate
    // send widens the blast radius of a leaked mailbox.
    expect(service).toMatch(/alreadySent/);
  });

  it('performs transport I/O outside the database transaction', () => {
    // Holding a PG transaction open across an SMTP/HTTP call burns a pooled
    // connection for the duration of a third-party timeout.
    const sendIdx = service.indexOf('await sendEmail(');
    const txIdx = service.indexOf('withTenantContext');
    expect(sendIdx).toBeGreaterThan(-1);
    expect(txIdx).toBeGreaterThan(-1);
    // The transport call must not be nested inside a withTenantContext callback.
    const beforeSend = service.slice(0, sendIdx);
    const opened = (beforeSend.match(/withTenantContext\(/g) ?? []).length;
    const closed = (beforeSend.match(/\}\);/g) ?? []).length;
    expect(closed).toBeGreaterThanOrEqual(opened);
  });
});

describe('gift card delivery — the capability is actually reachable', () => {
  // A service with no callers is the exact failure mode being fixed: code that
  // exists, passes typecheck, and can never run.
  it('is imported by the gift card platform controller', () => {
    expect(controller).toMatch(/giftCardDelivery\.service\.js/);
  });

  it('exposes deliver, drain and issue handlers', () => {
    expect(controller).toMatch(/export async function deliverDistribution/);
    expect(controller).toMatch(/export async function processQueuedDistributions/);
    expect(controller).toMatch(/export async function issueAndDeliver/);
  });

  it('routes HTTP verbs to those handlers', () => {
    expect(routes).toMatch(/distributions\/:id\/deliver['"]\s*,\s*c\.deliverDistribution/);
    expect(routes).toMatch(/distributions\/process['"]\s*,\s*c\.processQueuedDistributions/);
    expect(routes).toMatch(/cards\/:id\/issue['"]\s*,\s*c\.issueAndDeliver/);
  });

  it('takes the card id from the path, not a body field that could disagree', () => {
    const handler = controller.slice(controller.indexOf('export async function issueAndDeliver'));
    const body = handler.slice(0, handler.indexOf('successResponse'));
    expect(body).toMatch(/req\.params\.id/);
    expect(body).not.toMatch(/cardId:\s*z\.number\(\)/);
  });
});

describe('gift card delivery — issuing activates the card', () => {
  it('moves UNACTIVATED to ACTIVE so a delivered code is redeemable', () => {
    // Before the fix the only activation path was a manual admin endpoint, so
    // a delivered card sat UNACTIVATED and redeemCard rejected it.
    const issue = service.slice(service.indexOf('export async function issueAndDeliver'));
    expect(issue).toMatch(/UNACTIVATED/);
    expect(issue).toMatch(/'ACTIVE'/);
  });

  it('refuses to resurrect a terminal card', () => {
    const issue = service.slice(service.indexOf('export async function issueAndDeliver'));
    expect(issue).toMatch(/INVALID_TRANSITION/);
  });
});
