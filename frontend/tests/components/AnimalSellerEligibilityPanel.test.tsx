import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AnimalSellerEligibilityPanel from '@/components/products/AnimalSellerEligibilityPanel';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
});

describe('AnimalSellerEligibilityPanel', () => {
  it('requires an explicit application and shows the server review status', async () => {
    api.get.mockResolvedValue({ data: { data: { status: 'NOT_APPLIED' } } });
    api.post.mockResolvedValue({ data: { data: { status: 'PENDING', requested_categories: ['GOATS'] } } });
    const onApprovalChange = vi.fn();

    render(<AnimalSellerEligibilityPanel category="GOATS" species="Goat" onApprovalChange={onApprovalChange} />);
    expect(await screen.findByText(/Submit an application/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Apply to sell this animal category' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/animal-marketplace/sellers/apply', expect.objectContaining({ categories: ['GOATS'] })));
    expect(await screen.findByText(/Application submitted/)).toBeInTheDocument();
    expect(onApprovalChange).toHaveBeenLastCalledWith(false);
  });

  it('does not offer reapplication to suspended vendors', async () => {
    api.get.mockResolvedValue({ data: { data: { status: 'SUSPENDED' } } });
    render(<AnimalSellerEligibilityPanel category="GOATS" onApprovalChange={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/New applications are disabled/);
    expect(screen.queryByRole('button', { name: 'Apply to sell this animal category' })).not.toBeInTheDocument();
  });
});
