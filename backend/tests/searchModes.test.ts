import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import sharp from 'sharp';

/**
 * Unified search — HTTP contract for modes 2 (voice), 3 (image) and 4 (barcode).
 *
 * These are controller-level tests: the catalogue services are stubbed so the
 * assertions are about the CONTRACT (validation, honest failures, analytics
 * tagging, response shape) and never about invented products. The real
 * decoder and the real GS1/QR rules are covered by barcodeDecoder.test.ts and
 * barcodeSearch.test.ts; real catalogue resolution by barcodeSearchDb.test.ts.
 */
const {
  searchUnifiedMock,
  searchProductsMock,
  transcribeMock,
  searchByImageMock,
  visualIndexStatsMock,
  barcodeLookupMock,
  extractImageTextMock,
  ocrEnabledMock,
  recognizeImageMock,
  trackEventMock,
  recordMeasurementMock,
} = vi.hoisted(() => ({
  searchUnifiedMock: vi.fn(),
  searchProductsMock: vi.fn(),
  transcribeMock: vi.fn(),
  searchByImageMock: vi.fn(),
  visualIndexStatsMock: vi.fn(),
  barcodeLookupMock: vi.fn(),
  extractImageTextMock: vi.fn(),
  ocrEnabledMock: vi.fn(),
  recognizeImageMock: vi.fn(),
  trackEventMock: vi.fn(),
  recordMeasurementMock: vi.fn(),
}));

vi.mock('../src/services/search.service.js', () => ({
  searchUnified: searchUnifiedMock,
  searchProducts: searchProductsMock,
  searchPlatformContext: () => ({ tenantId: null, platformRole: 'SUPER_ADMIN' }),
}));
vi.mock('../src/services/voiceSearch.service.js', () => ({ transcribeAudio: transcribeMock }));
vi.mock('../src/services/imageSearch.service.js', () => ({
  searchByImage: searchByImageMock,
  visualIndexStats: visualIndexStatsMock,
  indexProductImage: vi.fn(),
  reindexAllProductImages: vi.fn(),
}));
vi.mock('../src/services/barcodeSearch.service.js', () => ({
  barcodeLookup: barcodeLookupMock,
  validateBarcodeInput: vi.fn((code: string) => ({ code, format: 'EAN_13', valid: true })),
  classifyQrPayload: vi.fn(() => ({ kind: 'TEXT', action: 'SEARCH_CATALOG' })),
  trustedQrHosts: () => ['windelslife.com'],
  listProductBarcodes: vi.fn(),
  setProductBarcodes: vi.fn(),
  barcodeAvailability: vi.fn(),
}));
vi.mock('../src/services/searchOcr.service.js', () => ({
  ocrEnabled: ocrEnabledMock,
  extractImageText: extractImageTextMock,
}));
vi.mock('../src/services/aiInference.service.js', () => ({
  recognizeImageForSearch: recognizeImageMock,
}));
vi.mock('../src/services/analytics.service.js', () => ({ trackEvent: trackEventMock }));
vi.mock('../src/services/searchMeasurement.service.js', () => ({ recordSearchMeasurement: recordMeasurementMock }));

import { barcodeSearch, imageSearch, voiceSearch } from '../src/controllers/search.controller.js';

/** A buffer that really is a WebM/Opus recording (EBML header + payload). */
function webmAudio(bytes = 2048) {
  return Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(bytes)]);
}

function mockResponse() {
  const res = { statusCode: 0, body: null as unknown, json(data: unknown) { this.body = data; return this; }, status(code: number) { this.statusCode = code; return this; } };
  return res as unknown as Response & { statusCode: number; body: { success: boolean; data: unknown; meta?: Record<string, unknown> } };
}

const EMPTY_UNIFIED = {
  query: '', products: [], services: [], vendors: [],
  meta: { products: { page: 1, limit: 20, total: 0, totalPages: 0 }, services: { page: 1, limit: 20, total: 0, totalPages: 0 }, total: 0 },
};

