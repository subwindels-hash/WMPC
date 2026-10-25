import { describe, expect, it } from 'vitest';
import {
  barcodeCandidates,
  classifyQrPayload,
  detectBarcodeFormat,
  expandUpcE,
  gs1CheckDigit,
  isValidGs1,
  normalizeBarcodeValue,
  upcEToUpcABody,
  validateBarcodeInput,
} from '../src/services/barcodeSearch.service.js';

/**
 * Unified search mode 4 — the PURE layer: GS1 checksums, symbology detection
 * and the QR payload policy. These are the rules that decide whether a scan is
 * trusted at all, so they are tested without a database, a camera or a network.
 *
 * Catalogue resolution (does the code belong to a real, published product?) is
 * covered by the DB-gated suite in barcodeSearchDb.test.ts — it is never faked
 * here with a fixture product.
 */
describe('barcode search — GS1 checksums', () => {
  it('computes published GS1 check digits', () => {
    expect(gs1CheckDigit('590123412345')).toBe(7); // EAN-13 5901234123457
    expect(gs1CheckDigit('9638507')).toBe(4); // EAN-8 96385074
    expect(gs1CheckDigit('03600029145')).toBe(2); // UPC-A 036000291452
    expect(gs1CheckDigit('1001234567890')).toBe(2); // GTIN-14/ITF-14 10012345678902
  });

  it('accepts real retail codes and rejects a single mis-scanned digit', () => {
    expect(isValidGs1('5901234123457')).toBe(true);
    expect(isValidGs1('5901234123456')).toBe(false);
    expect(isValidGs1('96385074')).toBe(true);
    expect(isValidGs1('036000291452')).toBe(true);
    expect(isValidGs1('12345')).toBe(false); // not a GS1 length
    expect(isValidGs1('590123412345X')).toBe(false); // non-numeric
  });

  it('expands UPC-E zero suppression exactly like the decoder does, and rejects bad ones', () => {
    // Verified against zxing-wasm: a UPC-E symbol decodes to 0 + its UPC-A.
    expect(upcEToUpcABody('08515001')).toBe('08515000000');
    expect(expandUpcE('08515001')).toBe('085150000001');
    // A corrupted check digit is rejected instead of "corrected" into another product.
    expect(expandUpcE('08515002')).toBeNull();
    // Number system 2 is internal-use, not a retail UPC-E.
    expect(expandUpcE('28515001')).toBeNull();
    expect(expandUpcE('0851500')).toBeNull(); // wrong length
  });
});

describe('barcode search — normalisation and symbology detection', () => {
  it('strips scanner noise but never rewrites a real SKU', () => {
    expect(normalizeBarcodeValue('  5901234123457  ')).toBe('5901234123457');
    expect(normalizeBarcodeValue('{C1234567890')).toBe('1234567890'); // Code 128 AIM prefix
    // Dashes and letters are part of vendor SKUs — removing them would make
    // WMPC-SKU-0042 unmatchable.
    expect(normalizeBarcodeValue(' WMPC-SKU-0042 ')).toBe('WMPC-SKU-0042');
  });

  it('detects EAN-13, EAN-8, UPC-A, GTIN-14 and Code 128', () => {
    expect(detectBarcodeFormat('5901234123457')).toBe('EAN_13');
    expect(detectBarcodeFormat('96385074')).toBe('EAN_8');
    expect(detectBarcodeFormat('036000291452')).toBe('UPC_A');
    expect(detectBarcodeFormat('10012345678902')).toBe('GTIN_14');
    expect(detectBarcodeFormat('WMPC-SKU-0042')).toBe('CODE_128');
    expect(detectBarcodeFormat('08515001')).toBe('UPC_E'); // valid UPC-E beats EAN-8 on 8 digits
    expect(detectBarcodeFormat('https://wmpc.example/p/1', 'QR_CODE')).toBe('QR');
  });

  it('reports UNKNOWN (not a guess) for a right-length code with a bad check digit', () => {
    expect(detectBarcodeFormat('5901234123456')).toBe('UNKNOWN');
  });

  it('offers every equivalent identifier form so one scan matches however it was stored', () => {
    // A UPC-A is a zero-prefixed EAN-13: both forms must be tried.
    expect(barcodeCandidates('036000291452', 'UPC_A')).toEqual(
      expect.arrayContaining(['036000291452', '0036000291452']),
    );
    // What a decoder reports for a UPC-E symbol (0 + UPC-A) must also match a
    // catalogue row stored as the 8-digit UPC-E or the 12-digit UPC-A.
    expect(barcodeCandidates('0085150000001')).toEqual(
      expect.arrayContaining(['085150000001', '0085150000001']),
    );
    expect(barcodeCandidates('08515001', 'UPC_E')).toEqual(
      expect.arrayContaining(['08515001', '085150000001', '0085150000001']),
    );
    // A zero-prefixed EAN-13 must also try the 12-digit form.
    expect(barcodeCandidates('0036000291452', 'EAN_13')).toEqual(
      expect.arrayContaining(['0036000291452', '036000291452']),
    );
    // SKUs are matched exactly, and case-insensitively.
    expect(barcodeCandidates('wmpc-sku-0042', 'CODE_128')).toEqual(
      expect.arrayContaining(['wmpc-sku-0042', 'WMPC-SKU-0042']),
    );
  });
});

