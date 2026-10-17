import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReviewList from '@/components/reviews/ReviewList';

const mocks = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
const review = { id: 10, product_id: 9, user_id: 3, rating: 4, body: 'Published review text', is_verified_purchase: false, status: 'PUBLISHED', helpful_count: 0, created_at: '2026-10-17' };
beforeEach(() => { mocks.post.mockReset(); });
function typeReview() {
  fireEvent.change(screen.getByLabelText('Review title (optional)'), { target: { value: 'My title' } });
  fireEvent.change(screen.getByLabelText('Your product experience (optional)'), { target: { value: 'My experience' } });
  fireEvent.click(screen.getByRole('button', { name: '3 stars' }));
}

describe('real review loading and submission', () => {
  it('does not present a loading list as a successful empty list', () => {
    render(<ReviewList productId={9} reviews={[]} loading onChanged={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading product reviews');
    expect(screen.queryByText(/No reviews yet —/)).not.toBeInTheDocument();
  });
  it('offers an actual failed-list retry without fabricated reviews', () => {
    const retry = vi.fn(); render(<ReviewList productId={9} reviews={[]} error="Could not load reviews" onChanged={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load reviews');
    fireEvent.click(screen.getByRole('button', { name: 'Retry reviews' })); expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/No reviews yet —/)).not.toBeInTheDocument();
  });
  it('uses labeled, bounded fields and an explicit selected rating', () => {
    render(<ReviewList productId={9} reviews={[]} onChanged={vi.fn()} />);
    expect(screen.getByLabelText('Review title (optional)')).toHaveAttribute('maxlength', '150');
    expect(screen.getByLabelText('Your product experience (optional)')).toHaveAttribute('maxlength', '3000');
    expect(screen.getByRole('button', { name: '5 stars' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '1 star' }));
    expect(screen.getByRole('button', { name: '1 star' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '5 stars' })).toHaveAttribute('aria-pressed', 'false');
  });
  it('reports success and reloads only after a confirmed matching review response', async () => {
    const changed = vi.fn(); mocks.post.mockResolvedValue({ data: { data: review } });
    render(<ReviewList productId={9} reviews={[]} onChanged={changed} />); typeReview();
    fireEvent.click(screen.getByRole('button', { name: 'Submit review' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Review submitted.');
    expect(mocks.post).toHaveBeenCalledWith('/reviews', { productId: 9, rating: 3, title: 'My title', body: 'My experience' });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Your product experience (optional)')).toHaveValue('');
  });
  it.each(['rejected', 'unconfirmed', 'wrong-product'])('retains text and does not claim success for a %s submission', async mode => {
    const changed = vi.fn();
    if (mode === 'rejected') mocks.post.mockRejectedValue(new Error('offline'));
    else mocks.post.mockResolvedValue({ data: { data: mode === 'unconfirmed' ? {} : { ...review, product_id: 10 } } });
    render(<ReviewList productId={9} reviews={[]} onChanged={changed} />); typeReview();
    fireEvent.click(screen.getByRole('button', { name: 'Submit review' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not confirmed saved');
    expect(screen.getByLabelText('Your product experience (optional)')).toHaveValue('My experience');
    expect(changed).not.toHaveBeenCalled(); expect(screen.queryByText('Review submitted.')).not.toBeInTheDocument();
  });
  it('locks duplicate submissions while the response is pending', async () => {
    let finish!: (value: unknown) => void;
    mocks.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const changed = vi.fn(); render(<ReviewList productId={9} reviews={[]} onChanged={changed} />); typeReview();
    const form = screen.getByRole('form', { name: 'Write a product review' });
    fireEvent.submit(form); fireEvent.submit(form);
    expect(mocks.post).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Your product experience (optional)')).toBeDisabled();
    await act(async () => { finish({ data: { data: review } }); });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Your product experience (optional)')).toBeEnabled();
  });
  it('does not let a late submission clear a new product draft or reload its reviews', async () => {
    let finish!: (value: unknown) => void;
    mocks.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const oldChanged = vi.fn(); const newChanged = vi.fn();
    const view = render(<ReviewList productId={9} reviews={[]} onChanged={oldChanged} />); typeReview();
    fireEvent.submit(screen.getByRole('form', { name: 'Write a product review' }));
    view.rerender(<ReviewList productId={10} reviews={[]} onChanged={newChanged} />);
    expect(screen.getByLabelText('Your product experience (optional)')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Your product experience (optional)'), { target: { value: 'New product draft' } });
    await act(async () => { finish({ data: { data: review } }); });
    await waitFor(() => expect(screen.getByLabelText('Your product experience (optional)')).toHaveValue('New product draft'));
    expect(oldChanged).not.toHaveBeenCalled(); expect(newChanged).not.toHaveBeenCalled();
    expect(screen.queryByText('Review submitted.')).not.toBeInTheDocument();
  });
  it('shows only recorded verified-purchase badges', () => {
    render(<ReviewList productId={9} reviews={[review, { ...review, id: 11, is_verified_purchase: true }]} onChanged={vi.fn()} />);
    expect(screen.getAllByText('✓ Verified purchase')).toHaveLength(1);
    expect(screen.getAllByLabelText('4 out of 5 stars')).toHaveLength(2);
  });
});
