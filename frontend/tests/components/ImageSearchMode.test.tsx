import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
afterEach(() => {
  if (createObjectUrl) Object.defineProperty(URL, 'createObjectURL', createObjectUrl);
  else Reflect.deleteProperty(URL, 'createObjectURL');
  if (revokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', revokeObjectUrl);
  else Reflect.deleteProperty(URL, 'revokeObjectURL');
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:search-photo') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
});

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
});
