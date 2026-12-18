import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ post: vi.fn(), scannerSupport: vi.fn(), startScanner: vi.fn() }));

vi.mock('@/lib/api', () => ({ default: { post: mocks.post } }));
vi.mock('@/lib/barcodeScanner', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/barcodeScanner')>();
  return { ...actual, scannerSupport: mocks.scannerSupport, startScanner: mocks.startScanner };
});

import BarcodeSearchMode from '@/components/search/modes/BarcodeSearchMode';
import type { ScannerHandle } from '@/lib/barcodeScanner';
import type { BarcodeLookupPayload } from '@/components/search/searchModeTypes';

const capability = {
  id: 'barcode' as const,
  label: 'Barcode & QR',
  engine: 'Device camera + WMPC catalogue',
  available: true,
  status: 'Live',
  privacy: 'QR payloads are classified as data.',
};

function lookup(overrides: Partial<BarcodeLookupPayload>): BarcodeLookupPayload {
  return {
    code: 'https://example.test',
    scannedValue: 'https://example.test',
    format: 'QR',
    matchedBy: null,
    found: false,
    product: null,
    additionalMatches: [],
    alternatives: [],
    qr: null,
    message: 'No matching listing.',
    analyticsLabel: 'qr:external_url',
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.scannerSupport.mockReset().mockResolvedValue({ supported: true, formats: ['qr_code'], hasCamera: true });
  mocks.startScanner.mockReset();
  mocks.post.mockResolvedValue({ data: { data: lookup({}) } });
});

async function submitQr(value: string, result: BarcodeLookupPayload) {
  mocks.post.mockResolvedValueOnce({ data: { data: result } });
  render(<BarcodeSearchMode capability={capability} />);
  await userEvent.type(await screen.findByLabelText('Barcode digits, SKU, or QR text'), value);
  await userEvent.click(screen.getByRole('button', { name: 'Look up' }));
}