beforeEach(() => {
  vi.clearAllMocks();
  trackEventMock.mockResolvedValue(undefined);
  recordMeasurementMock.mockResolvedValue('token-1234567890');
  searchUnifiedMock.mockResolvedValue(EMPTY_UNIFIED);
  searchProductsMock.mockResolvedValue({ items: [], meta: { pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } } });
  visualIndexStatsMock.mockResolvedValue({ indexedProducts: 25, activeProducts: 40 });
  ocrEnabledMock.mockReturnValue(false);
  recognizeImageMock.mockResolvedValue(null);
});

describe('POST /search/voice — mode 2', () => {
  it('searches the browser transcript through the unified pipeline and returns it for review', async () => {
    transcribeMock.mockResolvedValue({ text: 'silver wrist watch', provider: 'web-speech', language: 'en-NG' });
    searchUnifiedMock.mockResolvedValue({
      ...EMPTY_UNIFIED,
      query: 'silver wrist watch',
      products: [{ id: 7, name: 'Silver Watch', price: '45000', currency: 'NGN' }],
      meta: { ...EMPTY_UNIFIED.meta, total: 1 },
    });
    const req = { body: { webSpeechText: 'silver wrist watch', language: 'en-NG', entityType: 'product' }, user: { userId: 3 }, ip: '127.0.0.1' } as unknown as Request;
    const res = mockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await voiceSearch(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(searchUnifiedMock).toHaveBeenCalledWith(expect.objectContaining({ q: 'silver wrist watch', entityType: 'product' }));
    const body = res.body;
    expect(body.success).toBe(true);
    expect((body.data as { transcript: { text: string; provider: string } }).transcript).toMatchObject({ text: 'silver wrist watch', provider: 'web-speech' });
    expect((body.data as { items: unknown[] }).items).toHaveLength(1); // legacy mobile contract
    expect((body.data as { results: { products: unknown[] } }).results.products).toHaveLength(1); // unified contract
    expect(body.meta?.mode).toBe('voice');
    // Analytics must know which mode produced the query.
    expect(recordMeasurementMock).toHaveBeenCalledWith(expect.objectContaining({ searchType: 'VOICE' }));
    expect(trackEventMock).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'SEARCH', metadata: expect.objectContaining({ mode: 'voice' }) }));
  });

  it('can transcribe a server-recorded clip without searching before shopper review', async () => {
    transcribeMock.mockResolvedValue({ text: 'laptop repair', provider: 'server', language: 'en-NG' });
    const req = { body: { audioBase64: webmAudio().toString('base64'), audioMimeType: 'audio/webm', language: 'en-NG', transcribeOnly: true }, ip: '127.0.0.1' } as unknown as Request;
    const res = mockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await voiceSearch(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(searchUnifiedMock).not.toHaveBeenCalled();
    expect(trackEventMock).not.toHaveBeenCalled();
    expect(recordMeasurementMock).not.toHaveBeenCalled();
    expect(res.body.data).toMatchObject({
      transcript: { text: 'laptop repair', provider: 'server', language: 'en-NG' },
      transcriptionOnly: true,
    });
    expect(res.body.meta).toMatchObject({ mode: 'voice', stage: 'transcription' });
  });

  it('never claims success when the transcript came back empty', async () => {
    transcribeMock.mockResolvedValue({ text: '   ', provider: 'server' });
    const req = { body: { audioBase64: webmAudio().toString('base64'), audioMimeType: 'audio/webm' }, ip: '127.0.0.1' } as unknown as Request;
    const res = mockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await voiceSearch(req, res, next);

    expect(searchUnifiedMock).not.toHaveBeenCalled();
    const error = next.mock.calls[0][0] as { statusCode: number; code: string; message: string };
    expect(error.statusCode).toBe(422);
    expect(error.code).toBe('EMPTY_TRANSCRIPT');
    expect(error.message).toMatch(/could not hear/i);
  });

  it('passes a configured provider failure straight through (503, with the real reason)', async () => {
    const failure = Object.assign(new Error('No speech-to-text provider is configured.'), { statusCode: 503, code: 'STT_UNAVAILABLE' });
    transcribeMock.mockRejectedValue(failure);
    const req = { body: { audioBase64: webmAudio().toString('base64'), audioMimeType: 'audio/webm' }, ip: '127.0.0.1' } as unknown as Request;
    const next = vi.fn() as unknown as NextFunction;

    await voiceSearch(req, mockResponse(), next);

    expect(next).toHaveBeenCalledWith(failure);
    expect(searchUnifiedMock).not.toHaveBeenCalled();
  });

  it('rejects a request that carries neither a transcript nor audio', async () => {
    const req = { body: {}, ip: '127.0.0.1' } as unknown as Request;
    const next = vi.fn() as unknown as NextFunction;
    await voiceSearch(req, mockResponse(), next);
    const error = next.mock.calls[0][0] as { statusCode: number; code: string };
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('NO_VOICE_INPUT');
  });

  it('rejects audio that is not audio (magic bytes beat the declared mimetype)', async () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2048)]);
    const req = { body: { audioBase64: png.toString('base64'), audioMimeType: 'audio/webm' }, ip: '127.0.0.1' } as unknown as Request;
    const next = vi.fn() as unknown as NextFunction;

    await voiceSearch(req, mockResponse(), next);

    expect(transcribeMock).not.toHaveBeenCalled();
    expect((next.mock.calls[0][0] as { code: string }).code).toBe('UNSUPPORTED_AUDIO');
  });
});

