import { describe, it, expect } from 'vitest';
import { generateQrDataUrl, buildTicketPayload } from '../src/utils/qr.js';

describe('QR ticket generation', () => {
  it('builds a compact ticket payload', () => {
    const payload = buildTicketPayload('WMPC-1-ABC123', 42);
    const parsed = JSON.parse(payload);
    expect(parsed.t).toBe('WMPC-1-ABC123');
    expect(parsed.e).toBe(42);
    expect(parsed.v).toBe(1);
  });

  it('generates a data-URL QR code', async () => {
    const url = await generateQrDataUrl(buildTicketPayload('WMPC-1-ABC123', 42));
    expect(url).toMatch(/^data:image\/png;base64,/);
  });
});