describe('barcode / QR result rendering', () => {
  it('shows the scanned external QR text and offers an explicit copy action', async () => {
    const payload = 'https://shop.example.test/promo?ref=abc';
    await submitQr(payload, lookup({
      code: payload,
      scannedValue: payload,
      qr: {
        kind: 'EXTERNAL_URL',
        action: 'COPY',
        display: payload,
        warning: 'This is not a WMPC address. It was not opened.',
      },
    }));

    expect(await screen.findByText(payload)).toBeInTheDocument();
    expect(screen.getByText(/not a WMPC address/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy the text' })).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/search/barcode', expect.objectContaining({ code: payload }));
  });

  it('renders the server OPEN_LISTING action as a user-controlled relative WMPC link', async () => {
    await submitQr('https://www.windelslife.com/stores/9', lookup({
      code: 'https://www.windelslife.com/stores/9',
      scannedValue: 'https://www.windelslife.com/stores/9',
      qr: {
        kind: 'WMPC_LISTING',
        action: 'OPEN_LISTING',
        path: '/stores/9',
        entityId: 9,
        entityType: 'store',
        display: 'WMPC store link',
      },
    }));

    expect(await screen.findByRole('link', { name: 'Open the WMPC store →' })).toHaveAttribute('href', '/stores/9');
    expect(screen.getByText(/never follows scanned links automatically/)).toBeInTheDocument();
  });

  it('shows safe QR content and its explanation for non-copy actions', async () => {
    const card = 'BEGIN:VCARD\nVERSION:3.0\nN:Doe;Jane\nEND:VCARD';
    await submitQr(card, lookup({
      code: card,
      scannedValue: card,
      qr: {
        kind: 'VCARD',
        action: 'SHOW_CONTENT',
        display: card,
        note: 'Contact details are shown only; nothing was imported.',
      },
    }));

    expect(await screen.findByText((_, node) => node?.textContent === card)).toBeInTheDocument();
    expect(screen.getByText(/nothing was imported/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy the text' })).not.toBeInTheDocument();
  });

  it.each(['//attacker.example/phish', '/\n//attacker.example/phish'])('never renders an unsafe QR path as a link: %s', async (path) => {
    await submitQr('https://www.windelslife.com/products/42', lookup({
      code: 'https://www.windelslife.com/products/42',
      scannedValue: 'https://www.windelslife.com/products/42',
      found: true,
      qr: {
        kind: 'WMPC_PRODUCT',
        action: 'OPEN_LISTING',
        path,
        entityId: 42,
        entityType: 'product',
        display: 'WMPC product link',
      },
    }));

    expect(await screen.findByText(/WMPC did not provide a safe page/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('does not open an unpublished product or service listing', async () => {
    await submitQr('https://www.windelslife.com/services/listings/77', lookup({
      code: 'https://www.windelslife.com/services/listings/77',
      scannedValue: 'https://www.windelslife.com/services/listings/77',
      qr: {
        kind: 'WMPC_LISTING',
        action: 'OPEN_LISTING',
        path: '/services/listings/77',
        entityId: 77,
        entityType: 'service',
        display: 'WMPC service link',
      },
    }));

    expect(await screen.findByText('This WMPC listing is not currently published.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('rejects an oversized barcode photo before uploading it', async () => {
    render(<BarcodeSearchMode capability={{ ...capability, maxUploadBytes: 2_048 }} />);
    const oversized = new File([new Uint8Array(3_000)], 'large-barcode.jpg', { type: 'image/jpeg' });

    await userEvent.upload(screen.getByLabelText(/Upload a photo/), oversized);

    expect(await screen.findByRole('alert')).toHaveTextContent(/3 KB.*limit is 2 KB/);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('keeps Take a photo as an environment-camera barcode photo input', async () => {
    render(<BarcodeSearchMode capability={capability} />);
    const cameraPhotoInput = screen.getByLabelText(/Take a photo/) as HTMLInputElement;
    const barcodePhoto = new File(['barcode image'], 'barcode.jpg', { type: 'image/jpeg' });
    mocks.post.mockResolvedValueOnce({ data: { data: {
      codes: [], decoded: false, engine: 'zxing-wasm', lookup: null, retention: 'discarded',
    } } });

    expect(cameraPhotoInput).toHaveAttribute('capture', 'environment');
    await userEvent.upload(cameraPhotoInput, barcodePhoto);

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(
      '/search/barcode/decode',
      expect.anything(),
      expect.objectContaining({ headers: expect.objectContaining({ 'Content-Type': 'multipart/form-data' }) }),
    ));
  });

  it('uses the ZXing fallback engine for live EAN/QR scanning and looks up a decoded result', async () => {
    mocks.scannerSupport.mockResolvedValueOnce({
      supported: true,
      formats: ['ean_13', 'qr_code', 'itf'],
      hasCamera: true,
      engine: 'zxing',
    });
    const stop = vi.fn();
    mocks.startScanner.mockImplementationOnce(async (options: { onDetected: (code: { value: string; format: string }) => void }) => {
      options.onDetected({ value: '5901234123457', format: 'EAN_13' });
      return { stop, setTorch: vi.fn().mockResolvedValue(false), torchSupported: false, running: () => false };
    });
    render(<BarcodeSearchMode capability={capability} />);

    await userEvent.click(await screen.findByRole('button', { name: /Start scanner/ }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/search/barcode', expect.objectContaining({
      code: '5901234123457',
      format: 'EAN_13',
      alternativeQuery: '5901234123457',
    })));
    expect(mocks.startScanner).toHaveBeenCalledWith(expect.objectContaining({
      engine: 'zxing',
      formats: ['ean_13', 'qr_code', 'itf'],
      facingMode: 'environment',
    }));
    expect(stop).toHaveBeenCalledOnce();
  });

  it('surfaces camera permission denial while leaving photo upload and manual entry available', async () => {
    mocks.scannerSupport.mockResolvedValueOnce({
      supported: true,
      formats: ['ean_13', 'qr_code'],
      hasCamera: true,
      engine: 'zxing',
    });
    mocks.startScanner.mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' }));
    render(<BarcodeSearchMode capability={capability} />);

    await userEvent.click(await screen.findByRole('button', { name: /Start scanner/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Allow the camera in your browser settings/);
    expect(screen.getByLabelText('Barcode digits, SKU, or QR text')).toBeInTheDocument();
    expect(screen.getByLabelText(/Upload a photo/)).toBeInTheDocument();
  });

  it('stops a camera handle that arrives after the shopper stopped scanning', async () => {
    let resolveStart!: (handle: ScannerHandle) => void;
    const pendingStart = new Promise<ScannerHandle>((resolve) => { resolveStart = resolve; });
    mocks.startScanner.mockReturnValueOnce(pendingStart);
    render(<BarcodeSearchMode capability={capability} />);

    await userEvent.click(await screen.findByRole('button', { name: /Start scanner/ }));
    await userEvent.click(screen.getByRole('button', { name: /Stop camera/ }));

    const stop = vi.fn();
    const handle: ScannerHandle = {
      stop,
      setTorch: vi.fn().mockResolvedValue(false),
      torchSupported: false,
      running: () => true,
    };
    await act(async () => {
      resolveStart(handle);
      await pendingStart;
    });

    await waitFor(() => expect(stop).toHaveBeenCalledOnce());
  });
});
