import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const zxingMocks = vi.hoisted(() => ({
  constructorArgs: null as unknown[] | null,
  formats: [] as number[],
  constraints: null as unknown,
  decodeFromConstraints: vi.fn(),
  callback: null as ((result: unknown, error: unknown, controls: unknown) => void) | null,
  controls: null as { stop: ReturnType<typeof vi.fn> } | null,
}));

vi.mock('@zxing/browser', () => {
  const BarcodeFormat = {
    EAN_13: 13, 13: 'EAN_13',
    EAN_8: 8, 8: 'EAN_8',
    UPC_A: 100, 100: 'UPC_A',
    UPC_E: 101, 101: 'UPC_E',
    ITF: 102, 102: 'ITF',
    CODE_128: 128, 128: 'CODE_128',
    QR_CODE: 200, 200: 'QR_CODE',
  };
  class BrowserMultiFormatReader {
    set possibleFormats(formats: number[]) { zxingMocks.formats = formats; }
    constructor(...args: unknown[]) { zxingMocks.constructorArgs = args; }
    async decodeFromConstraints(constraints: unknown, _video: unknown, callback: typeof zxingMocks.callback) {
      zxingMocks.constraints = constraints;
      zxingMocks.callback = callback;
      zxingMocks.decodeFromConstraints(constraints, _video, callback);
      return zxingMocks.controls;
    }
  }
  return { BrowserMultiFormatReader, BarcodeFormat };
});

import { SCANNABLE_FORMATS, scannerSupport, startScanner, toWmpcFormat } from '@/lib/barcodeScanner';

const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
const detectorDescriptor = Object.getOwnPropertyDescriptor(window, 'BarcodeDetector');

function installCamera(getUserMedia: ReturnType<typeof vi.fn> = vi.fn()) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
}

beforeEach(() => {
  vi.clearAllMocks();
  zxingMocks.constructorArgs = null;
  zxingMocks.formats = [];
  zxingMocks.constraints = null;
  zxingMocks.callback = null;
  zxingMocks.controls = { stop: vi.fn() };
  Object.defineProperty(window, 'BarcodeDetector', { configurable: true, value: undefined });
  installCamera();
});

afterEach(() => {
  if (mediaDevicesDescriptor) Object.defineProperty(navigator, 'mediaDevices', mediaDevicesDescriptor);
  else Reflect.deleteProperty(navigator, 'mediaDevices');
  if (detectorDescriptor) Object.defineProperty(window, 'BarcodeDetector', detectorDescriptor);
  else Reflect.deleteProperty(window, 'BarcodeDetector');
});

describe('barcode camera scanner support', () => {
  it('selects the bundled ZXing reader when BarcodeDetector is absent', async () => {
    const support = await scannerSupport();

    expect(support).toEqual({ supported: true, formats: [...SCANNABLE_FORMATS], hasCamera: true, engine: 'zxing' });
    expect(SCANNABLE_FORMATS).toContain('itf'); // GTIN-14 commonly uses ITF-14 symbols.
  });

  it('reports a camera-less device honestly while preserving non-camera entry paths', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });

    const support = await scannerSupport();

    expect(support.supported).toBe(false);
    expect(support.hasCamera).toBe(false);
    expect(support.reason).toMatch(/Upload a barcode photo or type the code/);
  });

  it('uses the native detector only when it advertises every WMPC scan format', async () => {
    class NativeDetector {
      static getSupportedFormats = vi.fn(async () => [...SCANNABLE_FORMATS]);
      constructor(_options?: { formats?: string[] }) {}
    }
    Object.defineProperty(window, 'BarcodeDetector', { configurable: true, value: NativeDetector });

    const support = await scannerSupport();

    expect(support.engine).toBe('native');
    expect(support.formats).toEqual([...SCANNABLE_FORMATS]);
  });

  it('starts the ZXing fallback, requests the rear camera, and reports a decoded EAN once', async () => {
    const video = document.createElement('video');
    const onDetected = vi.fn();
    const handle = await startScanner({ video, engine: 'zxing', formats: [...SCANNABLE_FORMATS], onDetected });

    expect(zxingMocks.formats).toContain(13);
    expect(zxingMocks.formats).toContain(200);
    expect(zxingMocks.formats).toContain(102);
    expect(zxingMocks.constraints).toEqual(expect.objectContaining({
      video: expect.objectContaining({ facingMode: { ideal: 'environment' } }),
      audio: false,
    }));

    const result = { getText: () => '5901234123457', getBarcodeFormat: () => 13 };
    zxingMocks.callback?.(result, undefined, zxingMocks.controls);

    expect(onDetected).toHaveBeenCalledExactlyOnceWith({ value: '5901234123457', format: 'EAN_13' });
    expect(zxingMocks.controls?.stop).toHaveBeenCalledOnce();
    expect(handle.running()).toBe(false);
    expect(toWmpcFormat('ITF')).toBe('ITF');
  });
});
