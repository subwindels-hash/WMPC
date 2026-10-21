import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Disable/Enable used to re-post the whole stored row, including the
// snake_case columns and `description: null`. The request schema accepts only
// camelCase fields and an optional string description, so every flag created
// through this page's own form (which has no description input) failed to
// toggle with a 400 "Expected string, received null". This pins the payload.
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: mocks.post, delete: mocks.delete } }));
vi.mock('@/components/auth/ProtectedRoute', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/components/layout/DashboardLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

import FeatureFlagsPage from '@/app/dashboard/admin/feature-flags/page';

const flags = [
  { id: 1, key: 'no_description', label: 'No description flag', description: null, enabled: true, rollout_percentage: 100, ab_variants: null },
  { id: 2, key: 'with_description', label: 'Described flag', description: 'Keeps its explanation', enabled: false, rollout_percentage: 25, ab_variants: [] },
];

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.delete.mockReset();
  mocks.get.mockResolvedValue({ data: { data: flags } });
  mocks.post.mockResolvedValue({ data: { data: flags[0] } });
  mocks.delete.mockResolvedValue({ data: { data: { deleted: true } } });
});

describe('feature flag console', () => {
  it('disables a flag that has no description using only request-schema fields', async () => {
    render(<FeatureFlagsPage />);
    await screen.findByText('no_description');

    const rows = screen.getAllByText('No description flag');
    fireEvent.click(rows[0].closest('div.rounded-lg')!.querySelector('button')!);

    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    expect(mocks.post).toHaveBeenCalledWith('/feature-flags/admin', {
      key: 'no_description',
      label: 'No description flag',
      enabled: false,
      rolloutPercentage: 100,
    });
    // The stored row shape must not leak into the request.
    const payload = mocks.post.mock.calls[0][1];
    expect(payload).not.toHaveProperty('id');
    expect(payload).not.toHaveProperty('description');
    expect(payload).not.toHaveProperty('rollout_percentage');
  });

  it('keeps a non-empty description when toggling and flips enabled state', async () => {
    render(<FeatureFlagsPage />);
    await screen.findByText('with_description');

    const row = screen.getAllByText('Described flag')[0].closest('div.rounded-lg')!;
    fireEvent.click(row.querySelector('button')!);

    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    expect(mocks.post).toHaveBeenCalledWith('/feature-flags/admin', {
      key: 'with_description',
      label: 'Described flag',
      description: 'Keeps its explanation',
      enabled: true,
      rolloutPercentage: 25,
    });
  });
});
