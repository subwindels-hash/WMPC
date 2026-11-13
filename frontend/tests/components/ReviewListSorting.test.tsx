import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReviewList from '@/components/reviews/ReviewList';

// Review sorting and filtering are server-side: a non-default choice asks the
// API for that exact order and filter, and the distribution keeps describing
// every published review. Helpful votes use the real endpoint.

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const review = (over: Record<string, unknown> = {}) => ({
  id: 10, product_id: 9, user_id: 3, rating: 4, body: 'Default list text', title: null, is_verified_purchase: false,
  is_demo: false, status: 'PUBLISHED', helpful_count: 2, created_at: '2026-10-17', user: { id: 3, first_name: 'Ada', last_name: 'O' }, ...over,
});

beforeEach(() => { mocks.get.mockReset(); mocks.post.mockReset(); });

describe('ReviewList sorting and filters', () => {
  it('asks the server for the chosen order and filter, and shows only that result', async () => {
    mocks.get.mockResolvedValue({ data: { data: [review({ id: 11, rating: 1, body: 'Lowest first text' })] } });
    render(<ReviewList productId={9} reviews={[review()]} distribution={[{ rating: 4, is_demo: false, count: 1 }]} onChanged={vi.fn()} />);
    expect(screen.getByText('Default list text')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'lowest' } });
    fireEvent.change(screen.getByLabelText('Star rating'), { target: { value: '1' } });
    fireEvent.click(screen.getByLabelText('Verified purchases only'));
    await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith('/reviews/product/9', { params: { sort: 'lowest', rating: '1', verified: 'true', limit: 20 } }));
    expect(await screen.findByText('Lowest first text')).toBeInTheDocument();
    expect(screen.queryByText('Default list text')).not.toBeInTheDocument();
    // The overall distribution still describes every published review.
    expect(screen.getByRole('region', { name: 'Rating distribution' })).toHaveTextContent('Rating distribution (1 reviews');
  });

  it('shows a clear empty state for a filter with no matches and can reset the options', async () => {
    mocks.get.mockResolvedValue({ data: { data: [] } });
    render(<ReviewList productId={9} reviews={[review()]} onChanged={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Star rating'), { target: { value: '5' } });
    expect(await screen.findByText('No reviews match these options.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset options' }));
    expect(screen.getByText('Default list text')).toBeInTheDocument();
    expect(screen.getByLabelText('Star rating')).toHaveValue('all');
  });

  it('reports a failed sort honestly and retries that same request', async () => {
    mocks.get.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ data: { data: [review({ id: 12, body: 'Retried text' })] } });
    render(<ReviewList productId={9} reviews={[review()]} onChanged={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'helpful' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be sorted right now');
    fireEvent.click(screen.getByRole('button', { name: 'Retry reviews' }));
    expect(await screen.findByText('Retried text')).toBeInTheDocument();
  });

  it('records a helpful vote through the review endpoint and refreshes the list', async () => {
    const changed = vi.fn();
    mocks.post.mockResolvedValue({ data: { data: { helpful: true } } });
    render(<ReviewList productId={9} reviews={[review()]} onChanged={changed} />);
    expect(screen.getByText('2 found this helpful')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Helpful' }));
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    expect(mocks.post).toHaveBeenCalledWith('/reviews/10/helpful', { isHelpful: true });
  });
});