describe('POST /search/image — mode 3', () => {
  async function photo(width = 64, height = 48) {
    return sharp({ create: { width, height, channels: 3, background: '#5b8dd9' } }).jpeg().toBuffer();
  }

  it('returns real visual matches with similarity and the honest index state', async () => {
    searchByImageMock.mockResolvedValue({
      queryHash: 'abcd1234abcd1234',
      matches: [{ product: { id: 11, name: 'Blue Sneakers', price: '25000', currency: 'NGN' }, similarity: 88 }],
    });
    const req = { file: { buffer: await photo(), mimetype: 'image/jpeg' }, body: {}, user: null, ip: '127.0.0.1' } as unknown as Request;
    const res = mockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await imageSearch(req, res, next);

    expect(next).not.toHaveBeenCalled();
    const data = res.body.data as { matches: Array<{ similarity: number; matchedOn: string }>; index: { indexedProducts: number }; notice?: string; retention: string };
    expect(data.matches[0]).toMatchObject({ similarity: 88, matchedOn: 'visual-hash' });
    expect(data.index.indexedProducts).toBe(25);
    expect(data.notice).toBeUndefined();
    expect(data.retention).toMatch(/never stored/i);
    expect(recordMeasurementMock).toHaveBeenCalledWith(expect.objectContaining({ searchType: 'IMAGE' }));
  });

  it('searches by recognized visible contents and merges grounded text results with hash matches', async () => {
    searchByImageMock.mockResolvedValue({
      queryHash: 'abcd1234abcd1234',
      matches: [
        { product: { id: 11, name: 'Black leather boots' }, similarity: 70 },
        { product: { id: 22, name: 'Black work shoes' }, similarity: 68 },
      ],
    });
    recognizeImageMock.mockResolvedValue({ query: 'black leather boots ankle high', model: 'qwen2.5vl:3b' });
    searchProductsMock.mockResolvedValue({
      items: [
        { id: 11, name: 'Black leather boots' },
        { id: 33, name: 'Ankle boots in leather' },
      ],
      meta: { pagination: { page: 1, limit: 8, total: 2, totalPages: 1 } },
    });
    const res = mockResponse();

    await imageSearch({ file: { buffer: await photo(), mimetype: 'image/jpeg' }, body: {}, ip: '127.0.0.1' } as unknown as Request, res, vi.fn() as unknown as NextFunction);

    expect(searchProductsMock).toHaveBeenCalledWith({ q: 'black leather boots ankle high', limit: 8 });
    const data = res.body.data as {
      recognition: { query: string; model: string };
      matches: Array<{ product: { id: number }; matchedOn: string }>;
    };
    expect(data.recognition).toEqual({ query: 'black leather boots ankle high', model: 'qwen2.5vl:3b' });
    expect(data.matches.map((match) => match.product.id)).toEqual([11, 33, 22]);
    expect(data.matches[0].matchedOn).toBe('image-content');
    expect(data.matches[2].matchedOn).toBe('visual-hash');
    expect(JSON.stringify(trackEventMock.mock.calls)).not.toContain('black leather boots');
  });

  it('says plainly when the visual index is empty instead of showing a fake empty grid', async () => {
    visualIndexStatsMock.mockResolvedValue({ indexedProducts: 0, activeProducts: 40 });
    searchByImageMock.mockResolvedValue({ queryHash: 'x', matches: [] });
    const req = { file: { buffer: await photo(), mimetype: 'image/jpeg' }, body: {}, ip: '127.0.0.1' } as unknown as Request;
    const res = mockResponse();

    await imageSearch(req, res, vi.fn() as unknown as NextFunction);

    const data = res.body.data as { notice: string; matches: unknown[] };
    expect(data.matches).toEqual([]);
    expect(data.notice).toMatch(/no product images are indexed yet/i);
    expect(data.notice).toMatch(/image\/reindex/);
  });

  it('adds OCR-derived catalogue matches when a provider is configured, and never invents them when it is not', async () => {
    searchByImageMock.mockResolvedValue({ queryHash: 'x', matches: [] });

    ocrEnabledMock.mockReturnValue(false);
    const withoutOcr = mockResponse();
    await imageSearch({ file: { buffer: await photo(), mimetype: 'image/jpeg' }, body: {}, ip: '127.0.0.1' } as unknown as Request, withoutOcr, vi.fn() as unknown as NextFunction);
    expect((withoutOcr.body.data as { ocr: unknown }).ocr).toBeNull();
    expect(extractImageTextMock).not.toHaveBeenCalled();

    ocrEnabledMock.mockReturnValue(true);
    extractImageTextMock.mockResolvedValue({ text: 'Nike Air Zoom size 42', provider: 'configured', terms: ['nike', 'zoom', 'size'], durationMs: 120 });
    searchProductsMock.mockResolvedValue({ items: [{ id: 21, name: 'Nike Air Zoom 42', price: '88000', currency: 'NGN' }], meta: { pagination: { page: 1, limit: 8, total: 1, totalPages: 1 } } });
    const withOcr = mockResponse();
    await imageSearch({ file: { buffer: await photo(), mimetype: 'image/jpeg' }, body: {}, ip: '127.0.0.1' } as unknown as Request, withOcr, vi.fn() as unknown as NextFunction);
    const data = withOcr.body.data as { ocr: { text: string; terms: string[] }; matches: Array<{ matchedOn: string }> };
    expect(data.ocr.terms).toContain('nike');
    expect(data.matches.some((match) => match.matchedOn === 'ocr-text')).toBe(true);
  });

  it('honours an explicit useOcr=false opt-out', async () => {
    ocrEnabledMock.mockReturnValue(true);
    searchByImageMock.mockResolvedValue({ queryHash: 'x', matches: [] });
    const res = mockResponse();
    await imageSearch({ file: { buffer: await photo(), mimetype: 'image/jpeg' }, body: { useOcr: 'false' }, ip: '127.0.0.1' } as unknown as Request, res, vi.fn() as unknown as NextFunction);
    expect(extractImageTextMock).not.toHaveBeenCalled();
    expect((res.body.data as { ocr: unknown }).ocr).toBeNull();
  });

  it('requires a file and rejects non-image uploads with an actionable message', async () => {
    const next = vi.fn() as unknown as NextFunction;
    await imageSearch({ body: {}, ip: '127.0.0.1' } as unknown as Request, mockResponse(), next);
    expect((next.mock.calls[0][0] as { code: string }).code).toBe('NO_IMAGE');

    const next2 = vi.fn() as unknown as NextFunction;
    await imageSearch({ file: { buffer: Buffer.from('<?xml version="1.0"?><svg/>'), mimetype: 'image/svg+xml' }, body: {}, ip: '127.0.0.1' } as unknown as Request, mockResponse(), next2);
    expect((next2.mock.calls[0][0] as { statusCode: number; code: string })).toMatchObject({ statusCode: 415, code: 'UNSUPPORTED_IMAGE' });
  });
});

