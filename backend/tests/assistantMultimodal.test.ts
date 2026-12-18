import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  barcodeLookup: vi.fn(), validate: vi.fn(), qr: vi.fn(),
  searchByImage: vi.fn(), visualStats: vi.fn(), transcribe: vi.fn(), engines: vi.fn(), ocr: vi.fn(),
}));

vi.mock('../src/services/barcodeSearch.service.js', () => ({
  barcodeLookup: mocks.barcodeLookup,
  validateBarcodeInput: mocks.validate,
  classifyQrPayload: mocks.qr,
}));
vi.mock('../src/services/imageSearch.service.js', () => ({ searchByImage: mocks.searchByImage, visualIndexStats: mocks.visualStats }));
vi.mock('../src/services/voiceSearch.service.js', () => ({ transcribeAudio: mocks.transcribe, voiceEngines: mocks.engines }));
vi.mock('../src/services/searchOcr.service.js', () => ({ ocrEnabled: mocks.ocr }));

import { answerBarcodeScan, answerImageSearch, assistantModalities, transcribeForAssistant } from '../src/services/assistantMultimodal.service.js';

const foundBarcode = {
  code: '5901234123457', scannedValue: '5901234123457', format: 'EAN_13', matchedBy: 'barcode', found: true,
  product: { id: 77, name: 'Ankara Print Dress', price: 25000, currency: 'NGN', stock: 2 },
  additionalMatches: [], alternatives: [], qr: null, message: 'Found', analyticsLabel: 'barcode',
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.validate.mockReturnValue({ ok: true, code: '5901234123457', format: 'EAN_13' });
  mocks.qr.mockReturnValue(null);
  mocks.visualStats.mockResolvedValue({ indexedProducts: 0, activeProducts: 120 });
  mocks.engines.mockReturnValue([{ id: 'browser', available: true, detail: 'on-device' }, { id: 'server', available: false, detail: 'Not configured' }]);
  mocks.ocr.mockReturnValue(false);
});

describe('assistant multimodal intake', () => {
  it('reports the real capability state instead of assuming everything works', async () => {
    const modalities = await assistantModalities();
    expect(modalities.text.available).toBe(true);
    expect(modalities.image).toMatchObject({ available: false, indexedProducts: 0, activeProducts: 120 });
    expect(modalities.image.maxUploadBytes).toBeLessThanOrEqual(5 * 1024 * 1024);
    expect(modalities.voice.serverTranscription.available).toBe(false);
    expect(modalities.ocr.available).toBe(false);
    expect(modalities.barcode.available).toBe(true);
  });

  it('answers a scanned barcode only from the listings the scan service returned', async () => {
    mocks.barcodeLookup.mockResolvedValue(foundBarcode);
    const result = await answerBarcodeScan('5901234123457');
    expect(result.ok).toBe(true);
    expect(result.items).toEqual([expect.objectContaining({ id: 77, title: 'Ankara Print Dress', price: 25000 })]);
    expect(result.answer).toContain('Ankara Print Dress');
    expect(mocks.barcodeLookup).toHaveBeenCalledWith('5901234123457', expect.objectContaining({ format: null }));
  });

  it('preserves service listing type and URL for assistant barcode matches', async () => {
    mocks.barcodeLookup.mockResolvedValue({
      ...foundBarcode,
      product: { ...foundBarcode.product, product_type: 'SERVICE', url: '//attacker.example/phish' },
    });
    const result = await answerBarcodeScan('5901234123457');
    expect(result.items[0]).toMatchObject({ id: 77, product_type: 'SERVICE', url: '/services/77' });
  });

  it('says an unknown code is unknown instead of inventing a product', async () => {
    mocks.barcodeLookup.mockResolvedValue({ ...foundBarcode, found: false, product: null, alternatives: [], message: 'No product matches this barcode.' });
    const result = await answerBarcodeScan('0000000000000');
    expect(result.ok).toBe(false);
    expect(result.items).toEqual([]);
    expect(result.answer).toContain('No product matches this barcode');
  });

  it('treats an external QR payload as data, never an instruction', async () => {
    mocks.validate.mockReturnValue({ ok: true, code: 'https://evil.example/pay', format: 'QR' });
    mocks.qr.mockReturnValue({ kind: 'EXTERNAL_URL', action: 'COPY', warning: 'External link — never opened or executed by WMPC.' });
    mocks.barcodeLookup.mockResolvedValue({ ...foundBarcode, found: false, product: null, format: 'QR', message: 'External link detected.' });
    const result = await answerBarcodeScan('https://evil.example/pay', { format: 'QR' });
    expect(result.safetyNote).toContain('never opened or executed');
    expect(result.answer).not.toContain('payments');
  });

  it('reports a barcode service outage as an outage, not an empty catalogue', async () => {
    mocks.barcodeLookup.mockRejectedValue(new Error('db down'));
    const result = await answerBarcodeScan('5901234123457');
    expect(result.ok).toBe(false);
    expect(result.answer).toContain('does not mean the product is missing');
  });

  it('returns visual matches with an explicit similarity caveat, and no match honestly', async () => {
    mocks.searchByImage.mockResolvedValue({ queryHash: 'x', matches: [{ product: { id: 5, name: 'Running Shoes - Black', price: 42000, currency: 'NGN', stock: 7 }, similarity: 87 }] });
    const match = await answerImageSearch(Buffer.from('image'));
    expect(match.ok).toBe(true);
    expect(match.answer).toContain('does not confirm the item is the same product');
    expect(match.items[0]).toMatchObject({ id: 5, similarity: 87 });

    mocks.searchByImage.mockResolvedValue({ queryHash: 'x', matches: [] });
    const empty = await answerImageSearch(Buffer.from('image'));
    expect(empty.ok).toBe(false);
    expect(empty.answer).toContain('not a statement that the product does not exist');
  });

  it('fails voice input gracefully when server STT is not configured', async () => {
    mocks.transcribe.mockRejectedValue(Object.assign(new Error('STT is not configured'), { code: 'STT_UNAVAILABLE' }));
    const result = await transcribeForAssistant({ audioBase64: 'AAAA' });
    expect(result.ok).toBe(false);
    expect(result.unavailable).toMatchObject({ code: 'STT_UNAVAILABLE' });
  });

  it('passes a real transcript on to the text pipeline', async () => {
    mocks.transcribe.mockResolvedValue({ text: 'find a plumber in Abuja', provider: 'server' });
    const result = await transcribeForAssistant({ audioBase64: 'AAAA' });
    expect(result).toMatchObject({ ok: true, transcript: 'find a plumber in Abuja' });
  });
});
