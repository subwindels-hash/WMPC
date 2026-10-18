import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const put = vi.fn().mockResolvedValue({ data: { success: true } });
vi.mock('@/lib/api', () => ({ default: { put: (...args: unknown[]) => put(...args), post: vi.fn() } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import ProductMediaPanel from '@/components/products/ProductMediaPanel';

describe('ProductMediaPanel', () => {
  beforeEach(() => put.mockClear());

  it('starts from the saved photos and videos and saves them through the product update route', async () => {
    render(
      <ProductMediaPanel
        productId={7}
        initial={{ images: ['https://cdn.example.com/a.jpg'], videos: ['https://cdn.example.com/v.mp4'] }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove video 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save photos and videos' }));
    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(put).toHaveBeenCalledWith('/products/7', { images: ['https://cdn.example.com/a.jpg'], videos: [] });
  });
});
