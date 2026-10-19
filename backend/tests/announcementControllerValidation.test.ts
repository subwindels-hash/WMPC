import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ analytics: vi.fn() }));
vi.mock('../src/services/announcement.service.js', () => ({
  analytics: mocks.analytics,
  ANNOUNCEMENT_STATUSES: ['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'EXPIRED', 'ARCHIVED'],
  ANNOUNCEMENT_TYPES: ['PROMOTIONAL', 'INFORMATIONAL', 'EMERGENCY_SYSTEM', 'FEATURE_UPDATE', 'EVENT', 'VENDOR_PROMOTION'],
  ANNOUNCEMENT_PRIORITIES: ['CRITICAL_SYSTEM', 'SECURITY', 'IMPORTANT_PLATFORM', 'PROMOTIONAL', 'VENDOR_PROMOTION', 'GENERAL_INFORMATION'],
}));

import { analytics } from '../src/controllers/announcement.controller.js';

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
}

describe('announcement by-id parameter validation', () => {
  it('rejects non-numeric analytics IDs with a Zod validation error before database access', async () => {
    mocks.analytics.mockReset();
    const res = makeResponse();
    let forwarded: unknown;
    await analytics(
      { params: { id: 'not-a-number' } } as never,
      res as never,
      (error?: unknown) => { forwarded = error; },
    );

    expect(forwarded).toMatchObject({ name: 'ZodError' });
    expect(mocks.analytics).not.toHaveBeenCalled();
  });

  it('rejects zero and fractional IDs before database access', async () => {
    for (const id of ['0', '1.5']) {
      const res = makeResponse();
      let forwarded: unknown;
      await analytics(
        { params: { id } } as never,
        res as never,
        (error?: unknown) => { forwarded = error; },
      );
      expect(forwarded).toMatchObject({ name: 'ZodError' });
    }
    expect(mocks.analytics).not.toHaveBeenCalled();
  });
});
