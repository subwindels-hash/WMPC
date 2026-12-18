import express from 'express';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/search.service.js', () => ({ searchProducts: vi.fn(), searchUnified: vi.fn() }));
vi.mock('../src/services/productReaction.service.js', () => ({ enrichProductReactions: vi.fn() }));
vi.mock('../src/services/voiceSearch.service.js', () => ({ transcribeAudio: vi.fn() }));
vi.mock('../src/services/imageSearch.service.js', () => ({
  searchByImage: vi.fn(), visualIndexStats: vi.fn(), indexProductImage: vi.fn(), reindexAllProductImages: vi.fn(),
}));
vi.mock('../src/services/barcodeSearch.service.js', () => ({
  barcodeLookup: vi.fn(), validateBarcodeInput: vi.fn(), classifyQrPayload: vi.fn(), trustedQrHosts: vi.fn(),
  listProductBarcodes: vi.fn(), setProductBarcodes: vi.fn(), barcodeAvailability: vi.fn(),
}));
vi.mock('../src/services/analytics.service.js', () => ({ trackEvent: vi.fn() }));
vi.mock('../src/localization/displayPayload.js', () => ({ localizePricedItems: vi.fn(), markPerVisitor: vi.fn() }));

const previousImageLimit = process.env.SEARCH_IMAGE_MAX_BYTES;
const previousVoiceLimit = process.env.SEARCH_VOICE_MAX_AUDIO_BYTES;
let imageSearchUpload: RequestHandler;
let barcodeImageUpload: RequestHandler;

beforeAll(async () => {
  // Distinguish the limits to prove multipart image paths do not inherit the
  // larger voice-audio budget. Voice audio is sent as JSON, not via multer.
  process.env.SEARCH_IMAGE_MAX_BYTES = '1048576';
  process.env.SEARCH_VOICE_MAX_AUDIO_BYTES = '5000000';
  vi.resetModules();
  ({ imageSearchUpload, barcodeImageUpload } = await import('../src/controllers/search.controller.js'));
});

afterAll(() => {
  if (previousImageLimit === undefined) delete process.env.SEARCH_IMAGE_MAX_BYTES;
  else process.env.SEARCH_IMAGE_MAX_BYTES = previousImageLimit;
  if (previousVoiceLimit === undefined) delete process.env.SEARCH_VOICE_MAX_AUDIO_BYTES;
  else process.env.SEARCH_VOICE_MAX_AUDIO_BYTES = previousVoiceLimit;
});

async function postPhoto(middleware: RequestHandler) {
  const app = express();
  app.post('/upload', middleware, (req, res) => res.status(200).json({ size: req.file?.size ?? 0 }));
  const errors: ErrorRequestHandler = (error: { statusCode?: number; code?: string; message?: string }, _req, res, _next) => {
    res.status(error.statusCode ?? 500).json({ code: error.code, message: error.message });
  };
  app.use(errors);

  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  try {
    const address = server.address() as AddressInfo;
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(2_000_000)], { type: 'image/jpeg' }), 'large.jpg');
    return await fetch(`http://127.0.0.1:${address.port}/upload`, { method: 'POST', body: form });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

describe('multipart search image upload limits', () => {
  it.each(['image search', 'barcode decode'])('enforces the image-specific cap for %s', async (route) => {
    const middleware = route === 'image search' ? imageSearchUpload : barcodeImageUpload;
    const response = await postPhoto(middleware);
    const body = await response.json() as { code?: string; message?: string };

    expect(response.status).toBe(413);
    expect(body.code).toBe('UPLOAD_TOO_LARGE');
    expect(body.message).toMatch(/1 MB image search limit/);
  });
});
