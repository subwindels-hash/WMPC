// ============================================================
// WMPC — WINDELS Barcode & Label Studio: symbology validation,
// generation and round-trip DECODE proof.
//
// The suite does not trust "the encoder returned bytes": every
// generated PNG that claims to be scannable is fed back through
// the platform's zxing-wasm scanner engine and must decode to
// exactly the value that was validated. Invalid inputs must fail
// with typed errors BEFORE any encoder runs.
// ============================================================

import { describe, expect, it } from 'vitest';
import {
  SYMOLOGIES,
  getSymbology,
  validateBarcodeInput,
  generateBarcode,
  generateQr,
  buildQrPayload,
  decodeBarcodePng,
  gs1CheckDigit,
} from '../src/services/barcodeStudio.service.js';
import { decodeBarcodesFromImage } from '../src/services/barcodeDecoder.service.js';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe('symbology registry', () => {
  it('exposes the studio symbologies with unique ids and known encoders', () => {
    const ids = SYMOLOGIES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining([
      'CODE_128', 'CODE_39', 'CODE_93', 'EAN_8', 'EAN_13', 'UPC_A', 'UPC_E',
      'ITF_14', 'CODABAR', 'INTERLEAVED_2OF5', 'ISBN', 'GS1_128',
      'DATA_MATRIX', 'GS1_DATA_MATRIX', 'PDF417', 'AZTEC', 'QR_CODE',
    ]));
    for (const s of SYMOLOGIES) {
      expect(s.label.length).toBeGreaterThan(0);
      expect(s.description.length).toBeGreaterThan(10);
      if (s.id !== 'QR_CODE') expect(s.bwipId).toBeTruthy();
    }
  });

  it('rejects unknown symbology ids with a typed error', () => {
    expect(() => getSymbology('NOPE')).toThrowError(/Unsupported barcode type/);
    expect(() => validateBarcodeInput('NOPE', 'x')).toThrowError(/Unsupported barcode type/);
  });
});

describe('validation — valid input', () => {
  it('accepts and normalises an EAN-13 without a check digit', () => {
    const v = validateBarcodeInput('EAN_13', '400638133393');
    expect(v.valid).toBe(true);
    expect(v.normalized).toHaveLength(13);
    expect(Number(v.normalized[12])).toBe(gs1CheckDigit(v.normalized.slice(0, 12)));
  });

  it('accepts a complete EAN-13 whose check digit is correct', () => {
    const withCheck = '4006381333931';
    const v = validateBarcodeInput('EAN_13', withCheck);
    expect(v.valid).toBe(true);
    expect(v.normalized).toBe(withCheck);
  });

  it('accepts Code 128 / Code 39 / Code 93 / I2of5 / Data Matrix / PDF417 / Aztec happy paths', () => {
    expect(validateBarcodeInput('CODE_128', 'WMPC-123').valid).toBe(true);
    expect(validateBarcodeInput('CODE_39', 'ABC-123').valid).toBe(true);
    expect(validateBarcodeInput('CODE_93', 'ABC-123').valid).toBe(true);
    expect(validateBarcodeInput('INTERLEAVED_2OF5', '1234').valid).toBe(true);
    expect(validateBarcodeInput('DATA_MATRIX', 'hello matrix').valid).toBe(true);
    expect(validateBarcodeInput('PDF417', 'stacked data').valid).toBe(true);
    expect(validateBarcodeInput('AZTEC', 'bullseye').valid).toBe(true);
    expect(validateBarcodeInput('CODABAR', 'A1234567B').valid).toBe(true);
    expect(validateBarcodeInput('GS1_128', '(01)04012345678901(10)ABC123').valid).toBe(true);
    expect(validateBarcodeInput('GS1_DATA_MATRIX', '(01)04012345678901(21)SER9').valid).toBe(true);
  });

  it('auto-completes an odd-length Interleaved 2 of 5 with a warning', () => {
    const v = validateBarcodeInput('INTERLEAVED_2OF5', '12345');
    expect(v.valid).toBe(true);
    expect(v.normalized).toBe('012345');
    expect(v.warnings.join(' ')).toMatch(/even digit count/);
  });
});

