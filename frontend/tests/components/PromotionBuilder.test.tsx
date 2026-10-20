import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PromotionBuilder from '@/components/promotions/PromotionBuilder';

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));

beforeEach(() => {
  api.post.mockReset();
});

describe('PromotionBuilder', () => {
  it('creates a vendor-scoped promotion through the shared API client', async () => {
    const onCreated = vi.fn();
    const promotion = {
      id: 42,
      name: 'October sale',
      type: 'PERCENTAGE',
      discount_type: 'PERCENTAGE',
      discount_value: '20',
      scope: 'VENDOR',
      predicted_performance: '70',
      abuse_score: 0,
    };
    api.post.mockResolvedValue({ data: { success: true, data: promotion } });

    render(<PromotionBuilder onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText('Promotion name'), { target: { value: 'October sale' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create vendor promotion' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    expect(api.post).toHaveBeenCalledWith('/promotions', expect.objectContaining({
      name: 'October sale',
      scope: 'VENDOR',
      discountValue: 20,
    }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(promotion));
    expect(await screen.findByRole('status')).toHaveTextContent(/Promotion created successfully/);
  });

  it('shows API failures and does not claim a failed create succeeded', async () => {
    api.post.mockRejectedValue({ response: { data: { error: { message: 'Vendor scope is not allowed.' } } } });

    render(<PromotionBuilder />);
    fireEvent.change(screen.getByLabelText('Promotion name'), { target: { value: 'Denied promotion' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create vendor promotion' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Vendor scope is not allowed.');
    expect(screen.queryByText(/Promotion created successfully/)).not.toBeInTheDocument();
  });
});
