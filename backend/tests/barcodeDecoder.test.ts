import { describe, expect, it } from 'vitest';
import bwipjs from 'bwip-js';
import sharp from 'sharp';
import { barcodeDecoderHealth, decodeBarcodesFromImage, toWmpcBarcodeFormat } from '../src/services/barcodeDecoder.service.js';

/**
 * Unified search mode 4 — the SERVER-SIDE decoder (zxing-wasm, in-process).
 *
 * These tests generate real symbols with the same generator WMPC uses for gift
 * cards and tickets (`bwip-js`), then decode them through the exact code path
 * the upload endpoint uses. No mocks: if the WASM decoder cannot start, or
 * cannot read a retail symbology, the suite fails loudly.
 */
async function symbol(bcid: string, text: string, extra: Record<string, unknown> = {}): Promise<Buffer> {
  return bwipjs.toBuffer({ bcid, text, scale: 3, height: 12, ...extra } as never);
}

describe('barcode decoder (zxing-wasm, in-process)', () => {
  it('starts without a network fetch (the wasm ships in node_modules)', async () => {
    const health = await barcodeDecoderHealth();
    expect(health.ok).toBe(true);
    expect(health.engine).toMatch(/zxing-wasm/);
  }, 60_000);

  it('reads EAN-13, EAN-8, UPC-A and Code 128 symbols', async () => {
    const cases: Array<[string, string, string]> = [
      ['ean13', '5901234123457', 'EAN_13'],
      ['ean8', '96385074', 'EAN_8'],
      // zxing reports a UPC-A symbol as its 0-prefixed EAN-13 form; the
      // lookup tries every equivalent form, so the mapping is EAN_13 here.
      ['upca', '036000291452', 'EAN_13'],
      ['code128', 'WMPC-SKU-0042', 'CODE_128'],
    ];
    for (const [bcid, text, expectedFormat] of cases) {
      const result = await decodeBarcodesFromImage(await symbol(bcid, text));
      expect(result.decoded, `${bcid} should decode`).toBe(true);
      expect(result.codes[0].format).toBe(expectedFormat);
      // zxing normalises UPC-A to its EAN-13 form; the lookup tries both.
      expect(result.codes[0].text.replace(/^0+(?=\d)/, '')).toBe(text.replace(/^0+(?=\d)/, ''));
    }
  }, 120_000);

  it('reads QR payloads verbatim (URLs included — the policy decides what happens next)', async () => {
    const result = await decodeBarcodesFromImage(await symbol('qrcode', 'https://www.windelslife.com/products/4242', { scale: 6 }));
    expect(result.decoded).toBe(true);
    expect(result.codes[0]).toMatchObject({ format: 'QR', text: 'https://www.windelslife.com/products/4242' });
  }, 60_000);

  it('decodes a small symbol in a large photo (camera-like input)', async () => {
    const code = await symbol('ean13', '5901234123457');
    // Paste the symbol onto a 1200×900 "photo" background with padding.
    const photo = await sharp({
      create: { width: 1200, height: 900, channels: 3, background: '#dddddd' },
    })
      .composite([{ input: code, gravity: 'center' }])
      .jpeg({ quality: 85 })
      .toBuffer();
    const result = await decodeBarcodesFromImage(photo);
    expect(result.decoded).toBe(true);
    expect(result.codes.map((entry) => entry.text)).toContain('5901234123457');
  }, 120_000);

  it('reports an honest "nothing found" for a photo with no code', async () => {
    const noise = await sharp({
      create: { width: 640, height: 480, channels: 3, background: '#3366cc' },
    }).jpeg().toBuffer();
    const result = await decodeBarcodesFromImage(noise);
    expect(result.decoded).toBe(false);
    expect(result.codes).toEqual([]);
    expect(result.message).toMatch(/no barcode or qr code/i);
  }, 60_000);

  it('rejects an empty upload instead of returning a fake success', async () => {
    await expect(decodeBarcodesFromImage(Buffer.alloc(0))).rejects.toMatchObject({
      statusCode: 400,
      code: 'EMPTY_UPLOAD',
    });
  });

  it('maps zxing symbology names onto the WMPC identifier vocabulary', () => {
    expect(toWmpcBarcodeFormat('EAN-13')).toBe('EAN_13');
    expect(toWmpcBarcodeFormat('UPC-E')).toBe('UPC_E');
    expect(toWmpcBarcodeFormat('QRCode')).toBe('QR');
    expect(toWmpcBarcodeFormat('MicroQRCode')).toBe('QR');
    expect(toWmpcBarcodeFormat('ITF')).toBe('GTIN_14');
    expect(toWmpcBarcodeFormat('Code39')).toBe('CODE_128');
  });
});