describe('validation — invalid input is refused with typed errors', () => {
  it('refuses empty data', () => {
    const v = validateBarcodeInput('CODE_128', '   ');
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/empty/i);
  });

  it('refuses a wrong EAN-13 check digit', () => {
    const v = validateBarcodeInput('EAN_13', '4006381333939');
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/check digit is incorrect/);
  });

  it('refuses wrong-length EAN-13', () => {
    const v = validateBarcodeInput('EAN_13', '12345');
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/12 digits/);
  });

  it('refuses illegal Code 39 characters', () => {
    const v = validateBarcodeInput('CODE_39', 'lower_case!');
    // lower-case is upper-cased; the underscore and ! are illegal
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/Code 39 accepts only/);
  });

  it('refuses Codabar without A-D start/stop', () => {
    const v = validateBarcodeInput('CODABAR', '1234567');
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/start and end with A, B, C or D/);
  });

  it('refuses non-digit Interleaved 2 of 5 data', () => {
    const v = validateBarcodeInput('INTERLEAVED_2OF5', '12ab34');
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/digits only/);
  });

  it('refuses GS1 data without Application Identifier syntax', () => {
    const v = validateBarcodeInput('GS1_128', '04012345678901');
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/Application Identifier syntax/);
  });

  it('refuses malformed GS1 AI syntax', () => {
    const v = validateBarcodeInput('GS1_128', '(01)04012345678901(10');
    expect(v.valid).toBe(false);
  });

  it('refuses over-long data', () => {
    const v = validateBarcodeInput('CODE_128', 'x'.repeat(200));
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/too long/);
  });

  it('refuses an invalid ISBN-10 check character', () => {
    const v = validateBarcodeInput('ISBN', '0306406150'); // wrong check char
    expect(v.valid).toBe(false);
    expect(v.errors.join(' ')).toMatch(/ISBN-10 check character/);
  });
});

