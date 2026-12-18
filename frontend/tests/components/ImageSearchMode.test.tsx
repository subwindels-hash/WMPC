import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: { post: mocks.post } }));

import ImageSearchMode from '@/components/search/modes/ImageSearchMode';

const capability = {
  id: 'image' as const,
  label: 'Image search',
  engine: 'WMPC visual index',
  available: true,
  status: 'Live',
  privacy: 'Photos are discarded after matching.',
  accepts: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/bmp'],
  maxUploadBytes: 1024 * 1024,
  ocrAvailable: false,
};

const createObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const revokeObjectUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
const secureContextDescriptor = Object.getOwnPropertyDescriptor(window, 'isSecureContext');
const canvasGetContextDescriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext');
const canvasToBlobDescriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'toBlob');
afterEach(() => {
  if (createObjectUrl) Object.defineProperty(URL, 'createObjectURL', createObjectUrl);
  else Reflect.deleteProperty(URL, 'createObjectURL');
  if (revokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', revokeObjectUrl);
  else Reflect.deleteProperty(URL, 'revokeObjectURL');
  if (mediaDevicesDescriptor) Object.defineProperty(navigator, 'mediaDevices', mediaDevicesDescriptor);
  else Reflect.deleteProperty(navigator, 'mediaDevices');
  if (secureContextDescriptor) Object.defineProperty(window, 'isSecureContext', secureContextDescriptor);
  else Reflect.deleteProperty(window, 'isSecureContext');
  if (canvasGetContextDescriptor) Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', canvasGetContextDescriptor);
  else Reflect.deleteProperty(HTMLCanvasElement.prototype, 'getContext');
  if (canvasToBlobDescriptor) Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', canvasToBlobDescriptor);
  else Reflect.deleteProperty(HTMLCanvasElement.prototype, 'toBlob');
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:search-photo') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});

function mockCameraStream(torch = false) {
  const track = {
    stop: vi.fn(),
    getCapabilities: () => ({ torch }),
    applyConstraints: vi.fn().mockResolvedValue(undefined),
  } as unknown as MediaStreamTrack;
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  return { stream, track };
}

function installGetUserMedia(getUserMedia?: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: getUserMedia ? { getUserMedia } : undefined,
  });
}

function mockCanvasCapture() {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: vi.fn(() => ({ drawImage: vi.fn() })),
  });
  Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
    configurable: true,
    value: vi.fn((callback: BlobCallback) => callback(new Blob(['captured-jpeg'], { type: 'image/jpeg' }))),
  });
}