describe('POST /search/barcode — mode 4', () => {
  const sneaker = {
    id: 31, name: 'WMPC Sneakers', slug: 'wmpc-sneakers', price: 25000, currency: 'NGN',
    product_type: 'PHYSICAL', stock: 4, status: 'ACTIVE', image: '/uploads/sneaker.jpg',
    average_rating: 4.5, rating_count: 12, vendor: { id: 5, name: 'Lagos Kicks', is_verified: true },
    category: { id: 2, name: 'Shoes' }, url: '/products/31',
  };

  it('returns the matched listing with a direct link, price and vendor', async () => {
    barcodeLookupMock.mockResolvedValue({
      code: '5901234123457', scannedValue: '5901234123457', format: 'EAN_13', matchedBy: 'barcode',
      found: true, product: sneaker, additionalMatches: [], alternatives: [], qr: null,
      message: 'Matched WMPC Sneakers by barcode.', analyticsLabel: 'ean_13:barcode',
    });
    const req = { body: { code: '5901234123457', format: 'EAN_13' }, user: null, ip: '127.0.0.1' } as unknown as Request;
    const res = mockResponse();
    const next = vi.fn() as unknown as NextFunction;

    await barcodeSearch(req, res, next);

    expect(next).not.toHaveBeenCalled();
    const data = res.body.data as typeof sneaker & { found: boolean; product: typeof sneaker };
    expect(data.found).toBe(true);
    expect(data.product).toMatchObject({ id: 31, url: '/products/31', currency: 'NGN' });
    expect(res.body.meta?.mode).toBe('barcode');
    expect(recordMeasurementMock).toHaveBeenCalledWith(expect.objectContaining({ searchType: 'BARCODE' }));
  });

  it('answers an unknown code with "not found" plus real alternatives, never a fabricated product', async () => {
    barcodeLookupMock.mockResolvedValue({
      code: '0000000000000', scannedValue: '0000000000000', format: 'EAN_13', matchedBy: null,
      found: false, product: null, additionalMatches: [],
      alternatives: [{ ...sneaker, id: 32, name: 'Similar sneakers' }],
      qr: null, message: 'Product not found — no published WMPC listing carries this code.', analyticsLabel: 'ean_13:not-found',
    });
    const req = { body: { code: '0000000000000', alternativeQuery: 'sneakers' }, ip: '127.0.0.1' } as unknown as Request;
    const res = mockResponse();

    await barcodeSearch(req, res, vi.fn() as unknown as NextFunction);

    const data = res.body.data as { found: boolean; product: unknown; alternatives: unknown[]; message: string };
    expect(data.found).toBe(false);
    expect(data.product).toBeNull();
    expect(data.alternatives).toHaveLength(1);
    expect(data.message).toMatch(/product not found/i);
  });

  it('never logs a raw QR payload — only its class', async () => {
    barcodeLookupMock.mockResolvedValue({
      code: 'https://evil.example/x', scannedValue: 'https://evil.example/x', format: 'QR', matchedBy: null,
      found: false, product: null, additionalMatches: [], alternatives: [],
      qr: { kind: 'EXTERNAL_URL', action: 'COPY', warning: 'Not a WMPC address.' },
      message: 'Not a WMPC address.', analyticsLabel: 'qr:external_url',
    });
    const req = { body: { code: 'https://evil.example/x?token=secret', format: 'QR_CODE' }, ip: '127.0.0.1' } as unknown as Request;

    await barcodeSearch(req, mockResponse(), vi.fn() as unknown as NextFunction);

    const tracked = trackEventMock.mock.calls[0][0] as { metadata: Record<string, unknown> };
    expect(tracked.metadata.q).toBe('qr:external_url');
    expect(JSON.stringify(tracked.metadata)).not.toMatch(/evil\.example/);
    const measured = recordMeasurementMock.mock.calls[0][0] as { query: string };
    expect(measured.query).toBe('qr:external_url');
  });

  it('validates the payload: empty and oversized codes are refused before any lookup', async () => {
    const next = vi.fn() as unknown as NextFunction;
    await barcodeSearch({ body: { code: '' }, ip: '127.0.0.1' } as unknown as Request, mockResponse(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(barcodeLookupMock).not.toHaveBeenCalled();

    const next2 = vi.fn() as unknown as NextFunction;
    await barcodeSearch({ body: { code: 'x'.repeat(5000) }, ip: '127.0.0.1' } as unknown as Request, mockResponse(), next2);
    expect(next2).toHaveBeenCalledOnce();
    expect(barcodeLookupMock).not.toHaveBeenCalled();
  });
});
