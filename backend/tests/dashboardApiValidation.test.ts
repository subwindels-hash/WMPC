import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getActiveDocument: vi.fn(),
  getAiAuditLogsByDate: vi.fn(),
}));

vi.mock('../src/services/legal.service.js', () => ({
  listDocuments: vi.fn(),
  getActiveDocument: mocks.getActiveDocument,
  getAcceptanceStatus: vi.fn(),
  acceptDocument: vi.fn(),
  pendingAcceptance: vi.fn(),
  createDataRequest: vi.fn(),
  listMyDataRequests: vi.fn(),
  exportUserData: vi.fn(),
}));

vi.mock('../src/services/aiAuditLog.service.js', () => ({
  createAiAuditLog: vi.fn(),
  listAiAuditLogs: vi.fn(),
  getAiAuditLog: vi.fn(),
  deleteAiAuditLog: vi.fn(),
  getAiAuditLogsByDate: mocks.getAiAuditLogsByDate,
  getHighRiskAiAuditLogs: vi.fn(),
}));

import { getActiveDocument } from '../src/controllers/legal.controller.js';
import { getAiAuditLogsByDate } from '../src/controllers/aiAuditLog.controller.js';

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
}

/**
 * Regression: GET /legal/documents/:type used to cast the raw path segment
 * into a Prisma enum. Any value outside LegalDocumentType (a stale lowercase
 * link, a typo) reached Prisma, which rejected the filter, and the public
 * legal page answered 500 INTERNAL_ERROR. Unknown types must be a clean 404
 * and must never touch the database.
 */
describe('legal document type validation', () => {
  it('answers 404 for an unknown document type without querying the database', async () => {
    mocks.getActiveDocument.mockReset();
    const res = makeResponse();
    let forwarded: unknown;

    await getActiveDocument(
      { params: { type: 'terms_of_service' } } as never,
      res as never,
      (error?: unknown) => { forwarded = error; },
    );

    expect(forwarded).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    expect(mocks.getActiveDocument).not.toHaveBeenCalled();
  });

  it('rejects every non-enum value', async () => {
    for (const type of ['', 'all', 'TERMS', 'PRIVACY-POLICY', '../etc/passwd']) {
      mocks.getActiveDocument.mockReset();
      const res = makeResponse();
      let forwarded: unknown;
      await getActiveDocument(
        { params: { type } } as never,
        res as never,
        (error?: unknown) => { forwarded = error; },
      );
      expect(forwarded).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
      expect(mocks.getActiveDocument).not.toHaveBeenCalled();
    }
  });

  it('passes a valid enum type through unchanged', async () => {
    mocks.getActiveDocument.mockReset();
    mocks.getActiveDocument.mockResolvedValue({ id: 1, type: 'TERMS_OF_SERVICE' });
    const res = makeResponse();
    let forwarded: unknown;

    await getActiveDocument(
      { params: { type: 'TERMS_OF_SERVICE' } } as never,
      res as never,
      (error?: unknown) => { forwarded = error; },
    );

    expect(forwarded).toBeUndefined();
    expect(mocks.getActiveDocument).toHaveBeenCalledWith('TERMS_OF_SERVICE');
    expect(res.statusCode).toBe(200);
  });
});

/**
 * Regression: GET /ai-audit-logs/by-date read startDate/endDate straight off
 * the query string. Missing or unparseable values became `Invalid Date`,
 * which Prisma cannot bind, so the admin audit dashboard received 500
 * INTERNAL_ERROR instead of a validation message naming the bad parameter.
 */
describe('ai audit log by-date query validation', () => {
  it('rejects a missing date range before hitting the service', async () => {
    mocks.getAiAuditLogsByDate.mockReset();
    const res = makeResponse();
    let forwarded: unknown;

    await getAiAuditLogsByDate({ query: {} } as never, res as never, (error?: unknown) => { forwarded = error; });

    expect(forwarded).toMatchObject({ name: 'ZodError' });
    expect(mocks.getAiAuditLogsByDate).not.toHaveBeenCalled();
  });

  it('names the missing bound in the validation details', async () => {
    const res = makeResponse();
    let forwarded: { issues?: Array<{ path: string[] }> } | undefined;

    await getAiAuditLogsByDate(
      { query: { startDate: '2026-01-01' } } as never,
      res as never,
      (error?: unknown) => { forwarded = error as typeof forwarded; },
    );

    expect(forwarded?.issues?.some((i) => i.path[0] === 'endDate')).toBe(true);
  });

  it('rejects unparseable dates', async () => {
    mocks.getAiAuditLogsByDate.mockReset();
    const res = makeResponse();
    let forwarded: unknown;

    await getAiAuditLogsByDate(
      { query: { startDate: 'notadate', endDate: 'x' } } as never,
      res as never,
      (error?: unknown) => { forwarded = error; },
    );

    expect(forwarded).toMatchObject({ name: 'ZodError' });
    expect(mocks.getAiAuditLogsByDate).not.toHaveBeenCalled();
  });

  it('rejects an inverted range', async () => {
    mocks.getAiAuditLogsByDate.mockReset();
    const res = makeResponse();
    let forwarded: unknown;

    await getAiAuditLogsByDate(
      { query: { startDate: '2026-12-31', endDate: '2026-01-01' } } as never,
      res as never,
      (error?: unknown) => { forwarded = error; },
    );

    expect(forwarded).toMatchObject({ name: 'ZodError' });
    expect(mocks.getAiAuditLogsByDate).not.toHaveBeenCalled();
  });

  it('coerces a valid range to Dates and forwards them', async () => {
    mocks.getAiAuditLogsByDate.mockReset();
    mocks.getAiAuditLogsByDate.mockResolvedValue([]);
    const res = makeResponse();
    let forwarded: unknown;

    await getAiAuditLogsByDate(
      { query: { startDate: '2026-01-01', endDate: '2026-12-31' } } as never,
      res as never,
      (error?: unknown) => { forwarded = error; },
    );

    expect(forwarded).toBeUndefined();
    const [start, end] = mocks.getAiAuditLogsByDate.mock.calls[0];
    expect(start).toBeInstanceOf(Date);
    expect(end).toBeInstanceOf(Date);
    expect((start as Date).toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(res.statusCode).toBe(200);
  });
});