describe('image search mode', () => {
  it('does not offer a checked or interactive OCR control when OCR is not configured', async () => {
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);
    const checkbox = screen.getByRole('checkbox', { name: /Also read text inside the photo/ });

    expect(checkbox).not.toBeChecked();
    expect(checkbox).toBeDisabled();
    expect(screen.getByText(/no OCR provider is configured/)).toBeInTheDocument();
  });

  it('uploads the selected photo and explicitly keeps unsupported OCR off', async () => {
    mocks.post.mockResolvedValue({
      data: {
        data: {
          queryHash: 'abc123',
          matches: [],
          ocr: null,
          ocrAvailable: false,
          image: { type: 'jpeg', width: 64, height: 64, metadataStripped: true },
          index: { indexedProducts: 84, activeProducts: 84 },
          notice: 'No published product looks similar enough to this photo.',
          retention: 'The photo was discarded after matching.',
        },
      },
    });
    const { container } = render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);
    const imageInput = container.querySelector('input[type="file"]');
    expect(imageInput).not.toBeNull();
    await userEvent.upload(imageInput as HTMLInputElement, new File(['image-bytes'], 'shoe.jpg', { type: 'image/jpeg' }));
    await userEvent.click(screen.getByRole('button', { name: 'Search by image' }));

    expect(await screen.findByText('No published product looks similar enough to this photo.')).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/search/image', expect.any(FormData), expect.objectContaining({ signal: expect.any(AbortSignal) }));
    const form = mocks.post.mock.calls[0][1] as FormData;
    expect(form.get('image')).toBeInstanceOf(File);
    expect(form.get('useOcr')).toBe('false');
  });

  it('keeps the dedicated Take a photo action off Image Search while retaining upload and live camera', () => {
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /Take a photo/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Use camera/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/Choose a photo/)).toBeInTheDocument();
  });

  it('starts the real camera stream from Use camera with the rear-facing preference', async () => {
    const { stream, track } = mockCameraStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    installGetUserMedia(getUserMedia);
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({
      audio: false,
      video: expect.objectContaining({ facingMode: { ideal: 'environment' } }),
    }));
    expect(await screen.findByRole('dialog', { name: 'Use your camera' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Capture photo' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it('retakes a live photo and sends Use photo directly through the existing visual-search API', async () => {
    const first = mockCameraStream();
    const second = mockCameraStream();
    const getUserMedia = vi.fn().mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream);
    installGetUserMedia(getUserMedia);
    mockCanvasCapture();
    mocks.post.mockResolvedValue({
      data: { data: {
        queryHash: 'camera-hash',
        matches: [{
          product: {
            id: 742,
            name: 'Camera match product',
            slug: 'camera-match-product',
            description: 'A marketplace product matched from the captured photo.',
            price: '25000',
            currency: 'NGN',
            status: 'ACTIVE',
            stock: 3,
            product_type: 'PHYSICAL',
            vendor_id: 0,
            tags: [],
            average_rating: '0',
            rating_count: 0,
            sales_count: 0,
          },
          similarity: 96,
          matchedOn: 'visual-hash',
        }],
        ocr: null, ocrAvailable: false,
        image: { type: 'jpeg', width: 640, height: 480, metadataStripped: true },
        index: { indexedProducts: 84, activeProducts: 84 },
        retention: 'The photo was discarded after matching.',
      } },
    });
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Capture photo' })).toBeEnabled());
    const firstVideo = screen.getByLabelText('Live camera preview for image search');
    Object.defineProperty(firstVideo, 'videoWidth', { configurable: true, value: 640 });
    Object.defineProperty(firstVideo, 'videoHeight', { configurable: true, value: 480 });
    await userEvent.click(screen.getByRole('button', { name: 'Capture photo' }));
    expect(await screen.findByRole('button', { name: 'Use photo' })).toBeInTheDocument();
    expect(first.track.stop).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Retake photo' }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Capture photo' })).toBeEnabled());
    const retakeVideo = screen.getByLabelText('Live camera preview for image search');
    Object.defineProperty(retakeVideo, 'videoWidth', { configurable: true, value: 640 });
    Object.defineProperty(retakeVideo, 'videoHeight', { configurable: true, value: 480 });
    await userEvent.click(screen.getByRole('button', { name: 'Capture photo' }));
    expect(await screen.findByRole('button', { name: 'Use photo' })).toBeInTheDocument();
    expect(second.track.stop).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Use photo' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('Camera match product')).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledExactlyOnceWith('/search/image', expect.any(FormData), expect.objectContaining({ signal: expect.any(AbortSignal), onUploadProgress: expect.any(Function) }));
    const form = mocks.post.mock.calls[0][1] as FormData;
    const captured = form.get('image') as File;
    expect(captured).toBeInstanceOf(File);
    expect(captured.type).toBe('image/jpeg');
    expect(captured.name).toMatch(/^wmpc-camera-.*\.jpg$/);
  });

  it('switches camera facing and uses the flashlight only when the track supports it', async () => {
    const first = mockCameraStream();
    const rear = mockCameraStream(true);
    const getUserMedia = vi.fn().mockResolvedValueOnce(first.stream).mockResolvedValueOnce(rear.stream);
    installGetUserMedia(getUserMedia);
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Switch camera' }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Turn flashlight on' })).toBeEnabled());
    expect(first.track.stop).toHaveBeenCalledOnce();
    expect(getUserMedia).toHaveBeenLastCalledWith(expect.objectContaining({
      video: expect.objectContaining({ facingMode: { ideal: 'user' } }),
    }));

    await userEvent.click(screen.getByRole('button', { name: 'Turn flashlight on' }));
    expect(rear.track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
    expect(screen.getByRole('button', { name: 'Turn flashlight off' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(rear.track.stop).toHaveBeenCalledOnce();
  });

  it('releases camera tracks when the live preview cannot start and offers the device picker', async () => {
    const { stream, track } = mockCameraStream();
    installGetUserMedia(vi.fn().mockResolvedValue(stream));
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValueOnce(new Error('autoplay blocked'));
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/preview could not start/);
    expect(track.stop).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Open device camera or choose a photo' })).toBeInTheDocument();
  });

  it('offers the mobile photo-picker fallback after camera permission is denied', async () => {
    const denied = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    installGetUserMedia(vi.fn().mockRejectedValue(denied));
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Camera access was denied/);
    await userEvent.click(screen.getByRole('button', { name: 'Open device camera or choose a photo' }));
    await userEvent.upload(screen.getByLabelText('Take or choose a photo with your device'), new File(['fallback-photo'], 'fallback.jpg', { type: 'image/jpeg' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/fallback.jpg/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search by image' })).toBeEnabled();
  });

  it('explains browsers without getUserMedia and keeps the device-capture fallback available', async () => {
    installGetUserMedia(undefined);
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/not supported in this browser or page context/);
    expect(screen.getByRole('button', { name: 'Open device camera or choose a photo' })).toBeInTheDocument();
  });

  it('requires HTTPS for live media capture and does not silently fall back to the upload input', async () => {
    const getUserMedia = vi.fn();
    installGetUserMedia(getUserMedia);
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false });
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/requires a secure HTTPS connection/);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Open device camera or choose a photo' })).toBeInTheDocument();
  });

  it('reports a missing camera without hiding upload or manual alternatives', async () => {
    const missing = Object.assign(new Error('missing'), { name: 'NotFoundError' });
    installGetUserMedia(vi.fn().mockRejectedValue(missing));
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/No usable camera was found/);
    expect(screen.getByLabelText(/Choose a photo/)).toBeInTheDocument();
  });

  it('releases the live camera when the shopper cancels or leaves the image panel', async () => {
    const first = mockCameraStream();
    const second = mockCameraStream();
    const getUserMedia = vi.fn().mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream);
    installGetUserMedia(getUserMedia);
    const { rerender } = render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    await screen.findByRole('button', { name: 'Capture photo' });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(first.track.stop).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    rerender(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} active={false} />);
    expect(second.track.stop).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ignores duplicate camera activations and stops a stream granted after cancellation', async () => {
    const { stream, track } = mockCameraStream();
    let grantCamera!: (value: MediaStream) => void;
    const request = new Promise<MediaStream>((resolve) => { grantCamera = resolve; });
    const getUserMedia = vi.fn(() => request);
    installGetUserMedia(getUserMedia);
    render(<ImageSearchMode capability={capability} onOpenResults={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    await userEvent.click(screen.getByRole('button', { name: /Use camera/ }));
    expect(getUserMedia).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await act(async () => {
      grantCamera(stream);
      await request;
    });
    expect(track.stop).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
