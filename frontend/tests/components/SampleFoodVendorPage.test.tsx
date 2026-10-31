import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import SampleFoodVendorPage from '@/app/food/sample/[vendorId]/page';
import api from '@/lib/api';
const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useParams: () => ({ vendorId: '-1' }), useRouter: () => ({ replace }) }));
vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }));
describe('legacy sample kitchen route', () => {
  it('resolves the persisted vendor instead of rendering hardcoded dishes', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { vendors: [{ id: 42, name: 'Mama Nkechi Kitchen' }] } } });
    render(<SampleFoodVendorPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/stores/42'));
    expect(screen.queryByRole('button', { name: 'Ordering opens soon' })).toBeNull();
  });
});