describe('barcode search — manual entry validation', () => {
  it('accepts a real EAN-13 and a vendor SKU', () => {
    expect(validateBarcodeInput('5901234123457')).toMatchObject({ valid: true, format: 'EAN_13', code: '5901234123457' });
    expect(validateBarcodeInput('WMPC-SKU-0042')).toMatchObject({ valid: true, format: 'CODE_128' });
  });

  it('rejects a failed checksum with an actionable message, never a silent pass', () => {
    const result = validateBarcodeInput('5901234123456');
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('CHECKSUM');
    expect(result.message).toMatch(/check digit/i);
  });

  it('rejects empty and absurd input', () => {
    expect(validateBarcodeInput('   ')).toMatchObject({ valid: false, reason: 'EMPTY' });
    expect(validateBarcodeInput('9'.repeat(80))).toMatchObject({ valid: false, reason: 'TOO_LONG' });
    expect(validateBarcodeInput('scan my product please!!')).toMatchObject({ valid: false, reason: 'UNRECOGNISED' });
  });

  it('treats a declared QR symbol as QR even when it holds digits', () => {
    expect(validateBarcodeInput('5901234123457', 'QR')).toMatchObject({ valid: true, format: 'QR' });
  });
});

describe('barcode search — QR payload safety policy', () => {
  it('resolves a WMPC product link to a listing action', () => {
    const qr = classifyQrPayload('https://www.windelslife.com/products/4242');
    expect(qr).toMatchObject({ kind: 'WMPC_PRODUCT', action: 'OPEN_LISTING', entityId: 4242, entityType: 'product' });
    expect(qr.path).toBe('/products/4242');
  });

  it('resolves WMPC service and store links', () => {
    expect(classifyQrPayload('https://windelslife.com/services/listings/77')).toMatchObject({ action: 'OPEN_LISTING', entityType: 'service', entityId: 77 });
    expect(classifyQrPayload('https://windelslife.com/stores/9')).toMatchObject({ action: 'OPEN_LISTING', entityType: 'store', entityId: 9 });
  });

  it('NEVER opens an external URL — it warns and offers copy only', () => {
    const qr = classifyQrPayload('https://evil.example/phish?token=abc');
    expect(qr.kind).toBe('EXTERNAL_URL');
    expect(qr.action).toBe('COPY');
    expect(qr.path).toBeUndefined();
    expect(qr.warning).toMatch(/not a WMPC address/i);
    expect(qr.warning).toMatch(/did not open/i);
  });

  it('refuses executable and local-file schemes outright', () => {
    expect(classifyQrPayload('javascript:alert(1)')).toMatchObject({ kind: 'UNSAFE_SCHEME', action: 'NONE' });
    expect(classifyQrPayload('data:text/html;base64,PHNjcmlwdD4=')).toMatchObject({ kind: 'UNSAFE_SCHEME', action: 'NONE' });
    expect(classifyQrPayload('file:///etc/passwd')).toMatchObject({ kind: 'UNSAFE_SCHEME', action: 'NONE' });
  });

  it('recognises WMPC ticket JSON and keeps validation in the authorized workflow', () => {
    const qr = classifyQrPayload(JSON.stringify({ t: 'TCK-9931', e: 12, v: 1 }));
    expect(qr).toMatchObject({ kind: 'WMPC_EVENT_TICKET', action: 'VIEW_MY_TICKETS', entityId: 12 });
    expect(qr.note).toMatch(/never redeems/i);
  });

  it('recognises the gift-card QR/NFC reference without exposing a redemption path', () => {
    const qr = classifyQrPayload('https://app.windels.com/gc/WGC-1234-5678');
    expect(qr).toMatchObject({ kind: 'WMPC_GIFT_CARD', action: 'VIEW_MY_GIFT_CARDS' });
    expect(qr.note).toMatch(/never redeems/i);
  });

  it('shows personal payloads (vCard, Wi-Fi, mailto, tel) as inert text', () => {
    expect(classifyQrPayload('BEGIN:VCARD\nVERSION:3.0\nN:Doe;John\nEND:VCARD')).toMatchObject({ kind: 'VCARD', action: 'SHOW_CONTENT' });
    const wifi = classifyQrPayload('WIFI:T:WPA;S:HomeNet;P:hunter2;;');
    expect(wifi).toMatchObject({ kind: 'WIFI', action: 'SHOW_CONTENT' });
    expect(wifi.warning).toMatch(/never connects/i);
    expect(classifyQrPayload('mailto:vendor@example.com')).toMatchObject({ kind: 'EMAIL', action: 'COPY' });
    expect(classifyQrPayload('tel:+2348012345678')).toMatchObject({ kind: 'PHONE', action: 'COPY' });
  });

  it('turns plain QR text into a catalogue search', () => {
    const qr = classifyQrPayload('silver wrist watch');
    expect(qr).toMatchObject({ kind: 'TEXT', action: 'SEARCH_CATALOG' });
    expect(qr.searchTerms).toEqual(['silver wrist watch']);
  });

  it('handles empty, oversized and non-text payloads without executing anything', () => {
    expect(classifyQrPayload('')).toMatchObject({ kind: 'EMPTY', action: 'NONE' });
    expect(classifyQrPayload('x'.repeat(4096))).toMatchObject({ kind: 'BINARY', action: 'COPY' });
    expect(classifyQrPayload('\u0000\u0001\u0002binary')).toMatchObject({ action: 'COPY' });
  });
});