describe('generation — PNG and SVG output', () => {
  it('renders Code 128 as a real PNG', async () => {
    const g = await generateBarcode({ symbology: 'CODE_128', data: 'WMPC-STUDIO-1', format: 'PNG' });
    const buf = Buffer.from(g.content, 'base64');
    expect(buf.subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
    expect(g.widthPx).toBeGreaterThan(10);
    expect(g.heightPx).toBeGreaterThan(10);
    expect(g.encoded).toBe('WMPC-STUDIO-1');
  });

  it('renders SVG documents', async () => {
    const g = await generateBarcode({ symbology: 'CODE_128', data: 'SVG-TEST', format: 'SVG' });
    expect(g.content).toMatch(/<svg[\s>]/i);
  });

  it('rejects invalid data at generation time with 422', async () => {
    await expect(generateBarcode({ symbology: 'EAN_13', data: 'not-digits' })).rejects.toMatchObject({
      statusCode: 422,
      code: 'INVALID_BARCODE_DATA',
    });
  });

  it('rejects out-of-range render options', async () => {
    await expect(generateBarcode({
      symbology: 'CODE_128', data: 'OK', options: { scale: 99 },
    })).rejects.toMatchObject({ statusCode: 422, code: 'INVALID_RENDER_OPTIONS' });
  });
});

describe('round-trip decode — generated images actually scan', () => {
  it('Code 128 PNG decodes back to the encoded value', async () => {
    const g = await generateBarcode({ symbology: 'CODE_128', data: 'ROUND-TRIP-128', format: 'PNG', options: { scale: 4 } });
    const decoded = await decodeBarcodesFromImage(Buffer.from(g.content, 'base64'));
    expect(decoded.decoded).toBe(true);
    expect(decoded.codes[0]?.text).toContain('ROUND-TRIP-128');
  });

  it('EAN-13 PNG decodes back to the full 13 digits', async () => {
    const g = await generateBarcode({ symbology: 'EAN_13', data: '400638133393', format: 'PNG', options: { scale: 4, humanReadable: false } });
    const decoded = await decodeBarcodesFromImage(Buffer.from(g.content, 'base64'));
    expect(decoded.decoded).toBe(true);
    expect(decoded.codes[0]?.text).toBe('4006381333931');
  });

  it('QR PNG decodes back to the payload', async () => {
    const g = await generateQr({ payloadType: 'TEXT', text: 'WMPC QR round trip ✅', format: 'PNG', options: { width: 400 } });
    const decoded = await decodeBarcodesFromImage(Buffer.from(g.content, 'base64'));
    expect(decoded.decoded).toBe(true);
    expect(decoded.codes[0]?.text).toBe('WMPC QR round trip ✅');
  });

  it('decodeBarcodePng helper returns the first symbol', async () => {
    const g = await generateBarcode({ symbology: 'CODE_39', data: 'WMPC39', format: 'PNG', options: { scale: 4, humanReadable: false } });
    const first = await decodeBarcodePng(g.content);
    expect(first.text).toContain('WMPC39');
  });
});

describe('QR payload builders', () => {
  it('normalises URLs and rejects non-http schemes', () => {
    expect(buildQrPayload({ payloadType: 'URL', url: 'example.com/a' })).toBe('https://example.com/a');
    expect(() => buildQrPayload({ payloadType: 'URL', url: 'javascript:alert(1)' })).toThrowError(/valid http/);
    expect(() => buildQrPayload({ payloadType: 'URL', url: '' })).toThrowError(/URL is required/);
  });

  it('builds a vCard 4.0 with CRLF line endings and required fields', () => {
    const vcard = buildQrPayload({ payloadType: 'VCARD', fullName: 'Ada Okonkwo', phone: '+2348012345678', email: 'ada@example.com', company: 'Acme' });
    expect(vcard).toContain('BEGIN:VCARD');
    expect(vcard).toContain('VERSION:4.0');
    expect(vcard).toContain('FN:Ada Okonkwo');
    expect(vcard).toContain('ORG:Acme');
    expect(vcard).toContain('END:VCARD');
    expect(vcard).toContain('\r\n');
    expect(() => buildQrPayload({ payloadType: 'VCARD', fullName: '' })).toThrowError(/Full name/);
  });

  it('escapes Wi-Fi credentials', () => {
    const wifi = buildQrPayload({ payloadType: 'WIFI', ssid: 'My;Net', password: 'p:ass,word' });
    expect(wifi).toBe('WIFI:T:WPA;S:My\\;Net;P:p\\:ass\\,word;;');
    expect(() => buildQrPayload({ payloadType: 'WIFI', ssid: '' })).toThrowError(/SSID/);
  });

  it('builds mailto / tel / SMSTO payloads with validation', () => {
    expect(buildQrPayload({ payloadType: 'EMAIL', recipient: 'a@b.co', subject: 'Hi' })).toBe('mailto:a@b.co?subject=Hi');
    expect(buildQrPayload({ payloadType: 'PHONE', recipient: '+234 801 234 5678' })).toBe('tel:+2348012345678');
    expect(buildQrPayload({ payloadType: 'SMS', recipient: '08012345678', message: 'ok' })).toBe('SMSTO:08012345678:ok');
    expect(() => buildQrPayload({ payloadType: 'EMAIL', recipient: 'nope' })).toThrowError(/valid e-mail/);
  });

  it('restricts product paths to WMPC product URLs and order numbers to sane shapes', () => {
    expect(buildQrPayload({ payloadType: 'PRODUCT', productPath: '/products/42' })).toBe('/products/42');
    expect(() => buildQrPayload({ payloadType: 'PRODUCT', productPath: 'https://evil.example' })).toThrowError(/product path/);
    expect(buildQrPayload({ payloadType: 'ORDER', orderNumber: 'WMPC-20260803-0001' })).toContain('/orders/track?order=');
    expect(() => buildQrPayload({ payloadType: 'ORDER', orderNumber: '!!' })).toThrowError(/valid order number/);
  });

  it('refuses QR data beyond capacity at high error correction', async () => {
    await expect(generateQr({
      payloadType: 'TEXT',
      text: 'A'.repeat(3000),
      options: { errorCorrectionLevel: 'H' },
    })).rejects.toMatchObject({ statusCode: 422 });
  });
});
